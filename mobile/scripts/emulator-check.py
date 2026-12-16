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


def wait_label(*labels):
    for _ in range(10):
        try:
            tree = public_screen()
        except (ValueError, ET.ParseError, subprocess.SubprocessError):
            time.sleep(1)
            continue
        for node in tree.iter('node'):
            if node.get('text') in labels or node.get('content-desc') in labels:
                print('Rendered', labels[0], flush=True)
                return [int(n) for n in re.findall(r'\d+', node.get('bounds'))]
        time.sleep(1)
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

tap('Test recovery', 'Testar recuperação')
wait_label('Create test wallet', 'Criar carteira de teste')
wait_label('Restore test wallet', 'Recuperar carteira de teste')
# Set a single-use lock only on this new test device and discard it with the AVD.
pin = str(100000 + secrets.randbelow(900000))
adb('shell', 'locksettings', 'set-pin', pin)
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
