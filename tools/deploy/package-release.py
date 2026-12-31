#!/usr/bin/env python3
"""Package an exact approved, already-built private Empty Plinth release and verify it locally."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import select
import shutil
import stat
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
import zipfile

ROOT_DIR = "The-Empty-Plinth"
STATIC_ROOTS = {'assets', 'cast', 'fallback', 'audio'}
PROGRAM_FILES = [
    'tools/deploy/serve.mjs', 'tools/deploy/README.md', 'tools/deploy/run-local.sh',
    'tools/minico/setup-minico.sh', 'tools/minico/run-minico.sh',
    'tools/minico/README.md', 'tools/minico/WINDOWS.md', 'tools/minico/manifest.json',
    'tools/minico/LICENSE-MINICO', 'tools/minico/MODEL-CARD.md',
    'tools/minico/MODEL-SHA256SUMS', 'tools/minico/MODIFICATIONS-MINICO.md',
]
KNOWN_FRONTEND = {
    'tailwindcss', 'shadcn', 'tw-animate-css', '@fontsource-variable/inter',
    '@fontsource-variable/newsreader', 'react', 'react-dom', 'scheduler',
    'three', '@phosphor-icons/react', 'radix-ui', 'cn', 'class-variance-authority',
}
RECOGNIZED_NOTICE = re.compile(r'^(licen[sc]es?|copying|notice|copyright|ofl|authors?)(?:[._-].*)?$', re.I)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args], text=True).strip()


def package_roots(directory):
    """Walk package roots, including nested installs, excluding tooling caches/symlinks."""
    if not directory.is_dir():
        return
    for p in sorted(directory.iterdir()):
        if p.name.startswith('.') or p.is_symlink() or not p.is_dir():
            continue
        children = sorted(p.iterdir()) if p.name.startswith('@') else [p]
        for package in children:
            if not package.is_dir() or package.is_symlink():
                continue
            if not (package / 'package.json').is_file():
                continue
            yield package
            yield from package_roots(package / 'node_modules')


def notices(repo):
    node_modules = repo / 'node_modules'
    metadata = {}
    all_notices = {}
    direct_notice = set()
    for root in package_roots(node_modules):
        manifest = json.loads((root / 'package.json').read_text(encoding='utf-8'))
        name, version = str(manifest.get('name', '?')), str(manifest.get('version', '?'))
        installation = root.relative_to(node_modules).as_posix()
        row = {'name': name, 'version': version, 'license': manifest.get('license', manifest.get('licenses')), 'notices': []}
        for p in sorted(root.iterdir()):
            if not RECOGNIZED_NOTICE.fullmatch(p.name) or p.is_symlink():
                continue
            candidates = [p] if p.is_file() else sorted(p.rglob('*')) if p.is_dir() else []
            for f in candidates:
                if not f.is_file() or f.is_symlink():
                    continue
                rel = f.relative_to(root).as_posix()
                dest = str(PurePosixPath('THIRD-PARTY-NOTICES', installation, rel))
                all_notices[dest] = f.read_bytes()
                row['notices'].append(dest)
                direct_notice.add(name)
        metadata[installation] = row
    absent = sorted(KNOWN_FRONTEND - direct_notice)
    if absent:
        raise RuntimeError(f'Missing notice files for known front-end dependencies: {absent}')
    index = {
        'scope': 'Conservative notice inventory of installed locked package roots; includes build dependencies not necessarily bundled in the app. Package metadata is supplied by each package. Missing root notice is not a legal determination.',
        'known_frontend_imports_and_runtime': sorted(KNOWN_FRONTEND),
        'packages': metadata,
    }
    all_notices['THIRD-PARTY-NOTICES/index.json'] = (json.dumps(index, sort_keys=True, indent=2) + '\n').encode()
    return all_notices, index


def instructions(commit):
    return f"""# The Empty Plinth — private prebuilt game

This archive contains the prebuilt browser game at source commit `{commit}`, its local-only production server, and optional pinned Minico setup documentation. The model weights and native inference executables are not included. Source and editable art are available in separate backups.

