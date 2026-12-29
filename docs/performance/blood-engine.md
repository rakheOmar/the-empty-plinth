# Verified Blood performance patch recovery

Original tested local worktree commit 09f6846414bcfbbe167d6a5fefaa7c8fdc64b55f on baseline 3c8fa40e5457e99dd385d18307aedf9850f0c5c7 was erased by VM reset. This archive reconstructs the exact source edits and regression test from retained command history. It does not contain the erased Git object or erased compiled WASM. Apply to a fresh copy of the original pre-patch source, not to an already-patched source:

```bash
bash reapply-engine.sh /absolute/path/to/recovered/baseline
cp blood-notebook.test.ts /absolute/path/to/recovered/baseline/src/test/
cd /absolute/path/to/recovered/baseline/engine
blood build second_statement.main -o build/engine
blood build second_statement --emit cdylib --target wasm32 -o build/engine.wasm
chmod 644 build/engine.wasm
cd ..
bun run typecheck
bun run test
bun run build
```

Blood 0.0.26, LLVM 19. Linux native compiled artifact previously rebuilt byte-identically to baseline (SHA256 94756a35d85542076e890192a777f5105dcabad3e36136230a04794972f3f898); Windows .exe must not be overwritten (SHA256 fc7433ba1365bc05c2d6993e8d1311fb661b42cb5c4a16beec58f138597495dc); patched WASM expected SHA256 10e678165a359a5b9e121ed20a4f9476adf4cefbd7ea0bddc57ee60c4a5a0b81, 312493 bytes. Rebuilt artifact hash may differ if different compiler versions are used; re-run tests. Before reset the exact production patch passed typecheck, production Vite build and 27/27 Vitest tests (22 existing + 5 new).

The original benchmark measured complete getNotebook() execution, real Blood WASM, three repeated trials of 125 samples after 30 warmup pairs, alternating measured order and pinning VM CPU 5. The table shows medians of the three per-trial p50 and p95 values; not whole-app or actual-device speedups.

| History | Bytes of state | P50 before ms | P50 after ms | Speedup | P95 before ms | P95 after ms |
|---|---:|---:|---:|---:|---:|---:|
| Initial | 153 | 0.4788 | 0.0790 | 6.06x | 3.0806 | 0.8533 |
| 10 normal asks | 3801 | 0.7180 | 0.1251 | 5.74x | 2.7564 | 0.8480 |
| 100 short asks | 32691 | 1.4744 | 0.1471 | 10.02x | 5.4164 | 0.5973 |
| 100 long asks | 107401 | 4.4656 | 0.2228 | 20.04x | 10.3565 | 0.5047 |
| 400 long asks | 427801 | 14.9633 | 0.2718 | 55.05x | 37.7865 | 1.8316 |

The baseline successfully committed 60 legal dense long asks with 499-byte questions and 479-byte answers; the 61st failed because the 65536-byte output buffer was too small. The patch committed 981 consecutive such asks including building context each time (1,048,309-byte state). The 982nd was correctly rejected by the new 1 MiB output ceiling with no lost prior state and notebook still readable. Since baseline cannot commit the 100/400 long ask states, those benchmarks compared both real getNotebook implementations against exactly the same legally generated patched engine state. Exact notebook parity was checked on all 3 witnesses and with a prior-report override. All public mutating commands and context/inspect/file still pass the full case and state to Blood. Only read-only notebook leads/cards/preview requests are projected; no rules were duplicated in TypeScript.

The files were reconstructed after a VM reset; historical tests and measurements apply to the original verified code, and should be rerun on a recovered checkout.
