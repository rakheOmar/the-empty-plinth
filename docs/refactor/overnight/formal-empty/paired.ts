import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createBloodEngine, type BloodEngine } from '../../../../src/lib/blood-engine';
import type { InterviewCommand } from '../../../../src/types/game';
import * as baseline from './baseline-policy';
import * as candidate from './candidate-policy';

const buffer = await readFile('engine/build/engine.wasm');
const caseBytes = await readFile('src/data/empty-plinth.json');
const expectedSnapshot = { commit:'8be04c4f59d81336886659a8d894752db639f790', wasmHash:'a57a21972131777ac402f8ad108c4553aa4d1fdb3efd721f7d8d621d683d2bf1', caseHash:'3a36c6215fec1251c2989588f279f3f18aaa994209553534d33ca7d19e061b23', baselineSourceHash:'d9f0bc6c235bcefa406335edf55d26e9b16e3ca636feaa1de5a2fcfcf1b881ce' };
const fetchNative = globalThis.fetch;
const create = async () => {
  globalThis.fetch = (async () => new Response(buffer)) as typeof fetch;
  try { return await createBloodEngine(); }
  finally { globalThis.fetch = fetchNative; }
};
const digest = (value: unknown) => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const ask = (question: string, show: string[] = [], id: InterviewCommand['id'] = 'arthur', stance: InterviewCommand['stance'] = 'press'): InterviewCommand => ({
  mode:'ask',id,stance,show,slot:'',question,
});
const security = (e: BloodEngine) => { e.search('security');e.search('panel');e.search('alley'); };
const roster = (e: BloodEngine) => { security(e);e.search('roster'); };
const custody = (e: BloodEngine) => { e.search('maintenance');e.search('press');e.search('clerk'); };
const cases: Array<{id:string,cmd:InterviewCommand,setup?:(engine:BloodEngine)=>void,preferred?:string,neutralControl?:boolean}> = [
  {id:'carton',cmd:ask('Who brought the carton to the west door?',['alley']),setup:security,preferred:'trace-carton'},
  {id:'privacy',cmd:ask('Would you put your account on the private record?',['panel','alley'],'june','reassure'),setup:roster,preferred:'request-privacy'},
  {id:'shift',cmd:ask('Tell me about your shift.'),preferred:'hold-line'},
  {id:'custody',cmd:ask('Did you know the capsule had moved when you sent the bulletin?',['handoff','bulletin'],'sato','cite-policy'),setup:custody,preferred:'sign-custody'},
  {id:'badge-control',cmd:ask('Can you account for the badge entries at 18:42 and 18:46?',['door']),setup:security,neutralControl:true},
];
const ctxFor = (engine:BloodEngine,cmd:InterviewCommand)=>engine.buildContext({id:cmd.id,mode:cmd.mode,stance:cmd.stance,slot:cmd.slot,question:cmd.question,cards:cmd.show});
type Schema = { properties?: { option?: { enum:string[] }; answer?: unknown }; anyOf?: Schema[] };
const opts = (schema:Schema):string[] => schema.anyOf ? schema.anyOf.flatMap(opts) : schema.properties?.option?.enum??[];
const mode=process.argv[2]??'static';
const output=process.argv[3]??'docs/refactor/overnight/formal-empty/static.json';
const count=Number(process.env.FORMAL_REPETITIONS??1);
const picked=process.env.FORMAL_CASES?.split(',').filter(Boolean);
const chosen=cases.filter(c=>picked?picked.includes(c.id):['shift','carton','custody','badge-control'].includes(c.id));
if(!chosen.length||!Number.isInteger(count)||count<1||count*chosen.length>5) throw Error('Bounded live trial supports at most five pairs');
const base=process.env.MINICO_URL??'http://127.0.0.1:8080';
const snap={...expectedSnapshot,wasmHash:createHash('sha256').update(buffer).digest('hex'),caseHash:createHash('sha256').update(caseBytes).digest('hex'),baselineSourceHash:digest(await readFile(new URL('baseline-policy.ts', import.meta.url),'utf8')),candidateSourceHash:digest(await readFile(new URL('candidate-policy.ts',import.meta.url),'utf8')),gamePolicyHash:digest(await readFile('src/lib/testimony-policy.ts','utf8')),model:'Minico M2.1-1.7B Q4_K_M',modelSha:'0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db',threads:4,context:8192};
if(snap.wasmHash!==expectedSnapshot.wasmHash||snap.caseHash!==expectedSnapshot.caseHash||snap.baselineSourceHash!==expectedSnapshot.baselineSourceHash||snap.gamePolicyHash!==expectedSnapshot.baselineSourceHash) throw Error('Live main snapshot differs from accepted 8be04c4; stop rather than silently change experiment');
const variants={baseline,candidate};

