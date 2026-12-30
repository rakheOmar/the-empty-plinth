# Minico 2-generation/4-batch versus 4-generation/4-batch thread A/B

**Decision: keep existing `-t 4 -tb 4` default.** The previously observed split-thread hypothesis did not produce a consistent wall improvement under a second counterbalanced pair. All eight actual completions were legal and byte-for-byte identical by fixture, but the positive first neutral measurement was confounded by much lower aggregate host CPU steal. No production configuration or source was changed; no additional pairs needed to reject the proposed default change.

## Rig and exact workload

Frozen exact Git commit `4c532eff6156c6cce57c54dfcff065e3258988cb` with all 11 relevant frozen source hashes verified. Engine WASM `bfc13074048d68d4ef61463b92e6b5fcaa67924a50f0683094ae718ced8357a9`, case `61022366b263056bfabc7c53750fc2222518d945786b0ad23a5443771f1f5c32`, policy `9fe88b573f4a888a8a09b81eea86dcd16136d4dfc72acc03212e1712a6cd3e8d`; full snapshot in `prepared/snapshot.sha256`. Existing previously verified official Minico M2.1 1.7B Q4_K_M (SHA `0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db`), CPU llama.cpp b13368, 8,192 context, one slot, 512 MiB cache RAM, four batch threads both arms. One private local model server at a time, no competing browser/engine compilation. Available RAM before start 8,595,748 KiB; 4 GiB guard. All four owned servers stopped, benchmark lock released.

Two matched pairs, fresh server per arm: pair1 baseline→split, neutral→reconstruction; pair2 split→baseline, reconstruction→neutral. Identical actual Blood contexts from fresh security search, no synthetic prior witness turn. The neutral prompt asks badge out/in direction, schema only allows neutral statement; the formal reconstruction shows signed duty sheet, full nine-slot schema. Actual production prompt/schema/sampling/budget, experiment-only fixed seed42 and cache_prompt:false for both arms. Both prompts evaluated cold (actual `cache_n=0` for all 8). No retry. Timed HTTP request through response parsed JSON; actual application parser/commit validated afterward against an identical fresh real Blood engine. Start time reported separately. Full native timings and raw outputs preserved. Run elapsed 96.864s including four server starts (~6.56,2.70,3.61,3.11 sec) and validation.

## Results: matched pair wall times and native breakdown

|Pair / fixture|4/4 wall ms|2/4 wall ms|Baseline→split wall speed ratio|4/4 prefill→2/4 ms|4/4 decode→2/4 ms|4/4→2/4 host steal|
|---|---:|---:|---:|---:|---:|---:|
|1 neutral|10,136|6,052|1.675×|6,143→3,624|3,978→2,366|19.2%→1.7%|
|1 reconstruction|11,401|11,146|1.023×|4,509→3,780|6,888→7,360|9.9%→2.6%|
|2 neutral|6,635|6,646|0.998×|4,100→3,646|2,529→2,996|8.8%→4.5%|
|2 reconstruction|12,708|14,052|0.904×|4,574→5,872|8,129→8,173|11.9%→10.4%|

Neutral 325 prompt / 35 generated tokens, reconstruction 322 / 113, identical counts on all samples. Actual raw completion content and accepted records were exactly identical within each fixture: neutral correctly stated badge out 18:42:00 and in 18:46:00; reconstruction produced the same legal complete nine-cell unverified witness account. No semantic quality difference observed in these two narrow fixtures; no claim of identical behavior across all game contexts. Peak server HWM baseline 2,041,060 KiB (1,993.2 MiB), split 2,040,964 KiB (1,993.1 MiB): effectively unchanged. 17 vs 15 observed server threads incl. runtime overhead.

Pair1 aggregate two turns 21.538→17.198s (1.252×), but the largest component has a **17.5 percentage-point CPU-steal imbalance**. Pair2 aggregate 19.343→20.698s (0.935×): split actually slower. Under the most comparable-load reconstruction pair (11.9% vs 10.4% steal), candidate's total wall is 10.6% longer. Pair1 reconstruction native decode also slows despite more favorable steal. This two-pair screening fails the pre-registered consistent improvement requirement, and the median ratio alone would be misleading. Host-wide `/proc/stat` steal is an aggregate proxy, not an isolated process-specific measure. The observed result is not a universal CPU scaling conclusion and does not support changing defaults or advertising a speedup. Keep 4/4 in the deployed setup.

Raw JSON SHA `56d9d3e614f826b6f92416e5c3d546492de67c40d9a9ca0e8d7a89c14cbaebd0`; prepared fixture SHA `bcdc4bc3d2df1b01c676d3a5d49c498c714fa3b24674b62c15ffd0ebfe17a61b`. Actual outputs, context and exact requests in raw/fixture plan, native server logs, summary script and exact frozen source in private archive. No model weights embedded; use previously verified toolchain. Reproduce only with exclusive CPU/model slot; original launcher defaults unchanged.
