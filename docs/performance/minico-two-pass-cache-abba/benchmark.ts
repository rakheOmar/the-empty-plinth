import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, open, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { createBloodEngine, type BloodEngine } from './project/src/lib/blood-engine.ts';
import { prepareTestimony, witnessCommit } from './project/src/lib/testimony-policy.ts';
import type { EngineInterviewContext, InterviewCommand } from './project/src/types/game.ts';

const root=import.meta.dir,gameDir=path.join(root,'project');
const toolchain=path.resolve(process.env.TOOLCHAIN_ROOT??path.join(root,'../toolchain'));
const server=path.join(toolchain,'llama-cpp/b13368/llama-b13368/llama-server');
const model=path.join(toolchain,'models/Minico-M2.1-1.7B-Q4_K_M.gguf');
const out=path.join(root,'results'),prep=path.join(root,'prepared');
const port=Number(process.env.MINICO_PREFIX_PORT??8093),base=`http://127.0.0.1:${port}`;
const prepareOnly=process.argv.includes('--prepare-only');
assert(Number.isInteger(port)&&port>=1024&&port<=65535);
await mkdir(out,{recursive:true});await mkdir(prep,{recursive:true});
const wasm=await Bun.file(path.join(gameDir,'engine/build/engine.wasm')).arrayBuffer();
const sha=(value:string|ArrayBuffer)=>createHash('sha256').update(typeof value==='string'?value:new Uint8Array(value)).digest('hex');
const commit=(await Bun.file(path.join(prep,'commit.txt')).text()).trim();
const snapshot=await Bun.file(path.join(prep,'snapshot.sha256')).text();
const prior=await Bun.file(path.join(prep,'archived-actual-prior.json')).json();
const originalFetch=globalThis.fetch;
type Scenario='samePass'|'twoPass';type Arm='baseline'|'micro224';
const commands:Record<Scenario,{a:InterviewCommand,b:InterviewCommand}>={
 samePass:{a:{mode:'ask',id:'arthur',stance:'press',show:['door'],slot:'',question:'What time was badge #04 logged out and in?'},b:{mode:'ask',id:'arthur',stance:'press',show:['door'],slot:'',question:'Does the badge log identify its bearer?'}},
 twoPass:{a:{mode:'ask',id:'arthur',stance:'press',show:[],slot:'',question:'Walk me through your evening shift. Where were you?'},b:{mode:'ask',id:'arthur',stance:'press',show:['door','panel','alley'],slot:'',question:'Walk me through your evening shift. Where were you?'}},
};
const scenarios:Scenario[]=['twoPass'];
const nativeArms:Record<Arm,number>={baseline:512,micro224:224};
async function newCase(scenario:Scenario):Promise<BloodEngine>{
 globalThis.fetch=async input=>{assert.match(String(input),/engine\.wasm/);return new Response(wasm);};
 try{const engine=await createBloodEngine();if(scenario==='samePass')engine.search('security');return engine;}
 finally{globalThis.fetch=originalFetch;}
}
function advance(engine:BloodEngine,scenario:Scenario){
 if(scenario==='twoPass'){
  for(const id of ['security','panel','alley'])engine.search(id);
  engine.rewind('arthur');
 }
}
function prepare(engine:BloodEngine,command:InterviewCommand){
 const context=engine.buildContext({mode:command.mode,id:command.id,cards:command.show,stance:command.stance,slot:command.slot,question:command.question});
 const request=prepareTestimony(context),s=request.sampling;
 const body={prompt:request.prompt,json_schema:request.schema,stop:['<|im_end|>'],n_predict:s.maxTokens,temperature:s.temperature,seed:42,cache_prompt:true,
  ...(s.temperature===0?{}:{top_p:s.topP,min_p:s.minP,repeat_penalty:s.repeatPenalty,presence_penalty:s.presencePenalty,frequency_penalty:s.frequencyPenalty})};
 return {command,context,request,body,bodyHash:sha(JSON.stringify(body))};
}
type Prepared=ReturnType<typeof prepare>;
function accept(engine:BloodEngine,p:Prepared,content:string){
 const before=engine.getNotebook('arthur',null).transcript.arthur.length;
 const parsed=p.request.parse(content),actual=witnessCommit(p.command,p.context,parsed);
 engine.commit(actual);
 const nb=engine.getNotebook('arthur',null);
 assert.equal(nb.transcript.arthur.length,before+1);
 const record=nb.transcript.arthur.at(-1)!;
 assert.equal(record.option,parsed.option);assert.equal(record.question,p.command.question);assert.deepEqual(record.shown,p.command.show);
 assert.deepEqual(record.board,{});assert.deepEqual(nb.board,{});assert.deepEqual(nb.investigatorSketch,{});
 return {parsed,record,stateHash:sha(JSON.stringify(engine.getState())),tips:nb.tips,signed:nb.signed,pass:nb.pass};
}
function validateContext(p:Prepared,scenario:Scenario,turn:'A'|'B'){
 const ctx=p.context;
 if(scenario==='samePass'){
  assert.deepEqual(ctx.evidence.map(e=>e.id),['door']);
  assert.deepEqual((p.request.schema as any).properties.option.enum,['statement']);
  if(turn==='A'){assert.deepEqual(ctx.existing,[]);assert.deepEqual(ctx.recent_turns,[]);}
  if(turn==='B'){assert.equal(ctx.recent_turns?.length,1);assert.equal(ctx.recent_turns?.[0].question,commands.samePass.a.question);}
 }else{
  assert.deepEqual(ctx.existing,[]);assert.deepEqual(ctx.recent_turns,[]);assert.deepEqual(ctx.recent_dialogue,[]);
  assert.deepEqual(ctx.evidence.map(e=>e.id).sort(),[...p.command.show].sort());
  if(turn==='B')assert(!/Previous question:|Recent answers:/.test(p.request.prompt),'Rewind must not carry prior pass dialogue in prompt');
 }
 assert.equal(ctx.witness_id,'arthur');
}
function charPrefix(a:string,b:string){let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;return {chars:i,bytes:Buffer.byteLength(a.slice(0,i))};}
const fixturePlan:Record<string,any>={};
for(const scenario of scenarios){
 const e=await newCase(scenario),a=prepare(e,commands[scenario].a);validateContext(a,scenario,'A');
 const archivedA=scenario==='samePass'?prior.samePass.raw:prior.twoPass.rawA;
 const acceptedA=accept(e,a,archivedA);
 if(scenario==='samePass'){
  assert.deepEqual(acceptedA.record,prior.samePass.accepted,'Archived genuine neutral reply remains exactly accepted');
  assert.equal(a.body.prompt,prior.samePass.request.prompt,'Current neutral A must match archived actual prompt');
  assert.deepEqual(a.body.json_schema,prior.samePass.request.json_schema);
 }else{
  assert.equal(acceptedA.record.option,prior.twoPass.committed[0].choice);
  assert.equal(a.body.prompt,prior.twoPass.requestA.prompt,'Current two-pass A must match archived actual prompt');
  assert.deepEqual(a.body.json_schema,prior.twoPass.requestA.json_schema);
 }
 advance(e,scenario);const b=prepare(e,commands[scenario].b);validateContext(b,scenario,'B');
 if(scenario==='twoPass'){
  assert.equal(b.body.prompt,prior.twoPass.requestB.prompt,'Current two-pass B must match archived actual prompt');
  assert.deepEqual(b.body.json_schema,prior.twoPass.requestB.json_schema);
  const acceptedB=accept(e,b,prior.twoPass.rawB);assert.equal(acceptedB.record.option,prior.twoPass.committed[1].choice);
 }
 fixturePlan[scenario]={archivedActualA:acceptedA.record,source:scenario==='samePass'?prior.samePass.sourceSha256:prior.twoPass.sourceSha256,A:{command:a.command,context:a.context,body:a.body,bodyHash:a.bodyHash,bytes:Buffer.byteLength(a.body.prompt)},B:{command:b.command,context:b.context,body:b.body,bodyHash:b.bodyHash,bytes:Buffer.byteLength(b.body.prompt)},staticPrefix:charPrefix(a.body.prompt,b.body.prompt),note:'B is prepared from an actual archived A response, not invented dialogue. Actual benchmark reconstructs B from its own actual A result and accepts only body-matched arms.'};
}
const plan={commit,snapshot,native:{threads:4,batchThreads:4,logicalBatch:2048,physicalBatch:nativeArms,context:8192,slots:1,cacheRamMiB:512,checkpointDefaults:'unchanged',generationPolicy:'exact production prompt/schema/settings with seed42 experiment-only; cache_prompt:true',listen:base},model:'Minico M2.1 1.7B Q4_K_M SHA0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db, pinned CPU llama.cpp b13368',order:[{scenario:'twoPass',arms:['baseline','micro224','micro224','baseline']}],maxCompletions:8,globalCutoffMs:360000,fixtures:fixturePlan};
await Bun.write(path.join(prep,'fixture-plan.json'),JSON.stringify(plan,null,2)+'\n');
console.log(JSON.stringify({commit,plannedCompletions:8,fixtures:Object.fromEntries(scenarios.map(s=>[s,{ABytes:fixturePlan[s].A.bytes,BBytes:fixturePlan[s].B.bytes,staticPrefix:fixturePlan[s].staticPrefix,AHash:fixturePlan[s].A.bodyHash,BHash:fixturePlan[s].B.bodyHash}]))}));
if(prepareOnly)process.exit(0);

