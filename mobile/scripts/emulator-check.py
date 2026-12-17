"""Exercise our lab on a new, disposable CI emulator. No real accounts or funds."""
import os
import re
import secrets
import subprocess
import time
import xml.etree.ElementTree as ET


def adb(*args):
    return subprocess.check_output(['adb', *args], timeout=25)


# Log only fixed, non-sensitive milestones. Never publish the view hierarchy,
# arbitrary strings from the app, screenshots or Android logs.
states = {
    'Verify your identity on this device.': 'authenticating',
    'Confirme sua identidade no aparelho.': 'authenticating',
    'Test recovery': 'start', 'Testar recuperação': 'start',
    'Checking for a wallet on this device…': 'checking',
    'Verificando a carteira neste aparelho…': 'checking',
    'Wallet unavailable': 'unavailable', 'Carteira indisponível': 'unavailable',
    'Your test wallet': 'new', 'Sua carteira de teste': 'new',
    'Wallet locked': 'locked', 'Carteira bloqueada': 'locked',
    'Test wallet unlocked': 'unlocked', 'Carteira de teste aberta': 'unlocked',
    'We couldn’t open the wallet. Please try again.': 'opening failed',
    'Não foi possível abrir a carteira. Tente de novo.': 'opening failed',
    'Verification cancelled. Please try again.': 'cancelled',
    'Verificação cancelada. Tente de novo quando quiser.': 'cancelled',
}


def wait_label(*labels):
    seen = set()
    deadline = time.monotonic() + 65
    while time.monotonic() < deadline:
        try:
            tree = live_tree()
        except (ValueError, ET.ParseError, subprocess.SubprocessError):
            time.sleep(1)
            continue
        for node in tree.iter('node'):
            for value in (node.get('text'), node.get('content-desc')):
                if value in states and states[value] not in seen:
                    seen.add(states[value])
                    print('Observed public state:', states[value], flush=True)
            if node.get('text') in labels or node.get('content-desc') in labels:
                print('Rendered', labels[0], flush=True)
                return [int(n) for n in re.findall(r'\d+', node.get('bounds'))]
        time.sleep(1)
    process = subprocess.run(['adb', 'shell', 'pidof', 'com.rodrigocarraresi.clavis.pilot.offline'],
                             capture_output=True, timeout=10, check=False)
    print('Current focus:', focus())
    print('Display:', 'on' if b'mWakefulness=Awake' in adb('shell', 'dumpsys', 'power') else 'asleep')
    print('Offline lab process still running:', process.returncode == 0, flush=True)
    if process.returncode and labels[0] == 'Create test wallet':
        # Before wallet creation only. Never emit log lines or exception text.
        crash = adb('logcat', '-b', 'crash', '-b', 'main', '-d').decode(errors='replace')
        for row in crash.splitlines():
            if 'uncaught' in row.lower() or 'abort message' in row.lower():
                markers = ('Cannot find addon', 'Cannot find module', 'Cannot load addon',
                           'ModuleTraverseError', 'bare-thread', 'bare-worker', 'bare-module',
                           'TypeError', 'ReferenceError', 'SyntaxError', 'not a function',
                           'not defined', 'sodium-native', 'unsupported', 'invalid')
                kinds = [m for m in markers if m.lower() in row.lower()]
                if kinds:
                    print('Pre-wallet startup markers:', kinds)
    raise RuntimeError('Missing public screen ' + labels[0])


