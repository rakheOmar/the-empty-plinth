import { createHash } from 'node:crypto';
import { createBloodEngine } from '../../../src/lib/blood-engine.ts';
import { checkMinicoHealth, runInterviewTurn } from '../../../src/lib/minico-client.ts';
import type { InterviewCommand } from '../../../src/types/game.ts';
const base = process.env.MINICO_URL ?? 'http://127.0.0.1:8080';
const wasm = await Bun.file('engine/build/engine.wasm').arrayBuffer();
const fetchNative = globalThis.fetch;
if (!await checkMinicoHealth(base)) throw Error('Minico unavailable');
const rows: unknown[] = [];
for (const shown of process.env.ONLY_DOOR === '1' ? [['door']] : [[], ['door']]) {
  globalThis.fetch = async () => new Response(wasm);
  const engine = await createBloodEngine();
  globalThis.fetch = fetchNative;
  if (shown.length) engine.search('security');
  const command: InterviewCommand = { mode: 'ask', id: 'arthur', stance: 'press', show: shown, question: 'Were you outside?', slot: '' };
  const before = structuredClone(engine.getState());
  const captures: unknown[] = [];
  globalThis.fetch = async (input, init) => {
    const start = performance.now(), response = await fetchNative(input, init);
    if (String(input).endsWith('/completion')) {
      const body = JSON.parse(String(init?.body));
      const actual = await response.clone().json();
      captures.push({ http: response.status, wallMs: performance.now() - start, promptSha256: createHash('sha256').update(body.prompt).digest('hex'), content: actual.content, stop_type: actual.stop_type, timings: actual.timings });
    }
    return response;
  };
  const start = performance.now();
  try {
    const result = await runInterviewTurn(engine, command, base);
    const after = engine.getState();
    if ((after.statements?.arthur?.length ?? 0) !== (before.statements?.arthur?.length ?? 0) + 1) throw Error('Expected exactly one accepted turn');
    rows.push({ shown, question: command.question, status: 'committed', result, accepted: after.statements?.arthur?.at(-1), durationMs: performance.now() - start, captures });
  } catch (error) {
    rows.push({ shown, question: command.question, status: 'rejected', error: String(error), unchanged: JSON.stringify(engine.getState()) === JSON.stringify(before), durationMs: performance.now() - start, captures });
  } finally { globalThis.fetch = fetchNative; }
  console.log(JSON.stringify(rows.at(-1)));
  await Bun.write(process.argv[2], JSON.stringify(rows, null, 2));
}
