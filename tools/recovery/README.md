# Linux x86_64 recovery bootstrap

After cloning a verified Git bundle or extracting a verified source ZIP, from the project root:

```bash
bash tools/recovery/bootstrap.sh --qa-browser --model --build
```

Requires Node/npm, curl, tar, sha256sum, Git (if restoring Git history) on Linux x86_64, network for missing pinned public dependencies and 1.10GB model. The bootstrap defaults to a sibling local toolchain, not a global install. Override with TOOLCHAIN_ROOT. With no flags it restores Bun1.5.0+frozen project dependencies only. Flags:

- --qa-browser: pinned playwright-core1.66.1, @sparticuz/chromium158.0.1 and exact extracted Chromium158.0.8127.0 hash.
- --model: existing official checksummed Minico and llama.cpp setup; verifies cached weights rather than redownloading them, but refreshes small official model notices.
- --build: production build and verified GLB compression sidecars.

Exact Bun/Linux binary hash and browser binary hash are checked. An unexpected Bun or Chromium binary fails closed rather than being silently used. The script does not start a server, publish, push, or modify case/WASM. Install/use network and disk space only where authorized. For a local live investigation use the existing launcher:

```bash
export TOOLCHAIN_ROOT="$(cd .. && pwd)/toolchain"
export PATH="$TOOLCHAIN_ROOT/bun/node_modules/.bin:$PATH"
bash tools/deploy/run-local.sh
```

Windows uses [pinned Windows setup](../minico/WINDOWS.md), not this Linux bootstrap.

On 30 Dec 2026 a cloud VM reset during desktop QA. The full b1f2d62 bundle was materialized from private Library, exact SHA/full fsck/clean HEAD verified, root removed the local bundle origin. The individual pinned Bun/npm, frozen dependency, Chromium and official model setup steps were actually rerun in the new environment; 359 app tests/TypeScript, 7 Bun tests/83 assertions and build:local passed. Subsequently the composed script with all flags actually passed using already reinstalled components; this is not a second fresh network install. No performance comparison across changed VM. See [restore validation](../../docs/testing/vm-reset-recovery/README.md).
