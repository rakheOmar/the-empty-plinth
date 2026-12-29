import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const project=process.argv[2],beforeDir=process.argv[3],afterWasm=process.argv[4];
const here=path.dirname(fileURLToPath(import.meta.url));
const caseData=fs.readFileSync(path.join(project,'src/data/empty-plinth.json'),'utf8');
const constants=fs.readFileSync(path.join(project,'src/lib/constants.ts'),'utf8');
fs.writeFileSync(path.join(here,'constants.mjs'),stripTypeScriptTypes(constants,{mode:'strip'}));
const versions={
 before:{source:path.join(beforeDir,'src/lib/blood-engine.ts'),wasm:path.join(beforeDir,'engine/base.wasm')},
 after:{source:path.join(project,'src/lib/blood-engine.ts'),wasm:afterWasm}
};
for(const [key,version] of Object.entries(versions)){
 version.bytes=fs.readFileSync(version.wasm);
 const source=fs.readFileSync(version.source,'utf8')
  .replace("import rawCaseFile from '@/data/empty-plinth.json';",`const rawCaseFile=${caseData};`)
  .replace("import wasmUrl from '../../engine/build/engine.wasm?url';",`const wasmUrl='${key}';`)
  .replace("from '@/lib/constants'","from './constants.mjs'");
 fs.writeFileSync(path.join(here,`engine-${key}.mjs`),stripTypeScriptTypes(source,{mode:'strip'}));
 version.module=await import(`./engine-${key}.mjs`);
 version.run=await version.module.openBloodWasm(version.bytes.buffer.slice(version.bytes.byteOffset,version.bytes.byteOffset+version.bytes.byteLength));
}
globalThis.fetch=async key=>new Response(versions[key].bytes);
const b=await versions.before.module.createBloodEngine();
const p=await versions.after.module.createBloodEngine();
const caseFile=versions.after.module.caseFile;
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
function benchmark(label,state,next,n=60) {
 const requests={
  commit:{case_file:caseFile,state,command:next},
  context:{case_file:caseFile,state,command:{op:'context',mode:'ask',id:'arthur',cards:[],stance:'press',question:next.question}}
 };
 for(const [op,req] of Object.entries(requests)){
  const reference=versions.before.run(req,'investigation\n');
  assert.deepEqual(versions.after.run(req,'investigation\n'),reference);
  assert.ok(!reference.error,reference.error);
  const resultBytes=Buffer.byteLength(JSON.stringify(reference));
  for(let rep=1;rep<=3;rep++){
   for(let i=0;i<12;i++){
    versions.before.run(req,'investigation\n');
    versions.after.run(req,'investigation\n');
   }
   const before=[],after=[];
   for(let i=0;i<n;i++){
    for(const key of i%2?['after','before']:['before','after']){
     const start=performance.now();
     versions[key].run(req,'investigation\n');
     (key==='before'?before:after).push(performance.now()-start);
    }
   }
   const x=summary(before),y=summary(after);
   console.log(JSON.stringify({label,op,rep,stateBytes:Buffer.byteLength(JSON.stringify(state)),resultBytes,before:x,after:y,p50ratio:x.p50/y.p50,p95ratio:x.p95/y.p95,exactResultParity:true}));
  }
 }
}
benchmark('initial',p.getState(),cmd(0),100);
setup(b);setup(p);
for(let i=0;i<100;i++){
 assert.deepEqual(b.commit(cmd(i)),p.commit(cmd(i)));
 if(i===9)benchmark('10 normal asks',p.getState(),cmd(i+1),100);
}
benchmark('100 short asks',p.getState(),cmd(100),60);
const long=await versions.after.module.createBloodEngine();
setup(long);
for(let i=0;i<400;i++){
 const next=long.commit(cmd(i,true));
 if(i===99||i===399){
  assert.equal(next.statements.arthur.at(-1).question,cmd(i,true).question);
  benchmark(`${i+1} real long asks`,next,cmd(i+1,true),i===399?48:60);
 }
}
