"""Exercise our lab on a new, disposable CI emulator. No real accounts or funds."""
import os
import re
import secrets
import subprocess
import time
import xml.etree.ElementTree as ET


def adb(*args):
    return subprocess.check_output(['adb', *args], timeout=25)


def public_screen():
    # Only called on public navigation screens, never during a PIN or backup.
    path = '/data/local/tmp/clavis-public.xml'
    try:
        adb('shell', 'uiautomator', 'dump', path)
        return ET.fromstring(adb('exec-out', 'cat', path))
    finally:
        adb('shell', 'rm', '-f', path)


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
            tree = public_screen()
        except (ValueError, ET.ParseError, subprocess.SubprocessError):
            time.sleep(1)
            continue
        for node in tree.iter('node'):
            package = node.get('package', '')
            if package not in seen:
                seen.add(package)
                print('Foreground:', package if re.fullmatch(r'(?:com\.(?:android|google\.android|rodrigocarraresi)\.[A-Za-z.]+|android)', package) else 'other', flush=True)
            if node.get('resource-id') == 'android:id/aerr_wait':
                print('Android reports a stalled process; waiting for it.', flush=True)
                x, y, r, b = [int(n) for n in re.findall(r'\d+', node.get('bounds'))]
                adb('shell', 'input', 'tap', str((x + r) // 2), str((y + b) // 2))
                break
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
    if 'com.rodrigocarraresi.clavis.pilot.offline' in current:
        return 'lab'
    if 'com.android.systemui' in current:
        return 'system'
    for marker in ('ANR', 'Not Responding', 'Application Error', 'Launcher', 'launcher', 'permissioncontroller',
                   'Settings', 'android.settings', 'SystemUI', 'StatusBar', 'google.android', 'SetupWizard',
                   'InputMethod', 'Keyguard', 'LockScreen', 'android/', 'null', 'Attention', 'NotificationShade'):
        if marker in current:
            return marker
    return 'other' if current else 'unknown'


def confirm(pin):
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
        system_ime = any(name in ime for name in (b'packageName=com.android.systemui', b'packageName=com.android.settings'))
        if keyboard and (state == 'credential' or system_ime):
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
                      and node.get('class') == 'android.widget.EditText']
            names = set(re.findall(r'com.android.systemui:id/([A-Za-z_]+)', xml))
            print('System controls:', sorted(names), 'field count:', len(fields), flush=True)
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
            for _ in range(6):
                if focus() == 'lab':
                    print('Returned from device confirmation.', flush=True)
                    return
                time.sleep(1)
            print('After device confirmation:', focus(), flush=True)
            if focus() == 'credential':
                info = adb('shell', 'dumpsys', 'biometric')
                print('System state:', sorted(set(re.findall(r'\b(?:STATE|BIOMETRIC_ERROR)_[A-Z_]+', info.decode(errors='replace')))), flush=True)
                raise RuntimeError('System challenge still active')
            return
        time.sleep(1)
    raise RuntimeError('Expected Android credential challenge did not appear')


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
adb('shell', 'locksettings', 'set-pin', pin)
# Match the physical-device checklist: establish the emulator lock before
# the app first opens its secure storage. Keep confirmation checks intact.
time.sleep(1)
tap('Test recovery', 'Testar recuperação')
wait_label('Create test wallet', 'Criar carteira de teste')
wait_label('Restore test wallet', 'Recuperar carteira de teste')
tap('Create test wallet', 'Criar carteira de teste')
confirm(pin)
wait_label('Test wallet unlocked', 'Carteira de teste aberta')
tap('Lock wallet', 'Bloquear carteira')
tap('Unlock wallet', 'Desbloquear carteira')
confirm(pin)
wait_label('Test wallet unlocked', 'Carteira de teste aberta')
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
time.sleep(2)
adb('shell', 'am', 'start', '-W', '-n', 'com.rodrigocarraresi.clavis.pilot.offline/.MainActivity')
wait_label('Wallet locked', 'Carteira bloqueada')
print('Test wallet created, locked, reopened with the emulator PIN and locked on background.')

# A cold launch must not resume an unlocked wallet or create another one.
app = 'com.rodrigocarraresi.clavis.pilot.offline'
adb('shell', 'am', 'force-stop', app)
adb('shell', 'am', 'start', '-W', '-n', app + '/.MainActivity')
tap('Test recovery', 'Testar recuperação')
wait_label('Wallet locked', 'Carteira bloqueada')
tap('Unlock wallet', 'Desbloquear carteira')
confirm(pin)
wait_label('Test wallet unlocked', 'Carteira de teste aberta')
tap('Lock wallet', 'Bloquear carteira')
wait_label('Wallet locked', 'Carteira bloqueada')
print('Cold launch required the device lock and reopened the existing test wallet.')
