import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const project=process.argv[2],beforeDir=process.argv[3];
const here=path.dirname(fileURLToPath(import.meta.url));
const caseFile=fs.readFileSync(path.join(project,'src/data/empty-plinth.json'),'utf8');
const constants=fs.readFileSync(path.join(project,'src/lib/constants.ts'),'utf8');
fs.writeFileSync(path.join(here,'constants.mjs'),stripTypeScriptTypes(constants,{mode:'strip'}));
const versions={
 before:{source:path.join(beforeDir,'src/lib/blood-engine.ts'),wasm:path.join(beforeDir,'engine/base.wasm')},
 after:{source:path.join(project,'src/lib/blood-engine.ts'),wasm:path.join(project,'engine/build/engine.wasm')}
};
for(const [key,version] of Object.entries(versions)){
 version.bytes=fs.readFileSync(version.wasm);
 const source=fs.readFileSync(version.source,'utf8')
  .replace("import rawCaseFile from '@/data/empty-plinth.json';",`const rawCaseFile=${caseFile};`)
  .replace("import wasmUrl from '../../engine/build/engine.wasm?url';",`const wasmUrl='${key}';`)
  .replace("from '@/lib/constants'","from './constants.mjs'");
 fs.writeFileSync(path.join(here,`engine-${key}.mjs`),stripTypeScriptTypes(source,{mode:'strip'}));
 version.module=await import(`./engine-${key}.mjs`);
}
globalThis.fetch=async key=>new Response(versions[key].bytes);
for(const v of Object.values(versions))v.engine=await v.module.createBloodEngine();
const board={'1842-arthur':'alley','1842-carton':'van','1842-operator':'inactive','1844-arthur':'panel','1844-carton':'threshold','1844-operator':'Arthur','1846-arthur':'inside','1846-carton':'inside','1846-operator':'inactive'};
const setup=e=>{
 for(const id of ['maintenance','annex','crate-11','security','panel','alley'])e.search(id);
 e.reconstruct({id:'arthur',placements:board,cards:['door'],stance:'press'});
};
const cmd=(i,long=false)=>({op:'commit',mode:'ask',id:'arthur',choice:'statement',cards:[],stance:'press',
 question:long?'Where was the carton? '.repeat(24).slice(0,495)+String(i).padStart(4,'0'):'Where exactly was the carton? Please explain what actually happened after the shift, when the carton was last near the alley and the door, and where you were. '+i,
 answer:long?'The carton was on the tailgate. I can only speak to what I saw near the entrance during the shift; I did not see anybody actually take it. '.repeat(4).slice(0,475)+String(i).padStart(4,'0'):'The carton was on the tailgate. I cannot say what happened after that.'});
const summary=a=>{
 const s=[...a].sort((x,y)=>x-y);
 return {n:s.length,p50:+s[Math.floor(s.length*.5)].toFixed(4),p95:+s[Math.floor(s.length*.95)].toFixed(4)};
};
function benchmark(label,b,p){
 assert.deepEqual(b.getState(),p.getState());
 for(const w of ['arthur','june','sato']){
  assert.deepEqual(b.getNotebook(w,null),p.getNotebook(w,null));
  const report={filed:true,headline:['Historical filed report']};
  assert.deepEqual(b.getNotebook(w,report),p.getNotebook(w,report));
 }
 for(let rep=1;rep<=3;rep++){
  for(let i=0;i<30;i++){b.getNotebook('arthur',null);p.getNotebook('arthur',null)}
  const before=[],after=[];
  for(let i=0;i<125;i++){
   for(const key of i%2?['after','before']:['before','after']){
    const engine=key==='before'?b:p;
    const start=performance.now();
    engine.getNotebook('arthur',null);
    (key==='before'?before:after).push(performance.now()-start);
   }
  }
  const x=summary(before),y=summary(after);
  console.log(JSON.stringify({label,rep,stateBytes:Buffer.byteLength(JSON.stringify(p.getState())),before:x,after:y,p50ratio:x.p50/y.p50,p95ratio:x.p95/y.p95,exactNotebookParity:true}));
 }
}
const b=versions.before.engine,p=versions.after.engine;
benchmark('initial',b,p);
setup(b);setup(p);
for(let i=0;i<100;i++){
 assert.deepEqual(b.commit(cmd(i)),p.commit(cmd(i)));
 if(i===9)benchmark('10 normal asks',b,p);
}
benchmark('100 short asks',b,p);
const bl=await versions.before.module.createBloodEngine(),pl=await versions.after.module.createBloodEngine();
setup(bl);setup(pl);
for(let i=0;i<400;i++){
 pl.commit(cmd(i,true));
 if(i===99 || i===399){
  const full=bl.getState();
  for(const key of Object.keys(full))delete full[key];
  Object.assign(full,structuredClone(pl.getState()));
  benchmark(`${i+1} real long asks (identical snapshot)`,bl,pl);
 }
}
