import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createBloodEngine } from '../../../../src/lib/blood-engine';
import { checkMinicoHealth, runInterviewTurn } from '../../../../src/lib/minico-client';
import { prepareTestimony } from '../../../../src/lib/testimony-policy';
import type { InterviewCommand } from '../../../../src/types/game';

const wasm = await readFile('engine/build/engine.wasm');
const hash = createHash('sha256').update(wasm).digest('hex');
const expected = process.env.EXPECTED_BLOOD_WASM_HASH;
if (expected && hash !== expected) throw Error('Unexpected Blood WASM digest: ' + hash);
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () => new Response(wasm)) as typeof fetch;
const engine = await createBloodEngine();
globalThis.fetch = originalFetch;
const base = process.env.MINICO_URL ?? 'http://127.0.0.1:8080';
if (!await checkMinicoHealth(base)) throw Error('Actual Minico is unavailable');
const resultPath = process.argv[2] ?? 'docs/refactor/overnight/narrative-integrity/live-rerun.json';
const captures: Array<Record<string, unknown>> = [];
globalThis.fetch = async (input, init) => {
  const began = performance.now();
  const res = await originalFetch(input, init);
  if (String(input).endsWith('/completion')) {
    const raw = await res.clone().json() as Record<string,unknown>;
    const body = JSON.parse(String(init?.body)) as { prompt: string; json_schema: object };
    captures.push({
      wallMs: performance.now()-began, status:res.status, promptBytes:Buffer.byteLength(body.prompt),
      promptHash:createHash('sha256').update(body.prompt).digest('hex'),
      schemaHash:createHash('sha256').update(JSON.stringify(body.json_schema)).digest('hex'),
      raw: { content:raw.content, timings:raw.timings, stop_type:raw.stop_type, stopped_limit:raw.stopped_limit },
    });
  }
  return res;
};
const shown = ['overnight','door','duty'];
const question = (text: string, show: string[] = []): InterviewCommand => ({
  mode:'ask',id:'arthur',stance:'press',question:text,show,slot:'',
});
const tasks = [
  { id:'shift',cmd:question('Tell me about your shift.') },
  { id:'follow-up',cmd:question('What happened?') },
  { id:'sheet-vs-log',cmd:question('How do the west door entries fit your signed duty sheet?', shown) },
  { id:'badge',cmd:question('Can you account for the badge entries at 18:42 and 18:46?', shown) },
];
const rows: Array<Record<string,unknown>> = [];
for (const {id,cmd} of tasks) {
  if(id==='sheet-vs-log') engine.search('security');
  const before=structuredClone(engine.getState());
  const ctx=engine.buildContext({mode:cmd.mode,id:cmd.id,cards:cmd.show,stance:cmd.stance,slot:cmd.slot,question:cmd.question});
  const request=prepareTestimony(ctx);
  captures.length=0;
  const began=performance.now();
  let row: Record<string,unknown> = {
    id, question:cmd.question, shown:cmd.show, prior:ctx.recent_turns, available:ctx.options.map(({id})=>id),
    promptHash:createHash('sha256').update(request.prompt).digest('hex'),
  };
  try {
    const result=await runInterviewTurn(engine,cmd,base);
    const next=engine.getState();
    const entry=next.statements?.arthur?.at(-1);
    const count=next.statements?.arthur?.length??0;
    if(count!==(before.statements?.arthur?.length??0)+1) throw Error('Expected exactly one accepted statement');
    if(result.answer!==entry?.answer) throw Error('Visible answer differs from committed answer');
    if(entry?.line && entry.answer!==entry.line) throw Error('Canonical formal line differs from persisted dialogue');
    row={...row, status:'committed', result, entry, tips:next.tips??[], signed:next.signed??[], entryCount:count};
  } catch(err) {
    row={...row,status:'failed',error:String(err),stateUnchanged:JSON.stringify(before)===JSON.stringify(engine.getState())};
  }
  row.wallMs=performance.now()-began;
  row.captures=[...captures];
  rows.push(row);
  console.log(JSON.stringify(row));
  await writeFile(resultPath,JSON.stringify({method:'Four sequential production runInterviewTurn calls on real Minico and Blood, same player text/attachments as earlier blind novice. Direct runtime harness, not browser. Unseeded production sampling; no automatic retries except typed existing panel-conflict behavior.',wasmHash:hash,rows},null,2));
}
globalThis.fetch=originalFetch;