type Row=Record<string,any>;
const rows:Row[]=[],sessions:Row[]=[],matchedBodies:Record<string,string>={};let requestCount=0,interrupted=false,child:ReturnType<typeof Bun.spawn>|null=null;
const started=performance.now(),deadline=started+360000,timeLeft=()=>Math.max(0,deadline-performance.now());
async function save(){await Bun.write(path.join(out,'raw.json'),JSON.stringify({plan,rows,sessions,completions:requestCount,elapsedMs:performance.now()-started,interrupted},null,2)+'\n');}
async function host(){try{const [cpu,load,mem]=await Promise.all([readFile('/proc/stat','utf8'),readFile('/proc/loadavg','utf8'),readFile('/proc/meminfo','utf8')]);return {jiffies:cpu.split('\n')[0].trim().split(/\s+/).slice(1).map(Number),load:load.trim(),memAvailableKiB:Number(/MemAvailable:\s+(\d+)/.exec(mem)?.[1])};}catch{return null;}}
function steal(a:Awaited<ReturnType<typeof host>>,b:Awaited<ReturnType<typeof host>>){if(!a||!b)return null;const ds=b.jiffies.slice(0,8).map((v,i)=>v-a.jiffies[i]);const sum=ds.reduce((x,y)=>x+y,0);return sum?ds[7]/sum:null;}
async function memory(pid:number){try{const t=await readFile(`/proc/${pid}/status`,'utf8');return Object.fromEntries(['VmRSS','VmHWM','VmSize','Threads'].map(k=>[k,Number(new RegExp(`^${k}:\\s+(\\d+)`,'m').exec(t)?.[1]??0)]));}catch{return null;}}
async function health(){try{const r=await originalFetch(base+'/health',{signal:AbortSignal.timeout(1000)});return r.ok&&(await r.json()).status==='ok';}catch{return false;}}
async function tokenize(prompt:string){const r=await originalFetch(base+'/tokenize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:prompt,add_special:true,parse_special:true,with_pieces:false}),signal:AbortSignal.timeout(4000)});if(!r.ok)throw new Error('Tokenizer HTTP '+r.status);const data=await r.json() as {tokens:number[]};assert(Array.isArray(data.tokens)&&data.tokens.every(Number.isInteger));return data.tokens;}
function tokenPrefix(a:number[],b:number[]){let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;return i;}
async function one(scenario:Scenario,arm:Arm,turn:'A'|'B',engine:BloodEngine,p:Prepared,tokens:number[],priorTokens:number[]|null,pid:number):Promise<Row>{
 assert(requestCount<8,'Hard limit of eight actual completion requests');requestCount++;
 const hostBefore=await host(),begin=performance.now();let raw:any=null,http:number|null=null,wallMs:number|null=null,hostAfter=null;
 const lcp=priorTokens?tokenPrefix(priorTokens,tokens):0;
 const row:Row={scenario,arm,ubatch:nativeArms[arm],turn,index:requestCount,tokenCount:tokens.length,tokenHash:sha(JSON.stringify(tokens)),lcpWithA:lcp,body:p.body,bodyHash:p.bodyHash,context:p.context};
 try{
  const r=await originalFetch(base+'/completion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p.body),signal:AbortSignal.timeout(Math.min(60000,Math.floor(timeLeft())))});
  http=r.status;raw=await r.json();wallMs=performance.now()-begin;hostAfter=await host();
  if(!r.ok)throw new Error('HTTP '+http+' '+JSON.stringify(raw).slice(0,240));
  if(typeof raw.content!=='string'||raw.stopped_limit||raw.stop_type==='limit'||raw.truncated===true)throw new Error('Incomplete/truncated native response');
  assert.equal(raw.timings.prompt_n + raw.timings.cache_n,tokens.length,'Tokenization must match actual prompt totals');
  if(turn==='A')assert.equal(raw.timings.cache_n,0,'Fresh server must be cold');else assert(raw.timings.cache_n<=lcp,'Native actual reuse exceeded verified identical prefix');
  const validationStart=performance.now(),accepted=accept(engine,p,raw.content);const validationMs=performance.now()-validationStart;
  return {...row,status:'legal',http,wallMs,validationMs,raw,timings:raw.timings,accepted,hostBefore,hostAfter,hostStealShare:steal(hostBefore,hostAfter),memory:await memory(pid)};
 }catch(error){hostAfter??=await host();return {...row,status:'failed',http,wallMs:wallMs??performance.now()-begin,error:String(error),raw,timings:raw?.timings,hostBefore,hostAfter,hostStealShare:steal(hostBefore,hostAfter),memory:await memory(pid)};}
}
async function stopChild(){if(!child)return;const p=child;child=null;if(p.exitCode===null)p.kill('SIGTERM');await Promise.race([p.exited,Bun.sleep(5000)]);if(p.exitCode===null){p.kill('SIGKILL');await p.exited;}}
const lockPath=path.join(toolchain,'minico-thread-benchmark.lock');
const lock=await open(lockPath,'wx').catch(()=>{throw new Error('Existing model benchmark lock; refuse overlapping model')});await lock.writeFile(JSON.stringify({pid:process.pid,out,started:new Date().toISOString()}));await lock.close();
const onSignal=()=>{interrupted=true;child?.kill('SIGTERM');};process.on('SIGINT',onSignal);process.on('SIGTERM',onSignal);
try{
 if(await health())throw new Error('A running model owns chosen port. Refusing overlap.');
 for(const schedule of plan.order){const scenario=schedule.scenario as Scenario;
  for(const arm of schedule.arms as Arm[]){
   if(interrupted||timeLeft()<12000)break;
   const before=await host();if(before&&before.memAvailableKiB<4*1024*1024)throw new Error('Memory guard: less than 4GiB available');
   const ordinal=sessions.length+1;const log=path.join(out,`${ordinal}-${scenario}-${arm}.log`);
   const argv=[server,'-m',model,'--host','127.0.0.1','--port',String(port),'-ngl','0','-t','4','-tb','4','-c','8192','-np','1','--cache-ram','512','--jinja','--no-reasoning-preserve','--no-webui','-ub',String(nativeArms[arm]),'-lv','4'];
   const session:Row={ordinal,scenario,arm,ubatch:nativeArms[arm],args:argv,log:path.basename(log),hostBefore:before,startedAt:new Date().toISOString()};sessions.push(session);
   try{
    const begin=performance.now();
    child=Bun.spawn(argv,{cwd:gameDir,env:{...process.env,LD_LIBRARY_PATH:path.dirname(server)+(process.env.LD_LIBRARY_PATH?':'+process.env.LD_LIBRARY_PATH:'')},stdin:'ignore',stdout:'ignore',stderr:Bun.file(log)});
    while(!interrupted&&!(await health())){if(child.exitCode!==null)throw new Error('Native server exited '+child.exitCode);if(performance.now()-begin>25000||timeLeft()<12000)throw new Error('Readiness deadline exceeded');await Bun.sleep(250);}
    if(interrupted)break;session.startupMs=performance.now()-begin;session.loadedMemory=await memory(child.pid);
    const engine=await newCase(scenario),a=prepare(engine,commands[scenario].a);validateContext(a,scenario,'A');assert.equal(a.bodyHash,fixturePlan[scenario].A.bodyHash,'A actual current exact frozen request');
    const aTokens=await tokenize(a.body.prompt);
    // Before first generation, inspect the archived genuine A/B relation with actual tokenizer; no generation/prewarm.
    const archivedBtokens=await tokenize(fixturePlan[scenario].B.body.prompt);
    const predictedCp=Math.max(0,aTokens.length-(224+4));const archivedLcp=tokenPrefix(aTokens,archivedBtokens);
    session.tokenizerPreflight={aTokens:aTokens.length,bTokens:archivedBtokens.length,lcp:archivedLcp,predicted224Checkpoint:predictedCp};
    if(predictedCp===0||predictedCp>archivedLcp){session.status='skipped-no-supported-checkpoint';continue;}
    const first=await one(scenario,arm,'A',engine,a,aTokens,null,child.pid);first.ordinal=ordinal;rows.push(first);await save();console.log(JSON.stringify({scenario,arm,turn:'A',status:first.status,wallMs:first.wallMs,timings:first.timings,hostStealShare:first.hostStealShare,error:first.error}));
    if(first.status!=='legal'||interrupted||timeLeft()<12000){session.status='incomplete-A';break;}
    if(JSON.stringify(first.accepted.record)!==JSON.stringify(fixturePlan[scenario].archivedActualA)){session.status='unmatched-real-canonical-A';break;}
    advance(engine,scenario);const b=prepare(engine,commands[scenario].b);validateContext(b,scenario,'B');
    session.actualARecord=first.accepted.record;session.actualBBodyHash=b.bodyHash;
    if(b.bodyHash!==fixturePlan[scenario].B.bodyHash){session.status='unmatched-frozen-B';break;}
    const bTokens=await tokenize(b.body.prompt);const lcp=tokenPrefix(aTokens,bTokens);session.actualTokenRelation={aTokens:aTokens.length,bTokens:bTokens.length,lcp,predicted224Checkpoint:predictedCp};
    if(predictedCp>lcp){session.status='skipped-no-current-checkpoint';break;}
    if(matchedBodies[scenario]!==undefined&&matchedBodies[scenario]!==b.bodyHash){session.status='unmatched-real-A-record-produced-different-B';session.firstArmBHash=matchedBodies[scenario];break;}
    matchedBodies[scenario]=b.bodyHash;
    const second=await one(scenario,arm,'B',engine,b,bTokens,aTokens,child.pid);second.ordinal=ordinal;rows.push(second);await save();console.log(JSON.stringify({scenario,arm,turn:'B',status:second.status,wallMs:second.wallMs,timings:second.timings,lcpWithA:second.lcpWithA,hostStealShare:second.hostStealShare,error:second.error}));
    session.status=second.status==='legal'?'complete':'incomplete-B';session.finalMemory=await memory(child.pid);if(second.status!=='legal')break;
   }catch(error){session.error=String(error);console.warn(JSON.stringify(session));break;}
   finally{await stopChild();session.endedAt=new Date().toISOString();await save();}
   if(!interrupted&&timeLeft()>12000)await Bun.sleep(250);
  }
 }
}finally{await stopChild();await rm(lockPath,{force:true});process.off('SIGTERM',onSignal);process.off('SIGINT',onSignal);await save();}
if(interrupted)process.exitCode=130;else if(rows.length!==8||rows.some(r=>r.status!=='legal')||sessions.some(s=>s.status!=='complete'||s.error))process.exitCode=1;
