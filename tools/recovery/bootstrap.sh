#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
toolchain="${TOOLCHAIN_ROOT:-$(dirname "$repo")/toolchain}"
qa=0
model=0
build=0
while (($#)); do
  case "$1" in
    --qa-browser) qa=1 ;;
    --model) model=1 ;;
    --build) build=1 ;;
    *) printf 'Unknown option: %s\n' "$1" >&2; exit 2 ;;
  esac
  shift
done
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo 'Linux x86_64 required; use tools/minico/WINDOWS.md on Windows.' >&2; exit 1; }
command -v node >/dev/null
command -v npm >/dev/null
mkdir -p "$toolchain"/{bun,npm-cache,bun-cache,bun-tmp}
toolchain="$(cd "$toolchain" && pwd)"
bun="$toolchain/bun/node_modules/.bin/bun"
if [[ ! -x "$bun" ]]; then
  npm --prefix "$toolchain/bun" --cache "$toolchain/npm-cache" install --save-exact --no-audit --no-fund bun@1.5.0
fi
[[ "$("$bun" --version)" == 1.5.0 ]] || { echo 'Unexpected Bun version; refusing to proceed.' >&2; exit 1; }
printf '%s  %s\n' '323303f7f3d43ff465f76d452a6a3a4a95c1493f76a4441b3f819f9a4e197f63' "$bun" | sha256sum -c -
export PATH="$toolchain/bun/node_modules/.bin:$PATH"
export BUN_INSTALL_CACHE_DIR="$toolchain/bun-cache" TMPDIR="$toolchain/bun-tmp"
(cd "$repo" && "$bun" install --frozen-lockfile)
if ((qa)); then
  mkdir -p "$toolchain/browser-qa"
  npm --prefix "$toolchain/browser-qa" --cache "$toolchain/npm-cache" install --save-exact --no-audit --no-fund playwright-core@1.66.1 @sparticuz/chromium@158.0.1
  browser="$(cd "$toolchain/browser-qa" && TMPDIR=/tmp node --input-type=module -e 'import chromium from "@sparticuz/chromium";console.log(await chromium.executablePath())')"
  [[ "$("$browser" --version)" == 'Chromium 158.0.8127.0' ]] || { echo 'Unexpected browser version.' >&2; exit 1; }
  printf '%s  %s\n' '78af8b346e62fd075f14f898754c867a217302095cac0efb5560f9307aff3121' "$browser" | sha256sum -c -
fi
if ((model)); then
  bash "$repo/tools/minico/setup-minico.sh" "$toolchain"
fi
if ((build)); then
  (cd "$repo" && "$bun" run build:local)
fi
