# Recovering a development checkpoint

The source ZIP and portable Git bundle contain the project, compiled Blood WebAssembly, authored case and asset masters, UI skills, original sound source, runtime assets, and verification notes. They deliberately omit `node_modules`, generated `dist`, and the 1.10 GB Minico model. Use the ZIP for a simple clean snapshot; use the bundle to continue the full local commit history.

## Restore with history

```bash
git clone -b local-improvements /path/to/Empty-Plinth-Local-History.bundle the-empty-plinth
cd the-empty-plinth
git status --short
git log -5 --oneline
bun install --frozen-lockfile
bun run typecheck
bun run test
bun run build
```

Separate [editable 3D source archives](art-sources/README.md) were recovered from the original private Library delivery and verified against all 16 runtime GLBs. The runtime source ZIP deliberately does not duplicate these large separate authoring archives.

The local history begins with reconstructed archived snapshots, not original upstream Git objects. Later verified changes have individual commits. The bundle is not a GitHub remote; clone and work locally without pushing. Use the source ZIP or a newer bundle if its reported commit is newer.

The web game can be explored without connecting the model. For real interviews, restore and run the exact pinned official Minico model and local CPU server with [the verified setup](../../tools/minico/README.md). No model weights or access credentials are included in either project backup. Launch Vite beside llama-server, or configure an appropriate local proxy.

The browser's local case save is separate from the source backup. It is bound to the exact current case and rules fingerprint; a changed version preserves incompatible save data and offers a deliberate new-investigation confirmation rather than silently overwriting it.

## Verify a backup

```bash
sha256sum Empty-Plinth-Gamer-First-<commit>.zip Empty-Plinth-Local-History.bundle
unzip -t Empty-Plinth-Gamer-First-<commit>.zip
git bundle verify /path/to/Empty-Plinth-Local-History.bundle
```

Compare the resulting hashes and commit with the checkpoint's delivery notes. A source archive reflects a specific commit, never uncommitted work in progress. Native Linux and WebAssembly artifacts are rebuilt from the current Blood source; the legacy Windows native executable may need rebuilding on Windows, as described in the main README.

## Verified restore (overnight checkpoint)

A clean no-checkout clone of the full `499f39d` bundle accepted the incremental `499f39d..4c532ef` bundle as an ordinary Git fetch. `git merge-base --is-ancestor` and `git fsck --full` both passed. The recovered ref was `4c532eff6156c6cce57c54dfcff065e3258988cb`; recovered bytes matched the independently verified Blood WASM (`bfc13074048d68d4ef61463b92e6b5fcaa67924a50f0683094ae718ced8357a9`), authored case (`61022366b263056bfabc7c53750fc2222518d945786b0ad23a5443771f1f5c32`) and model policy (`9fe88b573f4a888a8a09b81eea86dcd16136d4dfc72acc03212e1712a6cd3e8d`). This verified the actual history restoration, not only archive creation.

For a later *incremental* bundle, first restore its exact prerequisite full checkpoint, then inspect and fast-forward the recovered branch; never overwrite a newer working copy:

```bash
git bundle verify /path/to/incremental.bundle
git fetch /path/to/incremental.bundle refs/heads/local-improvements:refs/heads/recovered
git merge-base --is-ancestor HEAD recovered
git merge --ff-only recovered
git status --short
```

A full bundle has no prerequisite; an incremental bundle intentionally does. If verification reports the base is missing, restore the corresponding full bundle before attempting the incremental update.
