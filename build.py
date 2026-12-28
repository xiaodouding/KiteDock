"""Prepare exact build inputs, or assemble a Windows ZIP with a signed APK."""
import hashlib
import json
import sys
import tarfile
import urllib.request
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
cache = root / '.cache'

def digest(data):
    return hashlib.sha256(data).hexdigest()


def fetch():
    for name, (url, expected) in json.loads((root/'dependencies.json').read_text()).items():
        dest = cache / name
        if dest.is_file() and digest(dest.read_bytes()) == expected:
            continue
        print('Downloading', name)
        with urllib.request.urlopen(url, timeout=120) as response:
            data = response.read()
        if digest(data) != expected:
            raise ValueError(f'Unexpected SHA-256: {name}')
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)


def pack(apk):
    with tarfile.open(cache/'iroh.tgz') as archive:
        native = archive.extractfile('package/iroh.win32-x64-msvc.node').read()
    if digest(native) != '745b21a3b3679c0bab6d04fc8c024f3d2898a5b4b0bb0358eecef41a217aa62f':
        raise ValueError('Unexpected Windows module')
    files = {'desktop/iroh.node': native, 'mobile/KiteDock-1.9.3.apk': apk,
             'LICENSE': (root/'LICENSE').read_bytes()}
    for name in (root/'pack-files.txt').read_text().splitlines():
        if name not in files:
            files[name] = (root/'windows'/name).read_bytes()
    config = json.loads(files['desktop/release.json'])
    if config['apkSha256'] != digest(apk):
        config.update(apkSha256=digest(apk), share='', feed='')
        files['desktop/release.json'] = (json.dumps(config, ensure_ascii=False, indent=2)+'\n').encode()
    files['SHA256SUMS'] = ''.join(f'{digest(files[n])}  {n}\n' for n in sorted(files)).encode()
    output = root/'build/KiteDock-V2.3.zip'
    output.parent.mkdir(exist_ok=True)
    with ZipFile(output, 'w', ZIP_DEFLATED) as bundle:
        for name, data in sorted(files.items()):
            bundle.writestr('kitedock/'+name, data)
    with ZipFile(output) as bundle:
        if bundle.testzip() or any(bundle.read('kitedock/'+n) != b for n, b in files.items()):
            raise ValueError('Bundle verification failed')
    print(output, digest(output.read_bytes()))


if __name__ == '__main__':
    if sys.argv[1:] == ['fetch']:
        fetch()
    elif len(sys.argv) == 3 and sys.argv[1] == 'pack':
        fetch()
        pack(Path(sys.argv[2]).read_bytes())
    else:
        sys.exit('Usage: python build.py fetch | python build.py pack SIGNED.apk')