def tap(*labels):
    x, y, right, bottom = wait_label(*labels)
    adb('shell', 'input', 'tap', str((x + right) // 2), str((y + bottom) // 2))


def focus():
    windows = adb('shell', 'dumpsys', 'window').decode(errors='replace')
    current = next((r for r in windows.splitlines() if 'mCurrentFocus=' in r), '')
    if any(name in current for name in ('BiometricPrompt', 'BiometricDialog', 'AuthContainer', 'ConfirmLock', 'BiometricAuthentication')):
        return 'credential'
    if '.documentsui/' in current:
        return 'picker'
    if 'com.rodrigocarraresi.clavis.pilot.offline' in current:
        return 'lab'
    return 'other'


def confirm(pin, allow_picker=False):
    # Only the single-use system challenge on the ephemeral CI emulator.
    deadline = time.monotonic() + 48
    seen = set()
    while time.monotonic() < deadline:
        state = focus()
        ime = adb('shell', 'dumpsys', 'input_method')
        keyboard = b'mInputShown=true' in ime or b'mIsInputViewShown=true' in ime
        if (state, keyboard) not in seen:
            print('Challenge focus:', state, 'keyboard:', keyboard, flush=True)
            seen.add((state, keyboard))
        if keyboard and state == 'credential':
            print('Credential keyboard ready', flush=True)
            time.sleep(2)
            if focus() != state:
                continue
            # Only inspect the system prompt before typing, never write it to disk.
            xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty').decode(errors='replace')
            if '</hierarchy>' not in xml:
                continue
            root = ET.fromstring(xml.split('</hierarchy>')[0] + '</hierarchy>')
            fields = [node for node in root.iter('node') if node.get('package') == 'com.android.systemui'
                      and node.get('class') == 'android.widget.EditText'
                      and node.get('resource-id') == 'com.android.systemui:id/lockPassword']
            del xml, root
            if len(fields) != 1 or focus() != 'credential':
                continue
            field = fields[0]
            print('System input focused:', field.get('focused') == 'true', flush=True)
            x, y, r, b = [int(n) for n in re.findall(r'\d+', field.get('bounds'))]
            adb('shell', 'input', 'tap', str((x+r)//2), str((y+b)//2))
            time.sleep(1)
            if focus() != 'credential':
                continue
            # Deliver hardware digit events to the focused Android field.
            # Never expose any digit or command line in CI logs.
            for digit in pin:
                if subprocess.run(['adb', 'shell', 'input', 'keyevent', 'KEYCODE_' + digit],
                                  capture_output=True, timeout=15).returncode:
                    raise RuntimeError('Android key event failed')
                time.sleep(0.15)
            time.sleep(1)
            if focus() == 'credential':
                adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER')
            time.sleep(3)
            for _ in range(15):
                if focus() == 'lab' or (allow_picker and focus() == 'picker'):
                    print('Returned from device confirmation.', flush=True)
                    return
                time.sleep(1)
            raise RuntimeError('Android did not return to the lab after confirmation')
        time.sleep(1)
    raise RuntimeError('Expected Android credential challenge did not appear')



app = 'com.rodrigocarraresi.clavis.pilot.offline'


def live_tree():
    # Keep hierarchy data in memory. Never log field contents or export the XML.
    xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty')
    return ET.fromstring(xml.split(b'</hierarchy>')[0] + b'</hierarchy>')


def press(node):
    x, y, r, b = map(int, re.findall(r'\d+', node.get('bounds')))
    adb('shell', 'input', 'tap', str((x+r)//2), str((y+b)//2))


def cold_start():
    adb('shell', 'am', 'force-stop', app)
    adb('shell', 'am', 'start', '-W', '-n', app + '/.MainActivity')
    tap('Test recovery', 'Testar recuperação')
    wait_label('Wallet locked', 'Carteira bloqueada')
    tap('Unlock wallet', 'Desbloquear carteira')


def recover():
    import json
    tap('Restore test wallet', 'Recuperar carteira de teste')
    tap('Use paper codes', 'Usar códigos em papel')
    wait_label('Check reference', 'Conferir referência')
    fields = [n for n in live_tree().iter('node') if n.get('package') == app and
              n.get('class') == 'android.widget.EditText' and n.get('password') == 'true']
    if len(fields) != 3:
        raise RuntimeError('Expected three protected inputs')
    source = subprocess.run(['node', 'scripts/disposable-source.mjs'], capture_output=True, timeout=40)
    if source.returncode:
        raise RuntimeError('Disposable WDK source failed')
    values = json.loads(source.stdout)
    del source
    if [len(v) for v in values] != [16, 59, 43] or not all(
            re.fullmatch('[a-zA-Z0-9_-]+', v) for v in values):
        raise RuntimeError('Unexpected disposable fixture')
    print('QR pair decoded, mixed pair rejected and independent WDK source closed.', flush=True)
    for field, value in zip(fields, values):
        if focus() != 'lab':
            raise RuntimeError('Unexpected focus before disposable input')
        press(field)
        time.sleep(1)
        # Pass only synthetic values over stdin, never in runner arguments or logs.
        result = subprocess.run(['adb', 'shell', '-T'], input=('input text ' + value + '\n').encode(),
                                capture_output=True, timeout=20)
        if result.returncode:
            raise RuntimeError('Synthetic entry failed')
        time.sleep(1)
        if b'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'):
            adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
        time.sleep(1)
    del values, value
    tap('Check reference', 'Conferir referência')
    tap('Confirm and restore', 'Confirmar e recuperar')
    confirm(pin)
    wait_label('Wallet restored', 'Carteira recuperada')
    cold_start()
    confirm(pin)
    wait_label('Test wallet unlocked', 'Carteira de teste aberta')
    tap('Use QR or paper', 'Usar QR ou papel')
    tap('Show QR A', 'Mostrar QR A')
    confirm(pin)
    # The SVG and reference are hidden from accessibility. Never capture pixels.
    tap('Show part B', 'Mostrar parte B')
    wait_label('B · Backup key', 'B · Chave da cópia')
    adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
    time.sleep(2)
    adb('shell', 'am', 'start', '-W', '-n', app + '/.MainActivity')
    wait_label('Wallet locked', 'Carteira bloqueada')
    print('Offline restore, restart, unlock, both QR views and background lock passed.')


def fingerprint():
    adb('shell', 'am', 'start', '-W', '-a', 'android.settings.FINGERPRINT_ENROLL')
    entered = False
    touches = 0
    for _ in range(22):
        time.sleep(1)
        windows = adb('shell', 'dumpsys', 'window').decode(errors='replace')
        current = next((r for r in windows.splitlines() if 'mCurrentFocus=' in r), '')
        page = re.search(r'com.android.settings/[\w.$]+', current)
        if not page:
            print('Waiting for settings', focus(), flush=True)
            continue
        print('Enrollment screen:', page.group(), flush=True)
        if 'ConfirmLock' in current:
            if not entered:
                entered = True
                for digit in pin:
                    if subprocess.run(['adb', 'shell', 'input', 'keyevent', 'KEYCODE_' + digit],
                                      capture_output=True, timeout=10).returncode:
                        raise RuntimeError('Could not confirm emulator PIN')
                adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER')
                time.sleep(2)
            continue
        if 'Finish' in current and touches:
            break
        if 'FindSensor' in current or 'Enrolling' in current:
            adb('emu', 'finger', 'touch', '1')
            touches += 1
            continue
        nodes = list(live_tree().iter('node'))
        actions = ['more', 'i agree', 'agree', 'next', 'continue', 'get started', 'use fingerprint']
        choice = next((n for n in nodes if n.get('text', '').lower() in actions), None)
        if choice is not None:
            press(choice)
        else:
            print('No known action on enrollment screen.', flush=True)
            adb('shell', 'input', 'swipe', '360', '1180', '360', '320')
    else:
        raise RuntimeError('Fingerprint enrollment did not complete')
    print('Enrolled one simulated fingerprint.', flush=True)
    cold_start()
    for _ in range(15):
        if focus() == 'credential':
            break
        time.sleep(1)
    else:
        raise RuntimeError('System biometric prompt missing')
    time.sleep(2)
    adb('emu', 'finger', 'touch', '2')
    time.sleep(3)
    if focus() != 'credential':
        raise RuntimeError('Prompt did not remain after unregistered fingerprint')
    adb('emu', 'finger', 'touch', '1')
    wait_label('Test wallet unlocked', 'Carteira de teste aberta')
    tap('Lock wallet', 'Bloquear carteira')
    wait_label('Wallet locked', 'Carteira bloqueada')
    print('Android rejected an unregistered fingerprint and accepted the enrolled one.')



def type_secret(value, count):
    fields = [n for n in live_tree().iter('node') if n.get('package') == app and
              n.get('class') == 'android.widget.EditText' and n.get('password') == 'true']
    if len(fields) != count or not re.fullmatch('[0-9a-f]{32}', value):
        raise RuntimeError('Expected masked file-password fields')
    for field in fields:
        if focus() != 'lab':
            raise RuntimeError('Unexpected focus for test password')
        press(field)
        time.sleep(1)
        result = subprocess.run(['adb', 'shell', '-T'], input=('input text ' + value + '\n').encode(),
                                capture_output=True, timeout=20)
        if result.returncode:
            raise RuntimeError('Password entry failed')
        time.sleep(1)
        if b'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'):
            adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
        time.sleep(1)


def picker(save):
    for _ in range(12):
        time.sleep(1)
        try:
            nodes = list(live_tree().iter('node'))
        except (ET.ParseError, subprocess.SubprocessError):
            continue
        for node in nodes:
            if not node.get('package', '').endswith('.documentsui'):
                continue
            name = node.get('text', '')
            if (save and name.lower() == 'save' and node.get('enabled') == 'true') or (
                    not save and name.startswith('Clavis-Lab-') and node.get('class') != 'android.widget.EditText'):
                press(node)
                print('Confirmed Android document selection.', flush=True)
                return
    raise RuntimeError('System document picker did not offer the expected action')


def file_round_trip():
    password = secrets.token_hex(16)
    tap('Save backup', 'Salvar backup')
    wait_label('Protect your backup', 'Proteja seu backup')
    type_secret(password, 2)
    tap('Choose where to save', 'Escolher onde salvar')
    confirm(pin, allow_picker=True)
    picker(True)
    wait_label('Backup saved and checked. Check that it synced before switching phones.',
               'Backup salvo e conferido. Confira a sincronização antes de trocar de celular.')
    wait_label('Wallet locked', 'Carteira bloqueada')
    # Discard only this throwaway app's state on the CI AVD after successful readback.
    if adb('emu', 'avd', 'name').splitlines()[0] != b'clavis_lab' or adb(
            'shell', 'pm', 'clear', app).strip() != b'Success':
        raise RuntimeError('Could not prepare empty test slot')
    adb('shell', 'am', 'start', '-W', '-n', app + '/.MainActivity')
    tap('Test recovery', 'Testar recuperação')
    tap('Restore test wallet', 'Recuperar carteira de teste')
    tap('Open backup file', 'Abrir arquivo de backup')
    picker(False)
    wait_label('Open your backup', 'Abra seu backup')
    type_secret(password, 1)
    del password
    tap('Restore with password', 'Recuperar com a senha')
    confirm(pin)
    wait_label('Wallet restored', 'Carteira recuperada')
    cold_start()
    confirm(pin)
    wait_label('Test wallet unlocked', 'Carteira de teste aberta')
    print('File saved, read back, restored into empty app storage and unlocked after process restart.')


if (os.getenv('GITHUB_ACTIONS') != 'true' or os.getenv('ANDROID_SERIAL') != 'emulator-5554'
        or not any(adb('shell', 'getprop', name).strip() == b'1'
                   for name in ['ro.kernel.qemu', 'ro.boot.qemu'])
        or adb('emu', 'avd', 'name').splitlines()[0] != b'clavis_lab'):
    raise RuntimeError('Use only the new CI emulator')

# Set a single-use lock only on this new test device and discard it with the AVD.
adb('shell', 'svc', 'power', 'stayon', 'true')
adb('shell', 'wm', 'size', '720x1600')
adb('shell', 'wm', 'density', '270')
pin = str(100000 + secrets.randbelow(900000))
if subprocess.run(['adb', 'shell', 'locksettings', 'set-pin', pin],
                  capture_output=True, timeout=25).returncode:
    raise RuntimeError('Could not initialize the temporary emulator lock')
# Match the physical-device checklist: establish the emulator lock before
# the app first opens its secure storage. Keep confirmation checks intact.
time.sleep(1)
tap('Test recovery', 'Testar recuperação')
wait_label('Create test wallet', 'Criar carteira de teste')
wait_label('Restore test wallet', 'Recuperar carteira de teste')
if os.getenv('CLAVIS_CHECK') == 'restore':
    recover()
    raise SystemExit(0)
tap('Create test wallet', 'Criar carteira de teste')
confirm(pin)
wait_label('Test wallet unlocked', 'Carteira de teste aberta')
if os.getenv('CLAVIS_CHECK') == 'file':
    file_round_trip()
    raise SystemExit(0)
tap('Lock wallet', 'Bloquear carteira')
if os.getenv('CLAVIS_CHECK') == 'fingerprint':
    fingerprint()
    raise SystemExit(0)
tap('Unlock wallet', 'Desbloquear carteira')
confirm(pin)
wait_label('Test wallet unlocked', 'Carteira de teste aberta')
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
time.sleep(2)
adb('shell', 'am', 'start', '-W', '-n', 'com.rodrigocarraresi.clavis.pilot.offline/.MainActivity')
wait_label('Wallet locked', 'Carteira bloqueada')
print('Test wallet created, locked, reopened with the emulator PIN and locked on background.')

# A cold launch must not resume an unlocked wallet or create another one.
cold_start()
confirm(pin)
wait_label('Test wallet unlocked', 'Carteira de teste aberta')
tap('Lock wallet', 'Bloquear carteira')
wait_label('Wallet locked', 'Carteira bloqueada')
print('Cold launch required the device lock and reopened the existing test wallet.')
