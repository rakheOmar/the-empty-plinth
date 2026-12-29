#!/usr/bin/env python3
import json, statistics, sys
from pathlib import Path
raw=json.loads(Path(sys.argv[1]).read_text())
rows=raw["rows"]
def median(xs):
 return round(statistics.median(xs),2) if xs else None
labels=["cold-A","repeat-A","related-B","cold-B"]
for n in raw["plan"]["configs"]:
 print(f"\n### {n} generation/prefill threads")
 for label in labels:
  matched=[r for r in rows if r["config"]==n and r["label"]==label]
  valid=[r for r in matched if r.get("status")=="legal" and r.get("timings")]
  def field(k):
   return [r["timings"][k] for r in valid if isinstance(r["timings"].get(k),(float,int))]
  stats={
   "legal":f"{len(valid)}/{len(matched)}","wall_ms":median([r["wallMs"] for r in valid]),
   "prefill_ms":median(field("prompt_ms")),"prefill_tokens":median(field("prompt_n")),
   "cache_tokens":median(field("cache_n")),"decode_ms":median(field("predicted_ms")),
   "decode_tokens":median(field("predicted_n")),"decode_tokens_per_s":median(field("predicted_per_second")),
   "prefill_tokens_per_s":median(field("prompt_per_second")),
   "raw_wall_ms":[round(r["wallMs"],1) for r in valid],
   "RSS_peak_KiB":max((r.get("memory",{}).get("VmHWM",0) for r in valid if r.get("memory")),default=None),
  }
  print(label,json.dumps(stats))
 for cold,warm in [("cold-A","repeat-A"),("cold-B","related-B")]:
  pairs=[]
  for trial in range(raw["plan"]["rounds"]):
   a=next((r for r in rows if r["config"]==n and r["round"]==trial and r["label"]==cold and r["status"]=="legal"),None)
   b=next((r for r in rows if r["config"]==n and r["round"]==trial and r["label"]==warm and r["status"]=="legal"),None)
   if a and b and a.get("timings") and b.get("timings"):
    t1,t2=a["timings"],b["timings"]
    pairs.append({"round":trial,"cold_cache_n":t1.get("cache_n"),"warm_cache_n":t2.get("cache_n"),
                  "prefill_delta_ms":round(t2["prompt_ms"]-t1["prompt_ms"],2),
                  "wall_delta_ms":round(b["wallMs"]-a["wallMs"],2),
                  "same_raw_output":a.get("content")==b.get("content")})
  print("cache-pairs",cold,warm,json.dumps(pairs))
print("\nSession load/peak/failures:",json.dumps(raw["sessions"]))
