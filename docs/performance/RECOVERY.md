# Recovery checkpoint

Base: exact private GitHub snapshot b8327c32f3e2a9042829a2eac13dc026980e3f76, plus prior UI correction and the four independently measured performance changes. Runtime audio assets converted to MP3; supplied WAV masters retained in source-assets/audio.

Restored and rebuilt Blood 0.0.26 and LLVM 19.1.7. Rebuilt WASM SHA256: 10e678165a359a5b9e121ed20a4f9476adf4cefbd7ea0bddc57ee60c4a5a0b81 (exact match to independently benchmarked build).

Post-recovery integrated verification: TypeScript passed, Vitest 40/40 tests passed, production Vite build passed. Individual benchmark reports document the pre-reset independent worktree measurements and their limits. No combined whole-app speedup inferred. No remote writes. Transcript/avatar experiment was not merged because after measurements were interrupted.

Bun install, then bun run typecheck, bun run test, bun run build. Generated Linux engine executable, dependencies and dist are excluded from the archive; compiled WASM included. The Windows executable is the unchanged original.
