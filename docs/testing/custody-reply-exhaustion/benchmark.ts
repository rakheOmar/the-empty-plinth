import { strict as assert } from 'node:assert';
const bytes = await Bun.file('/workspace/scratch/26ebbbd6b481/the-empty-plinth/engine/build/engine.wasm').arrayBuffer();
globalThis.fetch = async () => new Response(bytes);
const real = WebAssembly.instantiate;
const observations: Record<string, {size:number, history:number, witnesses:string[]}>[] = [];
let arm = '';
WebAssembly.instantiate = (async (b: BufferSource, imports?: WebAssembly.Imports) => {
  const owner = arm;
  const result = await real(b, imports);
  const exp = result.instance.exports;
  return { ...result, instance: {exports: { ...exp, dispatch_json: (p:number,n:number,o:number,c:number) => {
    const text = new TextDecoder().decode(new Uint8Array((exp.memory as WebAssembly.Memory).buffer,p,n));
    if(text.startsWith('investigation\n')) {
      const req = JSON.parse(text.slice(14));
      if(req.command.op==='context' && req.command.mode==='reply') observations.push({[owner]:{size:n,history:req.state.statements?.sato?.length??0,witnesses:Object.keys(req.state.statements??{})}});
    }
    return (exp.dispatch_json as Function)(p,n,o,c);
  }}}};
}) as typeof WebAssembly.instantiate;
const baseline = await import('./baseline.ts');
const candidate = await import('./candidate.ts');
const engines = [];
for (const [name,m] of [['baseline',baseline],['candidate',candidate]] as const) {
  arm=name;
  const e=await m.createBloodEngine();
  e.search('press'); e.search('clerk');
  engines.push(e);
}
function measure(label:string) {
  const ms: Record<string,number[]>={baseline:[],candidate:[]};
  for(const i of [0,1,1,0,0,1]){
    const e=engines[i]; const start=performance.now();
    for(let j=0;j<25;j++)e.getNotebook('sato',null);
    ms[i?'candidate':'baseline'].push((performance.now()-start)/25);
  }
  assert.deepEqual(engines[0].getNotebook('sato',null),engines[1].getNotebook('sato',null));
  return {label,msPerNotebook:ms,replyEligibilityCalls:[...observations]};
}
const initial=measure('collected pair, no history');
for(let i=0;i<100;i++)for(const e of engines)e.commit({op:'commit',mode:'ask',id:'arthur',choice:'statement',cards:[],question:`What did you see ${i}?`,answer:'I am not sure.'});
const mature=measure('same collected pair, 100 actual unrelated Arthur records');
console.log(JSON.stringify({initial,mature,totalReplyContextCalls:observations},null,2));
