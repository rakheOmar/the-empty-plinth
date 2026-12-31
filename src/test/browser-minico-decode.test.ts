import { describe, expect, it } from 'vitest';
import { decodeTestimony, sample } from '@/lib/browser-minico/decode';
import type { MinicoSampling } from '@/lib/minico-contract';
import type { TestimonySchema } from '@/lib/testimony-policy';

const greedy: MinicoSampling = {
  maxTokens: 64,
  temperature: 0,
  topP: 1,
  minP: 0,
  repeatPenalty: 1,
  presencePenalty: 0,
  frequencyPenalty: 0,
  cachePrompt: false,
};

function charCodec(vocab: string[]) {
  const index = new Map(vocab.map((ch, i) => [ch, i]));
  return {
    encode: (text: string) => {
      const ids: number[] = [];
      for (const ch of text) {
        if (!index.has(ch)) throw Error(`Unknown char: ${ch}`);
        ids.push(index.get(ch)!);
      }
      return { ids };
    },
    decode: (ids: number[]) => ids.map(id => vocab[id]).join(''),
  };
}

describe('browser-minico decode', () => {
  it('picks the argmax token greedily and rejects non-finite logits', () => {
    expect(sample(new Float32Array([0.1, 2.5, 1.2]), greedy)).toBe(1);
    expect(sample(new Float32Array([0.1, 2.5, 1.2]), greedy, [0, 2])).toBe(2);
    expect(() => sample(new Float32Array([NaN, -Infinity]), greedy)).toThrow('invalid scores');
  });

  it('constrains option, placements and spoken answer ending at <|im_end|>', async () => {
    const vocab = Array.from(new Set('{"option":,"placements":answer}statementrefer-clerkab!'.split('')));
    const endToken = vocab.length;
    vocab.push('<|im_end|>');
    const codec = charCodec(vocab);
    const schema: TestimonySchema = {
      type: 'object',
      properties: {
        option: { enum: ['statement', 'refer-clerk'] },
        placements: { type: 'object', properties: {}, required: [], additionalProperties: false },
        answer: { type: 'string', minLength: 1, maxLength: 40 },
      },
      required: ['option', 'placements', 'answer'],
      additionalProperties: false,
    };

    const sequence = ['s', 'a', 'b', '!', '<|im_end|>'].map(ch => vocab.indexOf(ch));
    let cursor = 0;
    const step = async () => {
      const logits = new Float32Array(vocab.length).fill(-10);
      logits[sequence[cursor++] ?? endToken] = 10;
      return logits;
    };

    const raw = await decodeTestimony(codec, step, '', schema, greedy);
    expect(JSON.parse(raw)).toEqual({ option: 'statement', placements: {}, answer: 'ab!' });
  });

  it('supports constrained non-spoken placement variants', async () => {
    const vocab = Array.from(new Set('{"option":,"placements":}reconstruct1844-operatorArthurpaneldesk'.split('')));
    const codec = charCodec(vocab);
    const schema: TestimonySchema = {
      type: 'object',
      properties: {
        option: { enum: ['reconstruct'] },
        placements: {
          anyOf: [
            {
              type: 'object',
              properties: { '1844-operator': { enum: ['Arthur'] } },
              required: ['1844-operator'],
              additionalProperties: false,
            },
          ],
        },
      },
      required: ['option', 'placements'],
      additionalProperties: false,
    };

    const step = async () => new Float32Array(vocab.length);
    const raw = await decodeTestimony(codec, step, '', schema, greedy);
    expect(JSON.parse(raw)).toEqual({
      option: 'reconstruct',
      placements: { '1844-operator': 'Arthur' },
    });
  });
});
