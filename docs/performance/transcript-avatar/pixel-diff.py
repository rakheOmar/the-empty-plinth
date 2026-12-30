import json
from PIL import Image
from pathlib import Path
v=json.loads(Path('actual-svg-export.json').read_text())
records=[]
for L in json.loads(Path('parity-layout.json').read_text()):
    im=Image.open(L['filename']).convert('RGBA')
    d=L['dpr']
    by={(x['index'],x['version']):x for x in L['bounds']}
    for i,variant in enumerate(v):
        crops=[]
        for version in ['baseline','candidate']:
            b=by[i,version]
            crops.append(im.crop((round(b['x']*d),round(b['y']*d),round((b['x']+b['w'])*d),round((b['y']+b['h'])*d))))
        a,b=crops
        diffs=[max(abs(x-y) for x,y in zip(pa,pb)) for pa,pb in zip(a.getdata(),b.getdata())]
        record={'id':variant['id'],'size':variant['size'],'dpr':d,'pixels':len(diffs),'differentPixels':sum(x!=0 for x in diffs),'maxChannelDiff':max(diffs,default=0)}
        records.append(record)
        if record['differentPixels']:
            a.save(f"mismatch-{variant['id']}-{variant['size']}-dpr{d}-baseline.png")
            b.save(f"mismatch-{variant['id']}-{variant['size']}-dpr{d}-candidate.png")
Path('actual-pixel-diff.json').write_text(json.dumps(records,indent=2))
failed=[r for r in records if r['differentPixels']]
print(json.dumps({'comparisons':len(records),'pixels':sum(r['pixels'] for r in records),'mismatched':len(failed),'differentPixels':sum(r['differentPixels'] for r in records),'maxChannelDiff':max(r['maxChannelDiff'] for r in records),'examples':failed[:10]}))
raise SystemExit(1 if failed else 0)
