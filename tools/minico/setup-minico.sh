#!/usr/bin/env bash
set -euo pipefail
verify() {
  [ ! -L "$1" ] && [ -f "$1" ] && [ "$(stat -c %s "$1")" = "$2" ] &&
    printf '%s  %s\n' "$3" "$1" | sha256sum -c -
}
promote_partial() {
  local part=$1 dest=$2
  mv -T -n -- "$part" "$dest" || return
  if [ -e "$part" ] || [ -L "$part" ]; then
    echo "Refusing to replace existing $dest; verified partial retained" >&2
    return 1
  fi
}
fetch_checked() {
  local url=$1 dest=$2 size=$3 sha=$4 part="$2.part" part_size
  if [ -L "$dest" ]; then
    echo "Refusing symbolic-link destination $dest" >&2
    return 1
  fi
  if verify "$dest" "$size" "$sha"; then return; fi
  [ ! -e "$dest" ] || { echo "Refusing to replace existing unverified $dest" >&2; return 1; }
  if [ -L "$part" ] || { [ -e "$part" ] && [ ! -f "$part" ]; }; then
    echo "Refusing non-regular partial download $part" >&2
    return 1
  fi
  if [ -f "$part" ]; then
    part_size=$(stat -c %s "$part") || return
    if [ "$part_size" -ge "$size" ]; then
      if verify "$part" "$size" "$sha"; then
        promote_partial "$part" "$dest"
        return
      fi
      echo "Discarding invalid complete or oversized partial $part" >&2
      rm -f -- "$part" || return
    fi
  fi
  curl -fL --retry 2 --retry-delay 2 --max-time 1800 --no-progress-meter --continue-at - "$url" -o "$part" || return
  if ! verify "$part" "$size" "$sha"; then
    echo "Discarding invalid completed download $part; retry to download afresh" >&2
    if [ -f "$part" ] && [ ! -L "$part" ]; then rm -f -- "$part" || return; fi
    return 1
  fi
  promote_partial "$part" "$dest"
}
main() {
  toolchain="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
  mkdir -p "$toolchain/models" "$toolchain/llama-cpp"
  model=Minico-M2.1-1.7B-Q4_K_M.gguf
  model_sha=0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db
  model_size=1099628736
  revision=6be0a2d192e956ad2137a7c339e837c1c6c14c57
  repo=https://huggingface.co/Mincofficial/Minico-M2.1-1.7B-GGUF
  archive=llama-b13368-bin-ubuntu-x64.tar.gz
  archive_sha=20bc773e5520fd593df1cd7f51d9845f4b7e565296fbda940db739727358ba83
  archive_size=24501903
  server_sha=83e9fb9dc312deff07f9fc13b8d1d1bba6c0f4831e0120f48ce020832ab2b006
  for f in LICENSE MODIFICATIONS.md README.md SHA256SUMS; do
    curl -fLsS --retry 2 --max-time 30 "$repo/resolve/$revision/$f" -o "$toolchain/models/$f"
  done
  grep -Fx "$model_sha  $model" "$toolchain/models/SHA256SUMS"
  fetch_checked "$repo/resolve/$revision/$model?download=true" "$toolchain/models/$model" "$model_size" "$model_sha"
  fetch_checked "https://github.com/ggml-org/llama.cpp/releases/download/b13368/$archive" "$toolchain/llama-cpp/$archive" "$archive_size" "$archive_sha"
  mkdir -p "$toolchain/llama-cpp/b13368"
  tar --no-same-owner --no-same-permissions -xzf "$toolchain/llama-cpp/$archive" -C "$toolchain/llama-cpp/b13368"
  server="$toolchain/llama-cpp/b13368/llama-b13368/llama-server"
  printf '%s  %s\n' "$server_sha" "$server" | sha256sum -c -
  LD_LIBRARY_PATH="$(dirname "$server")${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" "$server" --version
}
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
