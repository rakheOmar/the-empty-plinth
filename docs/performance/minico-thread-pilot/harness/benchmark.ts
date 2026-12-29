import { mkdir, open, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createBloodEngine, type BloodEngine } from '../../the-empty-plinth/src/lib/blood-engine.ts';
import { prepareTestimony, witnessCommit } from '../../the-empty-plinth/src/lib/testimony-policy.ts';
import type { EngineInterviewContext, InterviewCommand } from '../../the-empty-plinth/src/types/game.ts';

const here = import.meta.dir;
const gameDir = path.resolve(here, '../../the-empty-plinth');
const toolchain = path.resolve(here, '..');
const wasmPath = path.join(gameDir, 'engine/build/engine.wasm');
const launcher = path.join(toolchain, 'minico-setup/run-minico.sh');
const outputDir = path.resolve(process.env.MINICO_BENCH_OUT ?? path.join(here, 'results', new Date().toISOString().replace(/[:.]/g, '-')));
const configs = (process.env.MINICO_BENCH_THREADS ?? '2,4,6,8').split(',').map(Number);
const rounds = Number(process.env.MINICO_BENCH_ROUNDS ?? 2);
const port = Number(process.env.MINICO_BENCH_PORT ?? 8080);
const base = `http://127.0.0.1:${port}`;
const originalFetch = globalThis.fetch;
const prepareOnly = process.argv.includes('--prepare-only');

if (!configs.length || configs.some(n=>![2,4,6,8].includes(n)) || new Set(configs).size!==configs.length) throw new Error('Use a unique subset of 2,4,6,8 threads.');
if (!Number.isInteger(rounds)||rounds<1||rounds>5) throw new Error('Use 1–5 rounds.');
if (!Number.isInteger(port)||port<1024||port>65535) throw new Error('Invalid local port.');
await mkdir(outputDir,{recursive:true});
const wasm = await Bun.file(wasmPath).arrayBuffer();
const hash = (value: string | ArrayBuffer) => createHash('sha256').update(typeof value==='string'?value:new Uint8Array(value)).digest('hex');

const firstCommand: InterviewCommand = {mode:'ask',id:'arthur',stance:'press',show:['door'],slot:'',question:'Did you stay at the desk all evening?'};
const subsequentCommand: InterviewCommand = {mode:'ask',id:'arthur',stance:'press',show:['door'],slot:'',question:'Why was the buzzer held during your exit?'};

async function fixtureEngine(kind:'A'|'B'):Promise<BloodEngine>{
  let engine:BloodEngine;
  globalThis.fetch=async()=>new Response(wasm);
  try {engine=await createBloodEngine();}
  finally{globalThis.fetch=originalFetch;}
  engine.search('security');
  if(kind==='B'){
    // Stable, deliberately synthetic legal prior statement solely for this repeatable benchmark.
    // Not a fabricated Minico result and never recorded into any real game session.
    const previousContext=engine.buildContext({mode:firstCommand.mode,id:firstCommand.id,cards:firstCommand.show,stance:firstCommand.stance,slot:firstCommand.slot,question:firstCommand.question});
    const prior={option:'hold-line',placements:{},answer:'The duty sheet omitted a brief exit. I came back to the desk.'};
    engine.commit(witnessCommit(firstCommand,previousContext,prior));
  }
  return engine;
}
function getContext(engine:BloodEngine,command:InterviewCommand):EngineInterviewContext{
 return engine.buildContext({mode:command.mode,id:command.id,cards:command.show,stance:command.stance,slot:command.slot,question:command.question});
}
const fixtures:Record<'A'|'B',InterviewCommand>={A:firstCommand,B:subsequentCommand};
const prepared = {} as Record<'A'|'B',{command:InterviewCommand;context:EngineInterviewContext;request:ReturnType<typeof prepareTestimony>}>;
for (const kind of ['A','B'] as const){
 const command=fixtures[kind]; const engine=await fixtureEngine(kind);
 const context=getContext(engine,command);
 prepared[kind]={command,context,request:prepareTestimony(context)};
}
function requestBody(kind:'A'|'B',cache:boolean){
 const {request}=prepared[kind];
 const s=request.sampling;
 return {prompt:request.prompt,json_schema:request.schema,stop:['<|im_end|>'],n_predict:s.maxTokens,
   temperature:s.temperature,seed:42,cache_prompt:cache,
   ...(s.temperature===0?{}:{top_p:s.topP,min_p:s.minP,repeat_penalty:s.repeatPenalty,
     presence_penalty:s.presencePenalty,frequency_penalty:s.frequencyPenalty})};
}
const defaultSequence=[{label:'cold-A',kind:'A',cache:true},{label:'repeat-A',kind:'A',cache:true},{label:'related-B',kind:'B',cache:true},{label:'cold-B',kind:'B',cache:false}] as const;
const requestedSteps=(process.env.MINICO_BENCH_STEPS??defaultSequence.map(s=>s.label).join(',')).split(',');
const selectedSequence=defaultSequence.filter(step=>requestedSteps.includes(step.label));
if(selectedSequence.length!==requestedSteps.length||!selectedSequence.length)throw new Error('Invalid MINICO_BENCH_STEPS');
const plan={
 server:{host:'127.0.0.1',port,ctx:8192,parallel:1,gpu_layers:0,cache_ram_mib:512,threads_batch:'same as threads',
  context_checkpoints:process.env.MINICO_CONTEXT_CHECKPOINTS??'server default',checkpoint_min_step:process.env.MINICO_CHECKPOINT_MIN_STEP??'server default'},
 configs,rounds,wasmSha256:hash(wasm),sampling:'Actual policy settings, with fixed seed 42 for experimental comparability; app itself remains unchanged.',
 signedFixtureNote:'B seeds one legal, synthetic prior Blood turn. A/B each validate against a fresh isolated fixture, so repeated requests do not pollute the game.',
 cases:Object.fromEntries((['A','B'] as const).map(k=>[k,{command:prepared[k].command,context:prepared[k].context,body:requestBody(k,true),promptSchemaSha256:hash(JSON.stringify(requestBody(k,true)))}])),
 sequence:selectedSequence,
};
await Bun.write(path.join(outputDir,'fixture-plan.json'),JSON.stringify(plan,null,2));
console.log(JSON.stringify({outputDir,configs,rounds,wasmSha256:plan.wasmSha256,cases:Object.fromEntries((['A','B'] as const).map(k=>[k,{chars:prepared[k].request.prompt.length,bytes:new TextEncoder().encode(prepared[k].request.prompt).length,prior:prepared[k].context.recent_turns?.length??0,options:prepared[k].context.options.map(x=>x.id)}]))}));
if (prepareOnly) process.exit(0);

