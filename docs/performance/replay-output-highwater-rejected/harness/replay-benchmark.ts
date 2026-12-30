import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { caseFile, createBloodEngine as baseline } from './baseline/src/lib/blood-engine.ts';
import { createBloodEngine as candidate } from './candidate/src/lib/blood-engine.ts';
import { createBloodEngine as baselineProfile, resetReplayProfile as resetBaseline, getReplayProfile as getBaselineProfile } from './baseline/src/lib/blood-engine-profile.ts';
import { createBloodEngine as candidateProfile, resetReplayProfile as resetCandidate, getReplayProfile as getCandidateProfile } from './candidate/src/lib/blood-engine-profile.ts';
import { CASE_SAVE_KEY, caseRulesFingerprint, normalizeJournalCommand, openCaseJournal, type CaseStorage, type JournalCommand, type SaveLocation } from './baseline/src/lib/case-journal.ts';

const root=import.meta.dir;
const bytes=await Bun.file(root+'/baseline/engine/build/engine.wasm').arrayBuffer();
const candidateBytes=await Bun.file(root+'/candidate/engine/build/engine.wasm').arrayBuffer();
const hash=(s:string|ArrayBuffer)=>createHash('sha256').update(typeof s==='string'?s:new Uint8Array(s)).digest('hex');
assert.equal(hash(bytes),hash(candidateBytes),'Exact same WASM');
const rawFetch=globalThis.fetch;
const size=(x:unknown)=>Buffer.byteLength(JSON.stringify(x));
const resultPath=root+'/results/replay-raw.json';
const report:any={note:'Deterministic regenerated current-fingerprint fixtures; actual production Blood WASM, no model. Node/Bun engine restore wall, projection timed separately; no browser/DOM claim. Instrumented profile rows measured separately from uninstrumented A/B.',commit:(await Bun.file(root+'/prepared/commit.txt').text()).trim(),wasmHash:hash(bytes),fixtures:[],rows:[],profiles:[],invalid:[]};
async function save(){await Bun.write(resultPath,JSON.stringify(report,null,2)+'\n');}
let fetches=0;
globalThis.fetch=async (input,init)=>{assert.match(String(input),/engine\.wasm/);assert.notEqual(init?.method,'POST');fetches++;return new Response(bytes);};
function memory(raw?:string){
 const values=new Map<string,string>();let writes=0;
 if(raw!==undefined)values.set(CASE_SAVE_KEY,raw);
 const storage:CaseStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{writes++;values.set(key,value)},removeItem:key=>{writes++;values.delete(key)}};
 return {storage,values,writes:()=>writes};
}
const location:SaveLocation={route:'compare',witness:'arthur',selectedCard:'accession',selectedCast:'arthur',introStep:null};
const rules=await caseRulesFingerprint(bytes,caseFile);
function createRaw(commands:unknown[],loc=location):string {
 const m=memory(),journal=openCaseJournal({storage:m.storage,rules,caseFile});
 for(const value of commands){const cmd=normalizeJournalCommand(value,caseFile);journal.append(cmd,loc);}
 const raw=m.values.get(CASE_SAVE_KEY);assert(raw);assert.equal(JSON.parse(raw).payload.commands.length,commands.length);return raw;
}
const fixtures=new Map<number,{raw?:string,actions:number,records:number}>();fixtures.set(0,{actions:0,records:0});
for(const actions of [20,100,512]){
 const source=await Bun.file(root+`/prepared/source-fixtures/deterministic-stress-${actions}-actions-save.json`).json();
 // Import ONLY normalized commands as synthetic fixture; never reuse old checksum/rules or raw state.
 const raw=createRaw(source.payload.commands,source.payload.location);
 await Bun.write(root+`/results/current-${actions}-actions-save.json`,raw);
 fixtures.set(actions,{raw,actions,records:actions-1});
}
const engines={baseline,candidate},profiles={baseline:baselineProfile,candidate:candidateProfile},resets={baseline:resetBaseline,candidate:resetCandidate},getProfiles={baseline:getBaselineProfile,candidate:getCandidateProfile};
type Arm=keyof typeof engines;
const canonical=new Map<number,{state:any,notebook:any,info:any}>();
const selectedSizes=process.argv.includes('--short')?[20,512]:[0,20,100,512];
function hostCPU(){const line=readFileSync('/proc/stat','utf8').split('\n')[0];return line.trim().split(/\s+/).slice(1,9).map(Number);}
function stealShare(a:number[],b:number[]){const delta=b.map((v,i)=>v-a[i]),total=delta.reduce((x,y)=>x+y,0);return total?delta[7]/total:null;}
async function replay(arm:Arm,f:{raw?:string,actions:number,records:number},round:number,profile=false){
 const m=memory(f.raw),creator=profile?profiles[arm]:engines[arm];
 if(profile)resets[arm]();
 const cpuBefore=hostCPU();
 const started=performance.now();
 const e=await creator({persistence:{storage:m.storage,readLocation:()=>location,onStatus:()=>{}}});
 const restoreWallMs=performance.now()-started,hostStealShare=stealShare(cpuBefore,hostCPU());
 const info=e.getResumeInfo(),state=e.getState();
 const projectionStart=performance.now(),notebook=e.getNotebook('arthur',info.filedReport),projectionMs=performance.now()-projectionStart;
 assert.equal(info.restored,Boolean(f.raw));assert.equal(info.hadProgress,Boolean(f.raw));
 assert.equal(notebook.transcript.arthur.length,f.records);
 assert.equal(m.writes(),0,'Restore never changes the journal');assert.equal(m.values.get(CASE_SAVE_KEY),f.raw);
 if(!canonical.has(f.actions))canonical.set(f.actions,{state:structuredClone(state),notebook:structuredClone(notebook),info:structuredClone(info)});
 else assert.deepEqual({state,notebook,info},canonical.get(f.actions),'Exact state, notebook and resume metadata parity');
 const row={arm,round,actions:f.actions,records:f.records,journalBytes:f.raw?Buffer.byteLength(f.raw):0,stateBytes:size(state),stateHash:hash(JSON.stringify(state)),notebookHash:hash(JSON.stringify(notebook)),restoreWallMs,projectionMs,hostStealShare,exactParity:true};
 if(profile){report.profiles.push({...row,metrics:getProfiles[arm]()});}
 else{report.rows.push(row);console.log(JSON.stringify(row));}
 await save();return row;
}
try {
 report.fixtures=[...fixtures.values()].map(f=>({actions:f.actions,records:f.records,bytes:f.raw?Buffer.byteLength(f.raw):0,sha256:f.raw?hash(f.raw):null}));
 report.rulesFingerprint=rules;
 await save();
 if(!selectedSizes.includes(0)) {
  const fresh=await baseline({persistence:{storage:memory().storage,readLocation:()=>location,onStatus:()=>{}}});
  const info=fresh.getResumeInfo();canonical.set(0,{state:fresh.getState(),notebook:fresh.getNotebook('arthur',null),info});
 }
 for(const actions of selectedSizes){
  const f=fixtures.get(actions)!;
  for(let round=1;round<=3;round++){
   const order:Arm[]=round%2?['baseline','candidate']:['candidate','baseline'];
   for(const arm of order)await replay(arm,f,round);
  }
 }
 // Separate diagnostics so main wall comparison is uninstrumented.
 for(const arm of ['baseline','candidate'] as Arm[])await replay(arm,fixtures.get(512)!,1,true);
 // A checksum-valid current-version but impossible witness command is still rejected on restore.
 const commands=JSON.parse(fixtures.get(20)!.raw!).payload.commands as JournalCommand[];
 const bad=structuredClone(commands);
 const last=bad.at(-1)!;
 assert.equal(last.op,'commit');
 Object.assign(last,{answer:'June held the panel.'});
 const invalidRaw=createRaw(bad);
 for(const arm of ['baseline','candidate'] as Arm[]){
  const m=memory(invalidRaw);
  const e=await engines[arm]({persistence:{storage:m.storage,readLocation:()=>location,onStatus:()=>{}}});
  assert.equal(e.getResumeInfo().restored,false);assert.equal(e.getResumeInfo().status.kind,'blocked');
  assert.deepEqual(e.getState(),canonical.get(0)?.state);assert.equal(m.writes(),0);assert.equal(m.values.get(CASE_SAVE_KEY),invalidRaw);
  report.invalid.push({arm,blocked:true,freshState:true,originalSavedRawPreserved:true});
 }
 report.result='all-parity-passed';
}catch(error){report.result='failed';report.error=String(error);console.error(error);process.exitCode=1;}
finally{globalThis.fetch=rawFetch;report.wasmResourceFetches=fetches;await save();console.log(JSON.stringify({result:report.result,wallRows:report.rows.length,profiles:report.profiles.length,invalid:report.invalid,error:report.error}));}
