#!/usr/bin/env python3
"""Summarize legal matched A/B pairs; never infer unmeasured speedups."""
import json, statistics, sys
from pathlib import Path
p=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).parent/'results/raw.json')
d=json.loads(p.read_text()); rows=d['rows']
print(f"Completed {len(rows)}/8 requests; legal {sum(r['status']=='legal' for r in rows)}; elapsed {d.get('elapsedMs',0)/1000:.1f}s")
print('pair arm fixture status wall_ms prompt_ms/prompt_n decode_ms/predicted_n cache_n steal_pct RSS_MiB HWM_MiB')
for r in rows:
 t=r.get('timings') or {};m=r.get('memory') or {};st=r.get('hostStealShare')
 print(r['pair'],r['arm'],r['fixture'],r['status'],round(r['wallMs']),f"{t.get('prompt_ms','-')}/{t.get('prompt_n','-')}",f"{t.get('predicted_ms','-')}/{t.get('predicted_n','-')}",t.get('cache_n','-'),round(100*st,1) if st is not None else '-',round(m['VmRSS']/1024,1) if m.get('VmRSS') else '-',round(m['VmHWM']/1024,1) if m.get('VmHWM') else '-')
 if r.get('accepted'):
  print('  actual:',json.dumps(r['accepted']['record'],ensure_ascii=False))
 if r.get('error'):print('  ERROR:',r['error'])
ratios={}
print('\nMatched legal cold pairs (baseline ms / split ms; ratio>1 favors split):')
for name in ('neutral','reconstruct'):
 ratios[name]=[]
 for pair in (1,2):
  part={r['arm']:r for r in rows if r['pair']==pair and r['fixture']==name and r['status']=='legal' and (r.get('timings') or {}).get('cache_n')==0}
  if set(part)!= {'baseline','split'}:
   print(name,pair,'INCOMPLETE');continue
  b,s=part['baseline'],part['split'];bt,st=b['timings'],s['timings'];ratio=b['wallMs']/s['wallMs'];ratios[name].append(ratio)
  delta=(s['hostStealShare']-b['hostStealShare'])*100 if s.get('hostStealShare') is not None and b.get('hostStealShare') is not None else None
  pms=lambda t: round(t['prompt_ms']/t['prompt_n'],3) if t.get('prompt_n') else None
  dms=lambda t: round(t['predicted_ms']/t['predicted_n'],3) if t.get('predicted_n') else None
  print(name,pair,f"{b['wallMs']:.1f}/{s['wallMs']:.1f} {ratio:.3f}x",f"prefill per token {pms(bt)}→{pms(st)}ms",f"decode per token {dms(bt)}→{dms(st)}ms",f"output tokens {bt.get('predicted_n')}→{st.get('predicted_n')}",f"steal delta pp {delta:.1f}" if delta is not None else 'steal not measured')
 if ratios[name]:print(name,'median paired wall ratio',round(statistics.median(ratios[name]),3),'n=',len(ratios[name]))
print('\nHost-wide steal is a proxy; output lengths/semantics and CPU load may differ. Two matched pairs are bounded screening only. Quality assessment and default decision require reviewing actual replies, host imbalance, failure/missing pairs, and consistent wall improvement; leave 4 threads default unless repeated quality and wall evidence supports change.')
