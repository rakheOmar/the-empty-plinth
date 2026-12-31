# Exact actual two-pass Minico microbatch ABBA: cache restored, default retained

Previously incomplete physical microbatch test was repeated with one current real canonical two-pass Arthur fixture (not synthetic). Ten runtime source/WASM/case files byte-identical to prior frozen harness plus current type-only file; all 11 SHA checked. Official pinned Minico M2.1 Q4_K_M, actual llama.cpp b13368 CPU, 4 generation/batch threads, 8K context, one slot, 512MiB cache RAM, exact production prompt/schema/sampling and experimental seed42. Fresh native server and Blood per sequence, physical microbatch only 512→224→224→512, no other model or browser overlap, eight genuine requests, two each. All first answers were actually generated then parsed/committed canonical hold-line; second request uses actual search+rewind, both bodies exactly same SHA across all four arms and archived genuine prior fixture. A 318 tokens cold, B 578 tokens with real identical LCP145. All eight actual accepted hold-line, same canonical recorded Q and reply, no hidden clue or extra placement. No claim of better dialogue.

| Arm | A wall s | B wall s | B prefill s | B cached tokens | B decode s | Host steal A/B |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 512 (1) | 12.266 | 16.126 | 12.105 | 0 | 4.010 | 20.2% / 23.5% |
| 224 (2) | 14.756 | 12.518 | 7.393 | 90 | 5.117 | 23.8% / 14.4% |
| 224 (3) | 9.559 | 22.382 | 8.997 | 90 | 13.358 | 16.9% / 22.4% |
| 512 (4) | 10.926 | 17.064 | 9.730 | 0 | 7.330 | 21.5% / 18.3% |

Both real candidates restored a native checkpoint at token90 (145 common tokens) and evaluated 488 rather than 578 B prompt tokens; both baseline cache0. B prefill median10.918→8.195s (24.94% lower), but actual B wall median16.595→17.450s (5.15% slower); full two-turn median28.191→29.607s (5.02% slower). Cold A median11.596→12.158s (4.84% slower). Aggregate host steal varied, first paired B differs >5 percentage points, decode time variable, so no matched end-to-end speedup. Candidate HWM ~1977MiB vs2017MiB baseline, one run pair each. Cache mechanism now confirmed in complete legally accepted real B, unlike prior interrupted experiment; default physical batch512 and all production settings unchanged, no merge. No whole-app claim.

Independent observational novice02–07 native logs (17 completed genuine responses, different questions/load, not A/B): median18.853s (range10.685–30.366s), median prefill10.928s, decode6.823s, aggregate prefill60.57% of total native time, median454 evaluated prompt and35 decoded tokens. Prompt processing is real bottleneck, but eliminating it alone cannot produce 10× native speed; GPU path remains unverified. No additional speculative tuning unless actual measured opportunity.
