import type { Tokenizer } from '@huggingface/tokenizers';
import type { MinicoSampling } from '../minico-contract';
import type { TestimonySchema } from '../testimony-policy';

export function sample(logits: Float32Array, options: MinicoSampling, allowed?: number[]) {
  let best = -1;
  let peak = -Infinity;
  const count = allowed?.length ?? logits.length;
  for (let i = 0; i < count; i++) {
    const id = allowed ? allowed[i] : i;
    if (logits[id] > peak) { peak = logits[id]; best = id; }
  }
  if (best < 0 || !Number.isFinite(peak)) throw Error('Minico returned invalid scores.');
  if (!options.temperature) return best;
  const threshold = peak + options.temperature * Math.log(options.minP);
  const candidates: number[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const id = allowed ? allowed[i] : i;
    if (logits[id] < threshold) continue;
    total += logits[id] = Math.exp((logits[id] - peak) / options.temperature);
    candidates.push(id);
  }
  candidates.sort((a, b) => logits[b] - logits[a]);
  let mass = 0;
  let end = 0;
  while (mass < options.topP * total && end < candidates.length) mass += logits[candidates[end++]];
  let draw = Math.random() * mass;
  for (let i = 0; i < end; i++) if ((draw -= logits[candidates[i]]) <= 0) return candidates[i];
  return best;
}

// Constrain only the JSON grammar. The network chooses the tactic, each
// placement and the spoken text. Blood still validates the completed turn.
export async function decodeTestimony(
  codec: Pick<Tokenizer, 'encode' | 'decode'>,
  step: (tokens: number[]) => Promise<Float32Array>,
  prompt: string, schema: TestimonySchema, sampling: MinicoSampling,
) {
  const encode = (text: string) => codec.encode(text, { add_special_tokens: false }).ids;
  const pending = encode(prompt);
  let budget = sampling.maxTokens;
  const append = (tokens: number[]) => {
    budget -= tokens.length;
    if (budget < 0) throw Error('Minico exhausted its reply budget. Try a shorter question.');
    pending.push(...tokens);
  };
  const literal = (text: string) => append(encode(text));
  const scores = async () => {
    // Limit peak GPU memory during prompt prefill.
    while (pending.length > 256) await step(pending.splice(0, 256));
    return step(pending.splice(0));
  };
  async function choose(strings: string[]) {
    // Include a delimiter in the choices so a value may prefix another.
    let paths = strings.map(text => ({ text, ids: encode(text) }));
    for (let pos = 0; paths.length > 1; pos++) {
      const allowed = Array.from(new Set(paths.map(path => path.ids[pos])));
      if (allowed.some(id => id === undefined)) throw Error('Ambiguous Minico choices.');
      const id = allowed.length === 1 ? allowed[0] : sample(await scores(), sampling, allowed);
      append([id]);
      paths = paths.filter(path => path.ids[pos] === id);
      if (paths.length === 1) {
        append(paths[0].ids.slice(pos + 1));
        return paths[0].text;
      }
    }
    if (!paths.length) throw Error('No legal Minico choices.');
    append(paths[0].ids);
    return paths[0].text;
  }
  const quoted = async (values: string[]) => (await choose(values.map(value => value + '"'))).slice(0, -1);
  const { option, placements, answer } = schema.properties;
  literal('{"option":"');
  const tactic = await quoted(option.enum);
  literal(',"placements":{');
  let variants = 'anyOf' in placements ? placements.anyOf : [placements];
  const changes: Record<string, string> = {};
  for (;;) {
    const keys = [...new Set(variants.flatMap(v => Object.keys(v.properties)))].filter(key => !(key in changes));
    const complete = variants.some(v => v.required.every(k => k in changes));
    const first = !Object.keys(changes).length;
    if (!keys.length && complete) { literal('}'); break; }
    const opening = first ? '"' : ',"';
    if (complete) {
      if (await choose(['}', opening]) === '}') break;
    } else literal(opening);
    const key = await quoted(keys);
    const values = [...new Set(variants.flatMap(v => v.properties[key]?.enum ?? []))];
    literal(':"');
    const selected = await quoted(values);
    changes[key] = selected;
    variants = variants.filter(v => v.properties[key]?.enum.includes(selected));
  }

  const result = { option: tactic, placements: changes };
  if (!answer) return JSON.stringify(result);
  literal(',"answer":"');
  const ids: number[] = [];
  const occurrences = new Map<number, number>();
  while (budget > 0) {
    const logits = await scores();
    for (const [id, count] of occurrences) {
      logits[id] = (logits[id] < 0 ? logits[id] * sampling.repeatPenalty : logits[id] / sampling.repeatPenalty)
        - sampling.presencePenalty - sampling.frequencyPenalty * count;
    }
    const id = sample(logits, sampling);
    ids.push(id);
    const text = codec.decode(ids, { clean_up_tokenization_spaces: false });
    const end = text.search(/["\n\r]|<\|im_end\|>/);
    if (end !== -1) return JSON.stringify({ ...result, answer: text.slice(0, end) });
    if ([...text].length > answer.maxLength) break;
    occurrences.set(id, (occurrences.get(id) ?? 0) + 1);
    append([id]);
  }
  throw Error('Minico did not finish its answer. Try a shorter question.');
}
