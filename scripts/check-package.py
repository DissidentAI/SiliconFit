"""Smoke-test final containers on the matching native release worker. No model downloads."""
import hashlib
import json
from pathlib import Path
import platform
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / 'build'
OUT = BUILD / 'release'
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
WINDOWS = platform.system() == 'Windows'
EXE = BUILD / ('siliconfit.exe' if WINDOWS else 'siliconfit')


def digest(file):
    with file.open('rb') as stream:
        h = hashlib.sha256()
        for chunk in iter(lambda: stream.read(1048576), b''):
            h.update(chunk)
    return h.digest()


def run(*args):
    return subprocess.check_output(list(args), timeout=90, encoding='utf8').strip()


def verify(executable, reference=EXE):
    if digest(executable) != digest(reference):
        raise ValueError('Packaged executable differs from its signed staging copy')
    if run(executable, '--version') != VERSION:
        raise ValueError('Unexpected packaged version')
    data = json.loads(run(executable, 'simulate', '--device', 'Google Pixel 9', '--app-limit', '3', '--json'))
    if (data['hardware']['os'] != 'Android' or data['hardware']['ramGB'] != 12
            or not data['simulated'] or not data['results']
            or any(row['speed'] is not None for row in data['results'])):
        raise ValueError('Packaged mobile simulator failed')
    matches = json.loads(run(executable, 'library', '--search', 'qwen3:8b-q8_0', '--json'))
    if len(matches) != 1 or '8b-q8_0' not in matches[0]['tags']:
        raise ValueError('Packaged model lookup failed')
    print('Verified packaged database and simulation on', platform.system(), platform.machine())


def artifact(suffix):
    file, = OUT.glob('SiliconFit-*.' + suffix)
    return file.resolve()


with tempfile.TemporaryDirectory(prefix='siliconfit-package-') as temporary:
    if WINDOWS:
        verify(artifact('exe'))
    elif platform.system() == 'Darwin':
        dmg = artifact('dmg')
        mount = Path(temporary) / 'disk'
        mount.mkdir()
        run('hdiutil', 'verify', dmg)
        run('hdiutil', 'attach', '-readonly', '-nobrowse', '-mountpoint', mount, dmg)
        try:
            app = mount / 'SiliconFit.app'
            run('codesign', '--verify', app)
            # Signing the .app also seals Info.plist in the Mach-O signature.
            # Compare to that final signed copy and run the executable on the mounted image.
            staged = BUILD / 'disk/SiliconFit.app'
            run('codesign', '--verify', staged)
            verify(app / 'Contents/MacOS/siliconfit', staged / 'Contents/MacOS/siliconfit')
        finally:
            run('hdiutil', 'detach', mount)
    elif platform.system() == 'Linux':
        folder = Path(temporary) / 'deb'
        run('dpkg-deb', '-x', artifact('deb'), folder)
        verify(folder / 'usr/bin/siliconfit')
        if run(artifact('AppImage'), '--appimage-extract-and-run', '--version') != VERSION:
            raise ValueError('AppImage version mismatch')
    else:
        raise RuntimeError('Unsupported release target')