## Play now (Windows or Linux)

1. Extract the entire archive into a local folder. Do not run from inside the ZIP.
2. Install **Bun 1.5.0** for your platform from https://bun.sh if it isn't already installed. Confirm with `bun --version`.
3. Open PowerShell (Windows) or Terminal (Linux), change to the **The-Empty-Plinth** extracted directory, and run:

```
bun tools/deploy/serve.mjs
```

4. Open http://127.0.0.1:4173 in your browser on that same computer. For low-bandwidth stills, open http://127.0.0.1:4173/?render=static instead.

No frontend dependency installation, frontend build, Node/npm, Blood compiler or Blender/Baku installation is required to play the prebuilt documentary case. Keep the terminal open while playing. Ctrl+C stops the local game server. Play through evidence and supported findings even when the model status is offline. Browser-local progress belongs to the current browser profile and local URL; it is not transferred by this ZIP. Keep a tab open and use Retry save if local storage is temporarily unavailable.

The server intentionally binds to localhost. Do not expose it publicly or open an unauthenticated model endpoint.

## Optional live witness AI (separate pinned download)

The documentary game is playable without this step. Real witness inference requires the official **Minico M2.1 1.7B Q4_K_M GGUF** (1,099,628,736 bytes) and pinned **llama.cpp b13368**. The official SHA-256 hashes, URLs, and license notices are included under `tools/minico/`.

On Linux x86-64 from the extracted directory:

```bash
bash tools/minico/setup-minico.sh "$PWD/toolchain"
TOOLCHAIN_ROOT="$PWD/toolchain" bash tools/minico/run-minico.sh
```

The second command runs the model in its own foreground terminal. When ready, start the prebuilt game server in another terminal using Step 3 above. This download requires curl, tar, sha256sum and network access. Both local listeners use 127.0.0.1; keep them private.

On Windows x64, follow the checksum-verified pinned download and native launch instructions in **tools/minico/WINDOWS.md** (optional NVIDIA CUDA build or CPU fallback). For the web-app step, ignore that source project's `bun install`/`bun run dev` instructions and instead use Step 3 above to launch the existing prebuilt app. Physical Windows execution and GPU performance have not been independently verified. Check actual driver compatibility before using CUDA.

## Integrity and notices

`SHA256SUMS.txt` identifies every included file except itself; the archive also ships a separate archive SHA-256. `THIRD-PARTY-NOTICES/` conservatively includes notices from installed locked package roots (not every listed package is necessarily bundled). Cast asset attribution is under `dist/cast/`; model license and modification notices are in `tools/minico/`.

