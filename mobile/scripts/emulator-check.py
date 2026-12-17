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
            for value in (node.get('text'), node.get('content-desc')):
                if value in states and states[value] not in seen:
                    seen.add(states[value])
                    print('Observed public state:', states[value], flush=True)
            if node.get('text') in labels or node.get('content-desc') in labels:
                print('Rendered', labels[0], flush=True)
                return [int(n) for n in re.findall(r'\d+', node.get('bounds'))]
        if labels[0] == 'Create test wallet' and subprocess.run(
                ['adb', 'shell', 'pidof', 'com.rodrigocarraresi.clavis.pilot.offline'],
                capture_output=True, timeout=10).returncode:
            time.sleep(3)
            break
        time.sleep(1)
    process = subprocess.run(['adb', 'shell', 'pidof', 'com.rodrigocarraresi.clavis.pilot.offline'],
                             capture_output=True, timeout=10, check=False)
    print('Offline lab process still running:', process.returncode == 0, flush=True)
    if process.returncode != 0 and labels[0] == 'Create test wallet':
        # The fresh emulator has not created a wallet or shown a backup.
        # Classify startup failures in memory. Never print raw logs or user values.
        crash = adb('logcat', '-b', 'crash', '-d').decode(errors='replace') + '\n' + adb('logcat', '-b', 'main', '-d').decode(errors='replace')
        crash = '\n'.join(row for row in crash.splitlines() if re.search(r'bare|WDK|ReactNativeJS|DEBUG |libc +:|Abort message|worklet|FATAL EXCEPTION', row, re.I))
        # No wallet yet. Show only known startup keywords in their original order.
        vocabulary = set('''error uncaught exception abort message fatal java lang javascript runtime for on in at with of not is cannot able unable to could find no such file or directory failed load addon registered by module unsupported unknown new symbol missing permission denied invalid argument not permitted access operation read write open socket bind listen connect address family network internet system process getuid setuid getgid gid uid linux os errno port function global object path platform host android native code builtin expected invalid name value reference import require memory limit stack out heap allocation sandbox signal warning worklet barekit v8 js ipc main undefined has does exist implementation package source line thrown resolved resolution export file byte bytes string handler init initialization constructor null unhandled exit bad syntax exception buffer key size start starting created failure called dlopen error abort unsupported error virtual device lib dependency check library version class typeerror syntaxerror rangeerror referenceerror error eperm eacces enoent einval enosys eisdir eaddrinuse eafnosupport epipe ebadf uv run assert syscall terminating reason libc libcxx malloc illegal denied from was thread to disabled could initialize'''.split())
        for row in crash.splitlines():
            if not re.search(r'uncaught|worklet|bare|abort message',row,re.I): continue
            words = re.findall(r'[a-zA-Z0-9._-]+', row.lower())
            known = [w for w in words if w in vocabulary or w.startswith(('bare-', 'libbare', 'err_', 'uv_', 'js_', 'wdk-', 'libuv', 'libc.', 'eacces'))]
            if known and 'libbare-kit.so' not in known: print('Startup keywords', ' '.join(known)[:200])
        for kind in ['assertion failed', 'assert', 'zygote', 'not available', 'UnhandledPromiseRejection',
                     'module_not_found', 'failed', 'libuv', 'not registered', 'Unable to load', 'CANNOT_LOAD',
                     'not defined', 'unhandled rejection', 'invalid argument', 'Fatal error', 'Worklet',
                     'addon registered', 'abort called', 'check failed', 'snapshot', 'external reference', 'entropy',
                     'unreachable', 'bare_module', 'SIGSEGV', 'stack', 'sandbox', 'mmap', 'symbol', 'v8::', 'ICU']:
            if kind.lower() in crash.lower(): print('Error category:', kind)
        for pos in re.findall(r'#\d+ pc ([a-f0-9]{6,16}) +[^\n]*?libbare-kit.so', crash)[:10]:
            print('Library offset:', pos)
        for name in sorted(set(re.findall(r'\b(?:lib[\w.-]{2,64}\.so|(?:bare_|uv_|js_|v8::|ERR_|MODULE_)[A-Za-z0-9_:]{3,76})', crash))):
            print('Startup symbol:', name)
        for tag in ['Error:', 'Cannot find module', 'could not resolve', 'not found', 'not supported',
                    'addon', 'unhandled', 'uncaught', 'assertion', 'permission denied', 'unsupported',
                    'ENOENT', 'undefined symbol', 'invalid', 'memory', 'snapshot', 'V8 Fatal', 'abort message',
                    'out of bounds', 'dlopen', 'module resolution', 'unsupported engine', 'version mismatch',
                    'bare_runtime', 'malloc', 'failed to load', 'Thread', 'crypto', 'sodium', 'b4a', 'libudx', 'stack overflow',
                    'bare-fs', 'bare-os', 'bare-url', 'bare-path', 'bare-crypto', 'bare-buffer', 'bare-tcp', 'bare-tty',
                    'ModuleError', 'SyntaxError', 'ReferenceError', 'Uncaught Exception', 'ERR_MODULE_NOT_FOUND']:
            if tag.lower() in crash.lower(): print('Runtime marker:', tag)
        markers = ['JavascriptException', 'SecurityException', 'UnsatisfiedLinkError',
                   'OutOfMemoryError', 'NullPointerException', 'ClassNotFoundException',
                   'IllegalStateException', 'IllegalArgumentException', 'RuntimeException',
                   'SIGABRT', 'SIGSEGV', 'SIGILL', 'SIGTRAP', 'libbare', 'libhermes',
                   'ACCESS_NETWORK_STATE', 'INTERNET', 'READ_MEDIA_IMAGES', 'permission',
                   'Worklet', 'KeyStore', 'Keychain', 'SecureStore', 'MMKV', 'screen capture',
                   'NetworkCallback', 'ConnectivityManager', 'libreactnative', 'libc++',
                   'ReferenceError', 'TypeError', 'Invariant Violation', 'not a function',
                   'Cannot read', 'undefined', 'Text strings', 'Maximum update depth',
                   'Invalid hook', 'crypto', 'BigInt', 'URL', 'Buffer', 'WebSocket', 'SharedArrayBuffer']
        print('Startup categories:', [label for label in markers if label.lower() in crash.lower()])
        # Report only fixed code locations in the minified JS bundle.
        for line, column in re.findall(r'(?:index.android.bundle|address at [^: ]+\.bundle):(\d{1,6}):(\d{1,9})', crash)[:5]:
            print('Bundle position', int(line), int(column))
    raise RuntimeError('Missing public screen ' + labels[0])


def tap(*labels):
    x, y, right, bottom = wait_label(*labels)
    adb('shell', 'input', 'tap', str((x + right) // 2), str((y + bottom) // 2))


def confirm(pin):
    # Our own fresh AVD has a device credential and no biometric enrolment.
    time.sleep(2)
    for digit in pin:
        adb('shell', 'input', 'keyevent', 'KEYCODE_' + digit)
    adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER')
    time.sleep(2)


if (os.getenv('GITHUB_ACTIONS') != 'true' or os.getenv('ANDROID_SERIAL') != 'emulator-5554'
        or not any(adb('shell', 'getprop', name).strip() == b'1'
                   for name in ['ro.kernel.qemu', 'ro.boot.qemu'])
        or adb('emu', 'avd', 'name').splitlines()[0] != b'clavis_lab'):
    raise RuntimeError('Use only the new CI emulator')

# Set a single-use lock only on this new test device and discard it with the AVD.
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
