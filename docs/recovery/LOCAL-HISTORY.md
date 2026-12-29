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