**Private local release.** This is not a hosted or submitted hackathon entry; no public URL or remote model service is created.
""".encode()


def build_package(repo, commit, output):
    actual = git(repo, 'rev-parse', 'HEAD')
    if actual != git(repo, 'rev-parse', commit):
        raise RuntimeError(f'Expected {commit}, actual {actual}')
    if git(repo, 'status', '--porcelain'):
        raise RuntimeError('Source must be clean before packaging.')
    dist = repo / 'dist'
    files = {}
    mode = {}
    for p in sorted(dist.rglob('*')):
        if p.is_symlink():
            raise RuntimeError(f'Unexpected symlink: {p}')
        if p.is_file():
            local = p.relative_to(dist)
            if local.parts[0] not in STATIC_ROOTS | {'.glb-brotli', 'index.html'} or p.suffix == '.map':
                raise RuntimeError(f'Unexpected built payload: {local}')
            rel = p.relative_to(repo).as_posix()
            files[rel] = p.read_bytes()
    entry = files['dist/index.html'].decode()
    js = re.search(r'<script[^>]+src=["\'](/assets/[^"\'?]+\.js)["\']', entry, re.I)
    assert js and 'dist' + js[1] in files and '/src/' not in entry, 'Not a built game entry'
    engine = (repo/'engine/build/engine.wasm').read_bytes()
    assert sum(data == engine for rel, data in files.items() if rel.endswith('.wasm')) == 1, 'Pinned Blood WASM not in dist'
    for p in sorted((repo/'public').rglob('*')):
        if p.is_file():
            rel = 'dist/' + p.relative_to(repo/'public').as_posix()
            assert files.get(rel) == p.read_bytes(), f'Public asset not identical: {rel}'
    sidecars = json.loads(files['dist/.glb-brotli/manifest.json'])
    assert len(sidecars) == 16, f'Expected all 16 precompressed GLB sidecars, found {len(sidecars)}'
    for route, item in sidecars.items():
        source = files['dist' + route]
        encoded = files['dist/.glb-brotli/' + item['source'] + '.br']
        assert sha(source) == item['source'] and sha(encoded) == item['digest'], f'Sidecar digest failed {route}'
    for rel in PROGRAM_FILES:
        p = repo / rel
        files[rel] = p.read_bytes()
        if rel.endswith('.sh'):
            mode[rel] = 0o755
    assert 'dist/cast/LICENSE.md' in files and 'dist/cast/SOURCES.md' in files
    license_files, index = notices(repo)
    files.update(license_files)
    files['README.md'] = instructions(actual)
    info = {
        'sourceCommit': actual,
        'bunVersion': '1.5.0',
        'builtEngineSha256': sha(engine),
        'builtEntry': js[1],
        'glbSidecarCount': len(sidecars),
        'distAssetCount': sum(rel.startswith('dist/') for rel in files),
        'noticePackageCount': len(index['packages']),
        'noticeFileCount': len(license_files) - 1,
        'noticePackagesWithoutRootFiles': [row['name'] for row in index['packages'].values() if not row['notices']],
        'modelIncluded': False,
        'nodeModulesIncluded': False,
        'deployment': 'private local only',
    }
    files['RELEASE.json'] = (json.dumps(info, indent=2, sort_keys=True) + '\n').encode()
    files['SHA256SUMS.txt'] = ''.join(f'{sha(data)}  {rel}\n' for rel, data in sorted(files.items())).encode()
    # Stable ordering, normalized file timestamps, fixed executable bits.
    archive = output / f'Empty-Plinth-Private-Prebuilt-{actual[:7]}.zip'
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for rel, data in sorted(files.items()):
            item = zipfile.ZipInfo(ROOT_DIR + '/' + rel, date_time=(2020, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.external_attr = (stat.S_IFREG | mode.get(rel, 0o644)) << 16
            item.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(item, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    digest = sha(archive.read_bytes())
    archive.with_suffix('.zip.sha256').write_text(f'{digest}  {archive.name}\n')
    info.update(archive=str(archive), archiveSha256=digest, archiveBytes=archive.stat().st_size, fileCount=len(files))
    return archive, info


def verify_package(archive, bun, output):
    verification = {}
    with tempfile.TemporaryDirectory(prefix='empty-plinth-release-verify-', dir=output) as tmp:
        temp = Path(tmp)
        with zipfile.ZipFile(archive) as z:
            assert z.testzip() is None, 'Corrupt zip entry'
            for item in z.infolist():
                p = PurePosixPath(item.filename)
                assert p.parts[0] == ROOT_DIR and not p.is_absolute() and '..' not in p.parts, 'Invalid archive path'
                dest = temp.joinpath(*p.parts)
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(z.read(item.filename))
                os.chmod(dest, stat.S_IMODE(item.external_attr >> 16))
        extracted = temp/ROOT_DIR
        assert not (extracted/'node_modules').exists() and not (extracted/'package.json').exists()
        assert not (extracted/'src').exists() and not (extracted/'engine').exists() and not (extracted/'.git').exists()
        expected = {}
        for line in (extracted/'SHA256SUMS.txt').read_text().splitlines():
            digest, rel = line.split('  ', 1)
            assert sha((extracted / rel).read_bytes()) == digest, f'File digest mismatch: {rel}'
            expected[rel] = digest
        actual = {p.relative_to(extracted).as_posix() for p in extracted.rglob('*') if p.is_file()}
        assert actual == set(expected) | {'SHA256SUMS.txt'} and expected
        dist = extracted/'dist'
        for p in extracted.rglob('*'):
            assert p.suffix.lower() not in {'.gguf', '.exe', '.dll', '.so'}, f'Unexpected model/native binary {p}'
        verification['extractedFilesVerified'] = len(expected)
        verification['noNodeModulesOrFrontendBuild'] = True
        verification['bunVersion'] = subprocess.check_output([bun, '--version'], text=True).strip()
        assert verification['bunVersion'] == '1.5.0'
        proc = subprocess.Popen([bun, 'tools/deploy/serve.mjs'], cwd=extracted, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                env={**os.environ, 'PORT': '0', 'MINICO_PORT': '5893', 'DIST_DIR': 'dist'})
        logs = []
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            assert proc.stdout
            deadline = time.monotonic() + 30
            origin = None
            while time.monotonic() < deadline:
                if proc.poll() is not None: raise RuntimeError('Local server stopped: ' + ''.join(logs))
                ready,_,_ = select.select([proc.stdout],[],[],0.2)
                if not ready: continue
                line = proc.stdout.readline()
                logs.append(line)
                matched = re.search(r'local production server: (http://127\.0\.0\.1:\d+)', line)
                if matched:
                    origin = matched.group(1)
                    break
            assert origin, 'Local server failed to report its URL'
            verification['localServer'] = origin
            def request(route, accept='identity'):
                req = urllib.request.Request(origin+route,headers={'Accept-Encoding':accept})
                with opener.open(req, timeout=10) as r:
                    return r.read(), r.headers, r.status
            paths = {'/': 'dist/index.html'}
            for rel in expected:
                p = PurePosixPath(rel)
                if p.parts[0] == 'dist' and (p.parts[1] in STATIC_ROOTS or p.parts[1]=='index.html'):
                    paths['/' + urllib.parse.quote('/'.join(p.parts[1:]),safe='/')] = rel
            for route, rel in paths.items():
                data, headers, status = request(route)
                assert status == 200 and sha(data) == expected[rel], f'HTTP asset mismatch: {route}'
                assert headers.get('Content-Encoding') is None, f'Expected identity transfer: {route}'
                assert int(headers.get('Content-Length')) == len(data), f'HTTP length mismatch: {route}'
            verification['httpAssetShasVerified'] = len(paths)
            verification['httpIdentityBytes'] = sum((extracted / rel).stat().st_size for rel in paths.values())
            manifest = json.loads((dist/'.glb-brotli/manifest.json').read_text())
            for route, item in manifest.items():
                data, headers, status = request(route,'br')
                assert status == 200 and headers.get('Content-Encoding') == 'br' and sha(data) == item['digest']
                assert int(headers.get('X-File-Size')) == (dist/route[1:]).stat().st_size
            verification['compressedGlbWireShasVerified'] = len(manifest)
            verification['modelRequests'] = 0
            verification['browserLaunched'] = False
            verification['physicalWindowsTested'] = False
        finally:
            if proc.poll() is None:
                proc.terminate()
                try: proc.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    proc.kill(); proc.wait(timeout=4)
            if proc.stdout:
                logs.append(proc.stdout.read() or '')
            (output/'private-release-server.log').write_text(''.join(logs))
            verification['serverStopped'] = proc.poll() is not None
        assert verification['serverStopped']
    return verification


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--repo', type=Path, required=True)
    parser.add_argument('--commit', required=True)
    parser.add_argument('--bun', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    output = args.out.resolve(); output.mkdir(parents=True, exist_ok=True)
    archive, info = build_package(args.repo.resolve(), args.commit, output)
    print(json.dumps(info,indent=2), flush=True)
    raw = {'release': info, 'verification':verify_package(archive,str(args.bun.resolve()),output)}
    (output/'private-release-verification.json').write_text(json.dumps(raw,indent=2,sort_keys=True)+'\n')
    print(json.dumps(raw['verification'],indent=2),flush=True)