if(mode==='static'){
  const rows=[];
  for(const c of cases){
    const e=await create();c.setup?.(e);const ctx=ctxFor(e,c.cmd);
    const b=baseline.prepareTestimony(ctx);const a=candidate.prepareTestimony(ctx);
    const before=opts(b.schema as Schema),after=opts(a.schema as Schema);
    if(JSON.stringify([...before].sort())!==JSON.stringify([...after].sort()))throw Error('Tactic universe changed '+c.id);
    const promptExact=b.prompt===a.prompt,schemaExact=JSON.stringify(b.schema)===JSON.stringify(a.schema);
    if(c.neutralControl&&(!promptExact||!schemaExact))throw Error('Neutral control changed');
    if(c.preferred){
      const raw=JSON.stringify({option:c.preferred,placements:{},answer:''});
      const parsed=a.parse(raw);
      if(parsed.answer!=='')throw Error('Formal generated answer was not empty');
      let rejected=false;
      try{a.parse(JSON.stringify({option:c.preferred,placements:{},answer:'Unused model prose.'}));}
      catch{rejected=true;}
      if(!rejected)throw Error('Formal nonempty speech accepted');
      const state=e.commit(candidate.witnessCommit(c.cmd,ctx,parsed));
      const entry=state.statements?.[c.cmd.id]?.at(-1);
      if(!entry?.line||entry.answer!==entry.line)throw Error('Canonical formal record missing');
    }
    rows.push({id:c.id,actualContextHash:digest(ctx),beforePromptBytes:Buffer.byteLength(b.prompt),afterPromptBytes:Buffer.byteLength(a.prompt),beforeSchemaBytes:Buffer.byteLength(JSON.stringify(b.schema)),afterSchemaBytes:Buffer.byteLength(JSON.stringify(a.schema)),options:after,promptExact,schemaExact,neutralControl:c.neutralControl??false});
  }
  await writeFile(output,JSON.stringify({...snap,kind:'static schema and real Blood commits; no model grammar compatibility claim',rows},null,2));
  console.log(JSON.stringify({output,rows}));
} else if(mode==='live'){
  const health=await fetchNative(base+'/health');
  if(!health.ok || (await health.json() as {status:string}).status!=='ok')throw Error('Actual Minico unhealthy');
  const rows:Array<Record<string,unknown>>=[];
  for(let rep=0;rep<count;rep++){
    for(const [index,c] of chosen.entries()){
      let expectedContext:string|undefined;
      const order=(index+rep)%2?['candidate','baseline'] as const:['baseline','candidate'] as const;
      for(const key of order){
        const policy=variants[key];
        const e=await create();c.setup?.(e);
        const ctx=ctxFor(e,c.cmd);const ctxHash=digest(ctx);
        if(expectedContext&&ctxHash!==expectedContext)throw Error('Pair contexts differ');
        expectedContext=ctxHash;
        const req=policy.prepareTestimony(ctx);
        const sampler=req.sampling;
        const body={
          prompt:req.prompt,json_schema:req.schema,stop:['<|im_end|>'],n_predict:sampler.maxTokens,temperature:sampler.temperature,
          seed:42+rep,cache_prompt:false,
          ...(sampler.temperature!==0?{top_p:sampler.topP,min_p:sampler.minP,repeat_penalty:sampler.repeatPenalty,presence_penalty:sampler.presencePenalty,frequency_penalty:sampler.frequencyPenalty}:{}),
        };
        let native:Record<string,unknown>|undefined;
        const before=structuredClone(e.getState());
        let row:Record<string,unknown>={id:c.id,variant:key,rep,seed:42+rep,cache:false,contextHash:ctxHash,promptHash:digest(req.prompt),schemaHash:digest(req.schema),promptBytes:Buffer.byteLength(req.prompt),allowed:opts(req.schema as Schema),preferred:c.preferred??null};
        const began=performance.now();
        try{
          const response=await fetchNative(base+'/completion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});
          native=await response.json() as Record<string,unknown>;
          row.http=response.status;
          if(!response.ok||typeof native.content!=='string'||native.stopped_limit||native.stop_type==='limit')throw Error('Native completion rejected or exhausted budget');
          const parsed=policy.prepareTestimony(ctx).parse(native.content);
          const next=e.commit(policy.witnessCommit(c.cmd,ctx,parsed));
          const entry=next.statements?.[c.cmd.id]?.at(-1);
          if(!entry)throw Error('No committed record');
          if(parsed.option!=='statement'&&(!entry.line||entry.answer!==entry.line))throw Error('Noncanonical formal record');
          if(parsed.option==='statement'&&(!entry.answer||!parsed.answer||entry.answer!==parsed.answer))throw Error('Neutral spoken answer was lost or substituted');
          const content=JSON.parse(native.content) as {answer?:string};
          row={...row,status:'committed',option:parsed.option,formal:parsed.option!=='statement',generatedAnswerLength:content.answer?.length??null,recorded:entry,board:parsed.placements,tips:next.tips??[],signed:next.signed??[],offered:next.offered??false,stateHash:digest(next),preferredMet:c.preferred?parsed.option===c.preferred:null};
        }catch(error){
          row={...row,status:'failed',error:String(error),stateUnchanged:digest(before)===digest(e.getState())};
        }
        row.wallMs=performance.now()-began;
        row.native=native?{content:native.content,timings:native.timings,tokens_evaluated:native.tokens_evaluated,tokens_predicted:native.tokens_predicted,stop_type:native.stop_type,stopped_limit:native.stopped_limit}:null;
        rows.push(row);console.log(JSON.stringify(row));
        await writeFile(output,JSON.stringify({...snap,method:'Alternating actual paired native requests, equal contexts and seed, cache_prompt false both, raw grammar response and actual Blood outcome. Compare tokens/wall only on matched formal choices and note all changed choices.',rows},null,2));
      }
    }
  }
} else throw Error('Use static or live <output-path>');
