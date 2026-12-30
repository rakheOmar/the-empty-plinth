#!/usr/bin/env python3
import json,statistics,sys
from pathlib import Path
x=json.loads(Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).parent/'results/replay-raw.json').read_text())
print(x['result'],len(x['rows']),'unprofiled wall samples')
for actions in (0,20,100,512):
 g={a:[r['restoreWallMs'] for r in x['rows'] if r['actions']==actions and r['arm']==a] for a in ('baseline','candidate')}
 if all(g.values()):
  b,c=map(statistics.median,g.values());print(actions,'baseline',list(map(lambda v:round(v,2),g['baseline'])),'candidate',list(map(lambda v:round(v,2),g['candidate'])),'medians',round(b,2),round(c,2),'ratio',round(b/c,3))
  for i,(a,z) in enumerate(zip(g['baseline'],g['candidate']),1):print(' pair',i,round(a/z,3))
for p in x['profiles']:
 print('\nPROFILE',p['arm'],'wall',round(p['restoreWallMs'],2),'projection',round(p['projectionMs'],3))
 m=p['metrics']; keys=['boot.fetchBody','boot.wasmInstantiate','boot.fingerprint','boot.journalReadDecodeNormalize','boot.startDispatch','replay.context','replay.jsWitnessPolicy','replay.verify','replay.mutation','replay.yield','replay.total']
 for k in keys:
  if k in m:print(k,m[k]['n'],round(m[k]['ms'],3),m[k]['bytes'])
 for tag in ('stringify','utf8Encode','dispatch','retryDispatch','requiredGrowth','utf8Decode','jsonParse'):
  vals=[v for k,v in m.items() if k.startswith('wasm.') and k.endswith('.'+tag)]
  print('wasm all',tag,sum(v['n'] for v in vals),round(sum(v['ms'] for v in vals),3),sum(v['bytes'] for v in vals))
print('Invalid current-fingerprint save controls',x.get('invalid'))