type Row = Record<string,unknown>;
const rows:Row[]=[];
const sessions:Row[]=[];
async function save(){
 await Bun.write(path.join(outputDir,'raw.json'),JSON.stringify({plan:{...plan,cases:Object.fromEntries((['A','B'] as const).map(k=>[k,{command:prepared[k].command,promptSchemaSha256:plan.cases[k].promptSchemaSha256}]))},sessions,rows},null,2));
}
async function meminfo(){
 const text=await readFile('/proc/meminfo','utf8');
 const v=Number(/MemAvailable:\s+(\d+)/.exec(text)?.[1]);
 return {memAvailableKiB:Number.isFinite(v)?v:null};
}
async function hostStats(){
 try {
  const [cpu,load]=await Promise.all([readFile('/proc/stat','utf8'),readFile('/proc/loadavg','utf8')]);
  const aggregate=cpu.split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
  return {load:load.trim(),cpuJiffies:aggregate};
 }catch{return null;}
}
function stealShare(a:Awaited<ReturnType<typeof hostStats>>,b:Awaited<ReturnType<typeof hostStats>>){
 if (!a||!b)return null;
 // Linux aggregate fields: user nice system idle iowait irq softirq steal guest guest_nice.
 const diff=b.cpuJiffies.slice(0,8).map((v,i)=>v-a.cpuJiffies[i]);
 const total=diff.reduce((x,y)=>x+y,0);
 return total>0?diff[7]/total:null;
}
async function memory(pid:number){
 try{
  const text=await readFile(`/proc/${pid}/status`,'utf8');
  return Object.fromEntries(['VmRSS','VmHWM','VmSize','Threads'].map(k=>[k,Number(new RegExp(`^${k}:\\s+(\\d+)`,'m').exec(text)?.[1]??0)]));
 }catch{return null;}
}
async function health(){
 try{
  const res=await originalFetch(base+'/health',{signal:AbortSignal.timeout(2000)});
  return res.ok && (await res.json()).status==='ok';
 }catch{return false;}
}
async function verifyOutput(kind:'A'|'B',raw:Record<string,any>){
 if(typeof raw.content!=='string'||raw.stopped_limit||raw.stop_type==='limit'||raw.truncated===true) throw new Error('Native server did not return a complete nontruncated completion.');
 const {command,context,request}=prepared[kind];
 const parsed=request.parse(raw.content);
 const engine=await fixtureEngine(kind);
 const duplicate=getContext(engine,command);
 if (JSON.stringify(duplicate)!==JSON.stringify(context)) throw new Error('Benchmark fixture context drifted.');
 const before=engine.getNotebook('arthur',null).transcript.arthur.length;
 const commit=witnessCommit(command,context,parsed);
 engine.commit(commit);
 const recorded=engine.getNotebook('arthur',null).transcript.arthur;
 const after=recorded.length;
 if(after!==before+1)throw new Error(`Blood accepted ${after-before} new turns, expected one.`);
 return {parsed,sanitizedInputAnswer:commit.answer,recordedAnswer:recorded.at(-1)?.answer,recordedLine:recorded.at(-1)?.line,before,after};
}
async function one(config:number,round:number,pid:number,step:{label:string;kind:'A'|'B';cache:boolean}):Promise<Row>{
 const body=requestBody(step.kind,step.cache);
 const start=performance.now(), statsBefore=await hostStats();
 let raw:Record<string,any>|null=null;
 let wallMs:number|null=null,http:number|null=null;
 try{
  const response=await originalFetch(base+'/completion',{method:'POST',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
  http=response.status;
  raw=await response.json();wallMs=performance.now()-start;
  if(!response.ok)throw new Error(`HTTP ${response.status} ${JSON.stringify(raw).slice(0,300)}`);
  const statsAfter=await hostStats();
  const validationStart=performance.now();
  const legal=await verifyOutput(step.kind,raw!);
  return {config,round,...step,status:'legal',http,wallMs,
   validationMs:performance.now()-validationStart,
   content:raw!.content,stop_type:raw!.stop_type,tokenCounts:{tokens_cached:raw!.tokens_cached,tokens_evaluated:raw!.tokens_evaluated,tokens_predicted:raw!.tokens_predicted},
   timings:raw!.timings,result:legal,memory:await memory(pid),hostBefore:statsBefore,hostAfter:statsAfter,hostStealShare:stealShare(statsBefore,statsAfter)};
 }catch(error){
  return {config,round,...step,status:'failed',http,wallMs:wallMs??performance.now()-start,error:String(error),
   raw,memory:await memory(pid),hostBefore:statsBefore,hostAfter:await hostStats()};
 }
}
const allSteps=plan.sequence as {label:string;kind:'A'|'B';cache:boolean}[];
const lockPath=process.env.MINICO_BENCH_LOCK ?? path.join(toolchain,'minico-thread-benchmark.lock');
const lock=await open(lockPath,'wx').catch(()=>{throw new Error('Benchmark lock exists. Do not run overlapping inference; verify the active task with the owner.');});
await lock.writeFile(JSON.stringify({pid:process.pid,outputDir,start:new Date().toISOString()}));await lock.close();
let child:ReturnType<typeof Bun.spawn>|null=null;
async function stopOwnChild(){
 if(!child)return;
 const p=child;child=null;
 if(p.exitCode===null)p.kill('SIGTERM');
 await Promise.race([p.exited,Bun.sleep(7500)]);
 if(p.exitCode===null){p.kill('SIGKILL');await p.exited;}
}
let interrupted=false;
const onSignal=()=>{interrupted=true;child?.kill('SIGTERM');};
process.on('SIGINT',onSignal); process.on('SIGTERM',onSignal);
try{
 if(await health())throw new Error('A running Minico already owns this port; refusing to start another.');
 const available=await meminfo();
 if(available.memAvailableKiB!==null&&available.memAvailableKiB<4*1024*1024)throw new Error('Less than 4GiB available memory; refusing benchmark.');
 for(let round=0;round<rounds&&!interrupted;round++){
  const order=round%2?[...configs].reverse():[...configs];
  for(const config of order){
   if(interrupted)break;
   const before=await meminfo();
   if(before.memAvailableKiB!==null&&before.memAvailableKiB<4*1024*1024)throw new Error('Memory guard stopped thread sweep.');
   const log=path.join(outputDir,`round-${round}-threads-${config}.log`);
   const session:Row={round,config,log:path.basename(log),started:new Date().toISOString(),memoryBefore:before};
   sessions.push(session);
   try{
    const start=performance.now();
    child=Bun.spawn(['bash',launcher],{cwd:gameDir,env:{...process.env,TOOLCHAIN_ROOT:toolchain,MINICO_THREADS:String(config),MINICO_BATCH_THREADS:String(config),MINICO_CONTEXT:'8192',MINICO_PORT:String(port)},stdin:'ignore',stdout:'ignore',stderr:Bun.file(log)});
    while(!interrupted&&!(await health())){
     if(child.exitCode!==null)throw new Error(`Server exited ${child.exitCode}; see ${log}`);
     if(performance.now()-start>90000)throw new Error('Health startup exceeded 90s.');
     await Bun.sleep(350);
    }
    if (interrupted)break;
    session.startupMs=performance.now()-start;
    session.loadedMemory=await memory(child.pid);
    // First request is on a fresh server; cache=true permits it to seed warm A. Confirm cold cache_n=0 before claiming a speedup.
    for(const step of allSteps){
     if(interrupted)break;
     const row=await one(config,round,child.pid,step);
     rows.push(row);await save();
     console.log(JSON.stringify({round,config,step:step.label,status:row.status,wallMs:row.wallMs,timings:row.timings,error:row.error??null}));
     // A timed-out generation can still be active. Stop this server before any subsequent trial.
     if(row.status==='failed'&&(row.http===null||/deadline|timeout|aborted/i.test(String(row.error))))break;
    }
    session.finalMemory=await memory(child.pid);
   }catch(error){
    session.error=String(error);console.warn(JSON.stringify(session));
   }finally{
    await stopOwnChild(); session.ended=new Date().toISOString();await save();
   }
   if(!interrupted)await Bun.sleep(350);
  }
 }
}finally{
 await stopOwnChild();await rm(lockPath,{force:true});process.off('SIGINT',onSignal);process.off('SIGTERM',onSignal);
 await save();
}
if(interrupted)process.exitCode=130;
else if(rows.some(r=>r.status!=='legal')||sessions.some(s=>s.error)||rows.length!==configs.length*rounds*allSteps.length)process.exitCode=1;
