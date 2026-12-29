# Minico M2.1 CPU thread and checkpoint/cache pilot

**Verified actual model**: official Minico M2.1-1.7B-Q4_K_M.gguf, 1,099,628,736 bytes; SHA256 0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db (official HF revision 6be0a2d192e956ad2137a7c339e837c1c6c14c57). Official llama.cpp b13368 CPU runtime. Exact setup is in separately saved verified Minico setup archive.

## Rig
- Frozen private game snapshot from main commit 8b9f5f1, before subsequent client collateral/temporal changes. WASM SHA121367beb079e4382201f2d8901d17d088535b283effd3644f41509d2b141149; case JSON SHA3a36c6215fec1251c2989588f279f3f18aaa994209553534d33ca7d19e061b23; testimony policy SHA704d7e5a7b97c0a7c19491d8ac38d21473a1bec1e6926bf8dc5c112ce0cae0d2; bridge SHA14d349a1fec3da89124a43380201d4e588aa0c1fcc2a5c0517b7447b8b917857. Full dependency hashes in snapshot.sha256.
- Debian 13 VM, 9 reported AMD EPYC 9V74 vCPU, 9.7 GiB memory, CPU-only, 8,192 context, one slot, 512MiB cache RAM, generation and batch threads equal. Single localhost server, no overlap. 60s application-equivalent per request deadline. Each config fresh server.
- A and B from actual Blood engine and current testimony policy before freeze: A 1,592 UTF-8 bytes, 383 evaluated prompt tokens when cold; B 1,790 bytes, 426 prompt tokens when cold. A asks if the witness stayed at the desk, B asks about buzzer after a deliberately synthetic legal prior statement solely as an independent benchmark fixture. Both share real case evidence. Native completions use current sampling and JSON schema plus fixed seed42 for reproducibility. Model outputs are parsed by actual policy and committed through actual Blood WASM; each fresh isolated fixture verifies exactly one new recorded turn and captures the actual authored/neutral recorded answer. These were not user gameplay records.
- Pilot order 4,2,8,6. 4 and 2 complete, 8 deliberately interrupted after near-deadline cold and warm A, 6 interrupted after cold, warm and related B. Raw partials preserved separately. 13 completed calls, all legal. Exact repeat A is a theoretical upper bound for reuse in one slot, not typical next-dialogue behavior.

## Thread screening (milliseconds; all completed outputs legal)

| threads | cold A wall | warm identical A wall | related B wall | forced cold B wall | peak RSS MiB | aggregate host CPU steal observed |
|---:|---:|---:|---:|---:|---:|---|
|4|11,008|3,670|13,060|9,834|2,007|14.0–20.0%|
|2|11,740|2,362|13,512|15,081|2,005|2.5–7.4%|
|8|58,379|31,357|not run|not run|1,990|60.7–62.8%|
|6|34,677|17,938|20,216|not run|2,011|39.3–46.5%|

8-thread cold A nearly hit the application's 60s limit; omitted two remaining requests to protect test time. 6-thread forced cold B omitted. Neither configuration established a full comparison. All 4 configs' identical repeat reused 379/383 prompt tokens. Every measured related B used **zero** cached prompt tokens, despite common prefix.

Selected native timings:

| threads | cold A prefill ms / tok | cold A decode ms / tok | cold A prompt tok/s | cold A generated tok/s | related B prefill ms | related B decode ms | related cached tokens |
|---:|---|---|---:|---:|---:|---:|---:|
|4|6930 / 383|4068 / 29|55.26|6.88|8197|4856|0|
|2|9349 / 383|2331 / 29|40.97|12.01|9662|3837|0|
|8|9982 / 383|48368 / 35|38.37|0.70|not run|not run|n/a|
|6|10790 / 383|23872 / 29|35.49|1.17|9903|10218|0|

Aggregate /proc/stat CPU steal is a host-wide proxy, not a per-process measurement. Host conditions were very different across configurations; this is one screening round, not a stable controlled claim, and 6/8 are incomplete. Keep 4 threads as the practical existing default for now; it has the best completed representative cold/related sample among complete configs. Two threads can decode fast but prefill was slower. Higher thread counts were poor under the observed shared host load; do not assert universal CPU scaling from these samples. Distinct generation/batch thread counts would require another proper paired benchmark.

## Controlled checkpoint-spacing A/B

Actual official b13368 help confirms max context checkpoints and minimum spacing (default 8192 tokens). Both arms used 4 generation/batch threads, 8 max checkpoints explicitly via flag, 512MiB cache RAM, otherwise identical frozen snapshot, same A then related B only, no exact repeat. One run per arm.

| min spacing | A wall | A evaluated/cached | A prefill/decode | related B wall | B evaluated/cached | B prefill/decode | peak RSS KiB |
|---:|---:|---|---|---:|---|---|---:|
|8192|10,308ms|383/0|8194/2098ms|10,894ms|426/0|6507/4382ms|2,055,528|
|64|11,673ms|383/0|8492/3173ms|13,501ms|426/0|5964/7528ms|2,055,532|

All 4/4 legal. Spacing 64 provided **zero additional prefix reuse** and no wall-time advantage (B slower in this single pair; don't conclude harmful without repetition). Keep defaults. A smaller microbatch to obtain an earlier checkpoint is a separate hypothesis, untested here; no suggestion to change production based on speculation.

**Final result:** 17/17 completed real Minico outputs valid and committed in isolated Blood fixtures. Exact-repeat caching clearly works (4 threads 11.01s→3.67s, reused 379/383; 2 threads 11.74s→2.36s), but ordinary changed-dialogue fixture did not benefit. No universal application speedup claim. Peak server RSS 2,059,156 KiB (~1.96 GiB). All owned model sessions stopped, local lock released.

## Reproducibility
The archive contains the exact harness, raw JSON with actual outputs/commit validation and timings, native logs, combined pilot results, partial notes, separate spacing arms and frozen engine/policy/case and related source. No weights or third-party runtime binary embedded. Install official verified Minico toolchain via earlier setup archive, link its models/llama-cpp directories to this extracted toolchain, and run the harness from the frozen project path. Scripts accept threads order/rounds, explicit steps and checkpoint args. Avoid running competing inference, browser or build tasks during performance tests.
