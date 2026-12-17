"""Check native WDK worklet imports against the exact runtime packaged for each ABI."""
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile


def symbols(path, undefined):
    table = subprocess.check_output(['readelf', '--dyn-syms', '--wide', str(path)], text=True)
    names = set()
    for line in table.splitlines():
        fields = line.split()
        if len(fields) < 8 or fields[4] != 'GLOBAL' or (fields[6] == 'UND') != undefined:
            continue
        name = fields[7].split('@')[0]
        if name.startswith(('bare_', 'js_', 'uv_')):
            names.add(name)
    return names


def check(apk, bundle):
    linked = set(re.findall(r'linked:(lib[\w.-]+\.so)', Path(bundle).read_text()))
    if not any(lib.startswith('libbare-type.') for lib in linked):
        raise SystemExit('Missing native links in the generated Android worklet')
    errors = []
    with ZipFile(apk) as archive, tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'library.so'
        for abi in ('arm64-v8a', 'x86_64'):
            prefix = 'lib/' + abi + '/'
            path.write_bytes(archive.read(prefix + 'libbare-kit.so'))
            exports = symbols(path, False)
            for lib in sorted(linked):
                # bare-posix resolves to unsupported.js on Android, not its iOS binding.
                if lib.startswith('libbare-posix.'):
                    continue
                if prefix + lib not in archive.namelist():
                    errors.append(f'{abi} missing {lib}')
                    continue
                path.write_bytes(archive.read(prefix + lib))
                missing = symbols(path, True) - exports
                if missing:
                    errors.append(f'{abi} {lib} missing runtime exports {sorted(missing)}')
    if errors:
        raise SystemExit('\n'.join(errors))
    print('Bare runtime exports verified for both Android ABIs.')


if __name__ == '__main__':
    check(*sys.argv[1:])
