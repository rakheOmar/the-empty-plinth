import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, open, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { createBloodEngine, type BloodEngine } from './project/src/lib/blood-engine.ts';
import { prepareTestimony, witnessCommit } from './project/src/lib/testimony-policy.ts';
import { ALL_SLOT_IDS } from './project/src/lib/constants.ts';
import type { InterviewCommand, EngineInterviewContext } from './project/src/types/game.ts';

const here=import.meta.dir;
const gameDir=path.join(here,'project');
const toolchain=path.resolve(process.env.TOOLCHAIN_ROOT??path.join(here,'../toolchain'));
const launcher=path.join(toolchain,'minico-setup/run-minico.sh');
const port=Number(process.env.MINICO_AB_PORT??8092),base=`http://127.0.0.1:${port}`;
const out=path.join(here,'results');const prep=path.join(here,'prepared');
const prepareOnly=process.argv.includes('--prepare-only');
assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Local port required');
await mkdir(out,{recursive:true});await mkdir(prep,{recursive:true});
const wasm=await Bun.file(path.join(gameDir,'engine/build/engine.wasm')).arrayBuffer();
const originalFetch=globalThis.fetch;
const hash=(x:string|ArrayBuffer)=>createHash('sha256').update(typeof x==='string'?x:new Uint8Array(x)).digest('hex');
const snapshot=await Bun.file(path.join(prep,'snapshot.sha256')).text();
const commit=(await Bun.file(path.join(prep,'commit.txt')).text()).trim();
const fixtures={
 neutral:{mode:'ask',id:'arthur',stance:'press',show:['door'],slot:'',question:'What time was badge #04 logged out and in?'} satisfies InterviewCommand,
 reconstruct:{mode:'reconstruct',id:'arthur',stance:'press',show:['duty'],slot:'',question:''} satisfies InterviewCommand,
};
type Fixture=keyof typeof fixtures;
const names=Object.keys(fixtures) as Fixture[];
async function fixtureEngine():Promise<BloodEngine>{
 globalThis.fetch=async input=>{assert.match(String(input),/engine\.wasm/,'Only substitute exact local engine resource');return new Response(wasm);};
 try{const e=await createBloodEngine();e.search('security');return e;}
 finally{globalThis.fetch=originalFetch;}
}
function context(e:BloodEngine,c:InterviewCommand):EngineInterviewContext{
 return e.buildContext({mode:c.mode,id:c.id,cards:c.show,stance:c.stance,slot:c.slot,question:c.question});
}
const prepared={} as Record<Fixture,{command:InterviewCommand,context:EngineInterviewContext,request:ReturnType<typeof prepareTestimony>,body:Record<string,unknown>}>;
for(const name of names){
 const command=fixtures[name],engine=await fixtureEngine(),ctx=context(engine,command),request=prepareTestimony(ctx),s=request.sampling;
 // Same exact production prompt/schema/sampling/stop/budget; seed fixed on both arms and cache disabled to isolate thread counts.
 const body={prompt:request.prompt,json_schema:request.schema,stop:['<|im_end|>'],n_predict:s.maxTokens,temperature:s.temperature,seed:42,cache_prompt:false,
  ...(s.temperature===0?{}:{top_p:s.topP,min_p:s.minP,repeat_penalty:s.repeatPenalty,presence_penalty:s.presencePenalty,frequency_penalty:s.frequencyPenalty})};
 prepared[name]={command,context:ctx,request,body};
}
assert.deepEqual((prepared.neutral.request.schema as any).properties.option.enum,['statement'],'Neutral fixture must project only genuine neutral spoken action');
assert.equal(Object.keys(prepared.reconstruct.context.slots).length,9);
assert.deepEqual((prepared.reconstruct.request.schema as any).properties.option.enum,['statement']);
assert.deepEqual(prepared.reconstruct.context.board,{});
const plan={commit,snapshot,model:'Official Minico M2.1 1.7B Q4_K_M SHA0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db, CPU llama.cpp b13368',
 protocol:'Two matched pairs AB / BA. One fresh server per arm, same cold neutral and reconstruction prompts/order within each pair, reverse fixture order in pair2. Seed42 and cache_prompt:false are experimental controls only; no production change. Exactly 8 planned calls, no retry, one local server.',
 timeout:{requestMs:60000,serverStartupMs:25000,wholeRunMs:360000},server:{host:'127.0.0.1',port,ctx:8192,parallelSlots:1,gpuLayers:0,cacheRamMiB:512},
 arms:{baseline:{threads:4,batchThreads:4},split:{threads:2,batchThreads:4}},
 pairs:[{pair:1,order:['baseline','split'],fixtures:['neutral','reconstruct']},{pair:2,order:['split','baseline'],fixtures:['reconstruct','neutral']}],
 fixtures:Object.fromEntries(names.map(name=>[name,{command:prepared[name].command,context:prepared[name].context,body:prepared[name].body,promptSchemaHash:hash(JSON.stringify(prepared[name].body)),promptBytes:Buffer.byteLength(String(prepared[name].body.prompt)),projectedChoices:(prepared[name].request.schema as any).properties.option.enum}]))};
