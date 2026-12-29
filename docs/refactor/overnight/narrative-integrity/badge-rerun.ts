import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createBloodEngine, type BloodEngine } from '../../../../src/lib/blood-engine';
import { checkMinicoHealth, runInterviewTurn } from '../../../../src/lib/minico-client';
import { prepareTestimony, witnessCommit } from '../../../../src/lib/testimony-policy';
import type { InterviewCommand } from '../../../../src/types/game';

const rawHistory = JSON.parse(await readFile(new URL('live-rerun.json', import.meta.url), 'utf8')).rows;
const wasm = await readFile('engine/build/engine.wasm');
const hash = createHash('sha256').update(wasm).digest('hex');
if (process.env.EXPECTED_BLOOD_WASM_HASH && hash !== process.env.EXPECTED_BLOOD_WASM_HASH) throw Error('Unexpected Blood WASM: '+hash);
const originalFetch = globalThis.fetch;
const create = async () => {
  globalThis.fetch = (async () => new Response(wasm)) as typeof fetch;
  try { return await createBloodEngine(); }
  finally { globalThis.fetch = originalFetch; }
};
const command = (row: { question:string, shown:string[] }): InterviewCommand => ({
  mode:'ask',id:'arthur',stance:'press',slot:'',show:row.shown,question:row.question,
});
const context = (engine: BloodEngine, cmd: InterviewCommand) => engine.buildContext({
  mode:cmd.mode,id:cmd.id,cards:cmd.show,stance:cmd.stance,slot:cmd.slot,question:cmd.question,
});
function replay(engine: BloodEngine, id: string) {
  const old = rawHistory.find((r: {id:string})=>r.id===id);
  if(!old) throw Error('Missing raw capture '+id);
  const cmd=command(old);
  const ctx=context(engine,cmd);
  const request=prepareTestimony(ctx);
  const parsed=request.parse(old.captures.at(-1).raw.content);
  const next=engine.commit(witnessCommit(cmd,ctx,parsed));
  const entry=next.statements?.arthur?.at(-1);
  if(old.status==='committed' && JSON.stringify(entry)!==JSON.stringify(old.entry)) throw Error('Replay changed prior accepted record');
  return {id,previousStatus:old.status,actualRaw:old.captures.at(-1).raw.content,validatedOption:parsed.option,entry};
}

const recoveryBranch = await create();
replay(recoveryBranch,'shift');
const recovered = replay(recoveryBranch,'follow-up');
if(recovered.entry?.answer!==recovered.entry?.line || recovered.entry?.option!=='hold-line') throw Error('Expected canonical recovery from repeated formal prose');
const sameState = await create();
replay(sameState,'shift');
sameState.search('security');
replay(sameState,'sheet-vs-log');
const originalBadge = rawHistory.find((r:{id:string})=>r.id==='badge');
const badge = command(originalBadge);
const before=structuredClone(sameState.getState());
const ctx=context(sameState,badge);
const request=prepareTestimony(ctx);
const options=(request.schema.properties as {option:{enum:string[]}}).option.enum;
if(JSON.stringify(options)!==JSON.stringify(['statement'])) throw Error('Badge detail must be neutral-only');
const base=process.env.MINICO_URL??'http://127.0.0.1:8080';
const captures: Array<Record<string,unknown>> = [];
let row: Record<string,unknown> = {
  id:'badge-targeted', prior:ctx.recent_turns, question:badge.question, shown:badge.show, options, availableInBlood:ctx.options.map(({id})=>id),
  promptHash:createHash('sha256').update(request.prompt).digest('hex'),
  schemaHash:createHash('sha256').update(JSON.stringify(request.schema)).digest('hex'),
};
if(!await checkMinicoHealth(base)) throw Error('Actual Minico unhealthy');
globalThis.fetch = async (input,init) => {
  const started=performance.now();
  const response=await originalFetch(input,init);
  if(String(input).endsWith('/completion')) {
    const raw=await response.clone().json() as Record<string,unknown>;
    const body=JSON.parse(String(init?.body));
    captures.push({wallMs:performance.now()-started,status:response.status,promptBytes:Buffer.byteLength(body.prompt),raw:{content:raw.content,timings:raw.timings,stop_type:raw.stop_type,stopped_limit:raw.stopped_limit}});
  }
  return response;
};
const began=performance.now();
try {
  const result=await runInterviewTurn(sameState,badge,base);
  const state=sameState.getState();
  const entry=state.statements?.arthur?.at(-1);
  row={...row,status:'committed',result,entry,tips:state.tips??[],signed:state.signed??[]};
} catch(error) {
  row={...row,status:'failed',error:String(error),stateUnchanged:JSON.stringify(before)===JSON.stringify(sameState.getState())};
}
row.wallMs=performance.now()-began;
row.captures=captures;
globalThis.fetch=originalFetch;
const output={method:'Deterministic recovery of exact earlier rejected formal completion, then separate one-call real Minico rerun of badge question on exact earlier successful prior entries. No additional inference for replays; production unseeded sampling. Old first-stage 3/4 remains unchanged.',wasmHash:hash,recovered,row};
await writeFile(process.argv[2]??'docs/refactor/overnight/narrative-integrity/badge-rerun.json',JSON.stringify(output,null,2));
console.log(JSON.stringify(output));
