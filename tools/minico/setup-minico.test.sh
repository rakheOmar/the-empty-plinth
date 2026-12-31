#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/setup-minico.sh"
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
source_file="$root/source"
for ((i=0; i<100; i++)); do printf 'expected artifact prefix\n'; done > "$source_file"
printf 'complete suffix\n' >> "$source_file"
size=$(stat -c %s "$source_file")
sha=$(sha256sum "$source_file" | cut -d ' ' -f 1)
url="file://$source_file"
missing="file://$root/nonexistent"
expect_failure() {
  if "$@"; then
    echo "Unexpected success: $*" >&2
    exit 1
  fi
}
expect_absent() {
  [ ! -e "$1" ] && [ ! -L "$1" ]
}

dest="$root/bad-prefix"
printf '!' > "$dest.part"
dd if="$source_file" bs=1 skip=1 count=99 status=none >> "$dest.part"
expect_failure fetch_checked "$url" "$dest" "$size" "$sha"
expect_absent "$dest"
expect_absent "$dest.part"
fetch_checked "$url" "$dest" "$size" "$sha"
cmp "$source_file" "$dest"
echo 'PASS corrupt resumed prefix: failed verification leaves no bad partial; next invocation succeeds'

dest="$root/complete"
cp "$source_file" "$dest.part"
fetch_checked "$missing" "$dest" "$size" "$sha"
expect_absent "$dest.part"
cmp "$source_file" "$dest"
fetch_checked "$missing" "$dest" "$size" "$sha"
echo 'PASS complete verified partial promoted and final reused without download'

for case in complete-bad oversize; do
  dest="$root/$case"
  cp "$source_file" "$dest.part"
  printf '!' | dd of="$dest.part" bs=1 conv=notrunc status=none
  if [ "$case" = oversize ]; then printf '!' >> "$dest.part"; fi
  fetch_checked "$url" "$dest" "$size" "$sha"
  cmp "$source_file" "$dest"
  expect_absent "$dest.part"
done
echo 'PASS full corrupt and oversized partial recover automatically'

dest="$root/interrupted"
(
  curl() {
    local output=${@: -1}
    head -c 96 "$source_file" > "$output"
    return 18
  }
  expect_failure fetch_checked "$url" "$dest" "$size" "$sha"
)
expect_absent "$dest"
[ "$(stat -c %s "$dest.part")" -eq 96 ]
cmp "$dest.part" <(head -c 96 "$source_file")
fetch_checked "$url" "$dest" "$size" "$sha"
cmp "$source_file" "$dest"
echo 'PASS incomplete error retains valid prefix and exact resume succeeds'

dest="$root/short-success"
printf 'unexpected shorter source' > "$root/short"
expect_failure fetch_checked "file://$root/short" "$dest" "$size" "$sha"
expect_absent "$dest"
expect_absent "$dest.part"
echo 'PASS successful undersized transfer is rejected and cleared'

dest="$root/invalid-final"
printf 'unrelated existing file' > "$dest"
expect_failure fetch_checked "$url" "$dest" "$size" "$sha"
[ "$(cat "$dest")" = 'unrelated existing file' ]
expect_absent "$dest.part"
dest="$root/raced-final"
(
  curl() {
    cp "$source_file" "${@: -1}"
    printf 'another process created this' > "$dest"
  }
  expect_failure fetch_checked "$url" "$dest" "$size" "$sha"
)
[ "$(cat "$dest")" = 'another process created this' ]
cmp "$source_file" "$dest.part"
echo 'PASS invalid final and newly occupied final stay untouched'

printf 'unrelated target' > "$root/target"
for kind in final-link part-link final-broken part-broken; do
  dest="$root/$kind"
  link="$dest"
  if [[ "$kind" == part-* ]]; then link="$dest.part"; fi
  target="$root/target"
  if [[ "$kind" == *-broken ]]; then target="$root/missing-target"; fi
  ln -s "$target" "$link"
  expect_failure fetch_checked "$url" "$dest" "$size" "$sha"
  [ -L "$link" ] && [ "$(readlink "$link")" = "$target" ]
  [ "$(cat "$root/target")" = 'unrelated target' ]
  expect_absent "$root/missing-target"
done
dest="$root/nonregular"
mkdir "$dest.part"
expect_failure fetch_checked "$url" "$dest" "$size" "$sha"
[ -d "$dest.part" ]
echo 'PASS symlinks and directory partials refused without touching targets'
echo 'All seven setup-minico local fixture groups passed.'
