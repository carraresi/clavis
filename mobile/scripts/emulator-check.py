"""Public screens of a blank CI emulator. No accounts or wallet creation."""
import re
import subprocess
import time
import xml.etree.ElementTree as ET

def adb(*args):
    return subprocess.check_output(['adb', *args], timeout=20)

def wait_label(*labels):
    for _ in range(12):
        try:
            dump = adb('exec-out', 'uiautomator', 'dump', '/dev/tty')
            tree = ET.fromstring(dump[:dump.index(b'</hierarchy>') + 12])
        except (ValueError, ET.ParseError, subprocess.SubprocessError):
            time.sleep(1)
            continue
        for node in tree.iter('node'):
            if node.get('text') in labels or node.get('content-desc') in labels:
                print('Rendered', labels[0])
                return [int(n) for n in re.findall(r'\d+', node.get('bounds'))]
        time.sleep(1)
    raise RuntimeError('Missing public screen ' + labels[0])

x, y, right, bottom = wait_label('Test recovery', 'Testar recuperação')
adb('shell', 'input', 'tap', str((x + right) // 2), str((y + bottom) // 2))
wait_label('Create test wallet', 'Criar carteira de teste')
wait_label('Restore test wallet', 'Recuperar carteira de teste')