await Bun.write(path.join(prep,'fixture-plan.json'),JSON.stringify(plan,null,2)+'\n');
console.log(JSON.stringify({commit,modelCallsPlanned:8,fixtures:Object.fromEntries(names.map(n=>[n,{promptBytes:plan.fixtures[n].promptBytes,hash:plan.fixtures[n].promptSchemaHash,choices:plan.fixtures[n].projectedChoices,show:fixtures[n].show}]))}));
if(prepareOnly)process.exit(0);

type Row=Record<string,any>;
const rows:Row[]=[],sessions:Row[]=[];let child:ReturnType<typeof Bun.spawn>|null=null;let interrupted=false;
const started=performance.now(),deadline=started+360000;
const timeLeft=()=>Math.max(0,deadline-performance.now());
async function save(){await Bun.write(path.join(out,'raw.json'),JSON.stringify({plan,sessions,rows,elapsedMs:performance.now()-started,interrupted},null,2)+'\n');}
async function hostStats(){try{const [cpu,load,mem]=await Promise.all([readFile('/proc/stat','utf8'),readFile('/proc/loadavg','utf8'),readFile('/proc/meminfo','utf8')]);return {cpuJiffies:cpu.split('\n')[0].trim().split(/\s+/).slice(1).map(Number),load:load.trim(),memAvailableKiB:Number(/MemAvailable:\s+(\d+)/.exec(mem)?.[1])};}catch{return null}}
function stealShare(a:Awaited<ReturnType<typeof hostStats>>,b:Awaited<ReturnType<typeof hostStats>>){if(!a||!b)return null;const delta=b.cpuJiffies.slice(0,8).map((v,i)=>v-a.cpuJiffies[i]);const total=delta.reduce((x,y)=>x+y,0);return total>0?delta[7]/total:null;}
async function memory(pid:number){try{const text=await readFile(`/proc/${pid}/status`,'utf8');return Object.fromEntries(['VmRSS','VmHWM','VmSize','Threads'].map(key=>[key,Number(new RegExp(`^${key}:\\s+(\\d+)`,'m').exec(text)?.[1]??0)]));}catch{return null}}
async function health(){try{const r=await originalFetch(base+'/health',{signal:AbortSignal.timeout(1000)});return r.ok&&(await r.json()).status==='ok';}catch{return false;}}
async function verify(name:Fixture,raw:any){
 if(typeof raw.content!=='string'||raw.stopped_limit||raw.stop_type==='limit'||raw.truncated===true)throw new Error('Completion incomplete/truncated');
 const p=prepared[name],engine=await fixtureEngine(),ctx=context(engine,p.command);
 assert.deepEqual(ctx,p.context,'Actual regenerated context drifted');
 const before=engine.getNotebook('arthur',null).transcript.arthur.length;
 const parsed=p.request.parse(raw.content),actual=witnessCommit(p.command,ctx,parsed);engine.commit(actual);
 const after=engine.getNotebook('arthur',null),record=after.transcript.arthur.at(-1);
 assert.equal(after.transcript.arthur.length,before+1,'Exactly one actual accepted record');
 if(name==='reconstruct'){assert.deepEqual(Object.keys(after.board).sort(),[...ALL_SLOT_IDS].sort());assert.deepEqual(after.board,parsed.placements);assert.deepEqual(after.investigatorSketch,{});}
 if(name==='neutral'){assert.equal(parsed.option,'statement');assert.deepEqual(parsed.placements,{});assert(record?.answer);}
 return {parsed,record,board:after.board,before,after:after.transcript.arthur.length};
}
async function sample(pair:number,arm:'baseline'|'split',name:Fixture,pid:number):Promise<Row>{
 const body=prepared[name].body,hostBefore=await hostStats(),begin=performance.now();let raw:any=null,http:null|number=null,wallMs=0,hostAfter=null;
 try{
  const response=await originalFetch(base+'/completion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(Math.min(60000,Math.floor(timeLeft())))});
  http=response.status;raw=await response.json();wallMs=performance.now()-begin;hostAfter=await hostStats();
  if(!response.ok)throw new Error('Native HTTP '+http+': '+JSON.stringify(raw).slice(0,300));
  const validationStart=performance.now(),accepted=await verify(name,raw);
  return {pair,arm,fixture:name,threads:plan.arms[arm].threads,batchThreads:4,status:'legal',http,wallMs,validationMs:performance.now()-validationStart,promptSchemaHash:plan.fixtures[name].promptSchemaHash,raw,accepted,timings:raw.timings,hostBefore,hostAfter,hostStealShare:stealShare(hostBefore,hostAfter),memory:await memory(pid)};
 }catch(error){hostAfter??=await hostStats();return {pair,arm,fixture:name,threads:plan.arms[arm].threads,batchThreads:4,status:'failed',http,wallMs:wallMs||performance.now()-begin,error:String(error),raw,timings:raw?.timings,hostBefore,hostAfter,hostStealShare:stealShare(hostBefore,hostAfter),memory:await memory(pid)};}
}
async function stopChild(){if(!child)return;const p=child;child=null;if(p.exitCode===null)p.kill('SIGTERM');await Promise.race([p.exited,Bun.sleep(5000)]);if(p.exitCode===null){p.kill('SIGKILL');await p.exited;}}
const lockPath=path.join(toolchain,'minico-thread-benchmark.lock');
const lock=await open(lockPath,'wx').catch(()=>{throw new Error('Model benchmark lock exists; refuse concurrent work')});
await lock.writeFile(JSON.stringify({pid:process.pid,out,started:new Date().toISOString()}));await lock.close();
const onSignal=()=>{interrupted=true;child?.kill('SIGTERM');};process.on('SIGTERM',onSignal);process.on('SIGINT',onSignal);
try {
 if(await health())throw new Error('Existing model server on chosen port; refusing overlap');
 for(const pair of plan.pairs){
  for(const arm of pair.order as ('baseline'|'split')[]){
   if(interrupted||timeLeft()<10000)break;
   const memoryBefore=await hostStats();if(memoryBefore&&memoryBefore.memAvailableKiB<4*1024*1024)throw new Error('Memory guard: below 4GiB available');
   const cfg=plan.arms[arm];const logfile=path.join(out,`pair-${pair.pair}-${arm}.log`);const session:Row={pair:pair.pair,arm,config:cfg,log:path.basename(logfile),startedAt:new Date().toISOString(),hostBefore:memoryBefore};sessions.push(session);
   const begin=performance.now();
   try{
    child=Bun.spawn(['bash',launcher],{cwd:gameDir,env:{...process.env,TOOLCHAIN_ROOT:toolchain,MINICO_THREADS:String(cfg.threads),MINICO_BATCH_THREADS:'4',MINICO_CONTEXT:'8192',MINICO_PORT:String(port)},stdin:'ignore',stdout:'ignore',stderr:Bun.file(logfile)});
    while(!interrupted&&!(await health())){if(child.exitCode!==null)throw new Error('Server exited '+child.exitCode);if(performance.now()-begin>25000||timeLeft()<10000)throw new Error('Readiness deadline exceeded');await Bun.sleep(250);}
    if(interrupted)break;session.startupMs=performance.now()-begin;session.loadedMemory=await memory(child.pid);
    for(const name of pair.fixtures as Fixture[]){
     if(interrupted||timeLeft()<10000)break;const row=await sample(pair.pair,arm,name,child.pid);rows.push(row);await save();
     console.log(JSON.stringify({pair:row.pair,arm:row.arm,fixture:row.fixture,status:row.status,wallMs:row.wallMs,timings:row.timings,hostStealShare:row.hostStealShare,memory:row.memory,error:row.error}));
     if(row.status==='failed'&&(row.http===null||/timeout|aborted|deadline/i.test(row.error)))break;
    }
    session.finalMemory=await memory(child.pid);
   }catch(error){session.error=String(error);console.error(JSON.stringify(session));}
   finally{await stopChild();session.endedAt=new Date().toISOString();await save();}
   if(!interrupted&&timeLeft()>10000)await Bun.sleep(250);
  }
 }
}finally{await stopChild();await rm(lockPath,{force:true});process.off('SIGTERM',onSignal);process.off('SIGINT',onSignal);await save();}
if(interrupted)process.exitCode=130;else if(rows.length!==8||rows.some(row=>row.status!=='legal'||row.timings?.cache_n!==0)||sessions.some(s=>s.error))process.exitCode=1;
