# Separate editable 3D source recovery

The overnight lightweight game ZIP deliberately includes the exact current runtime GLBs, but not large editable art files. The original art archives are retained privately in ChatGPT Library and were actually recovered and inventoried on 30 December 2026. All six whole-file SHA-256 values match the materialized original files. The 14 current runtime cast/prop GLBs and both room GLBs were separately compared byte-for-byte to the original optimized delivery archives; **all 16 SHA-256 matches**. No geometry/export modification was made during the overnight game work.

| Original private Library archive title | Verified contents |
| --- | --- |
| Optimized Room | `The Empty Plinth - Cast Desk.blend`, optimization script, desktop/mobile GLBs that exactly match current runtime |
| Optimized Runtime Cast | All 14 exact current runtime cast/prop GLBs, QA and reference/license |
| Baku Cast Revision Candidates | 10 editable .blend entries, 10 corresponding candidate GLBs, references/review assets; do not substitute candidate exports for optimized final runtime |
| Baku Cast Sources Handoff | 11 editable .blend entries, desk and rig/character reference files including source assets/license |
| 3D Production | Original scene .blend, four desk GLB copies/exports, 11 Python scene/build/render/optimization scripts and production reference |
| Support GLB Optimization and Cast Audit | 12 support GLBs including preferred compact and lossless rollback exports plus original audit |

Exact archive SHA, sizes, member names and every matched runtime SHA are in [inventory.json](inventory.json). These sources are already safely retained separately; the game Git bundle need not duplicate ~180 MB on every backup. The editable candidate/source files are not the same as final compressed/optimized exports; use source later with Baku/Blender on a suitable host. No new Baku daemon invocation, re-export, physical GPU verification, or external publication was performed in this recovery.

Private Library file links are in the separately delivered source index, not embedded in repository history. Locate originals by exact archive title and verify hashes.
