import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateTestimony, witnessCommit } from '@/lib/minico-client';
import type { EngineInterviewContext, InterviewCommand } from '@/types/game';

interface CapturedRequest {
  url: string;
  body: {
    prompt: string;
    temperature: number;
    seed?: number;
    top_p?: number;
    repeat_penalty?: number;
    presence_penalty?: number;
    frequency_penalty?: number;
    cache_prompt: boolean;
    json_schema: {
      properties: {
        option: { enum: string[] };
        answer?: { maxLength: number };
      };
    };
  };
}

const baseCtx: EngineInterviewContext = {
  witness: 'Arthur Bell',
  brief: 'Guard',
  mode: 'ask',
  stance: 'press',
  existing: [],
  board: {},
  slots: {},
  evidence: [],
  question: 'Hello',
  recent_dialogue: [],
  options: [
    { id: 'statement', description: 'Neutral reply' },
    { id: 'hold-line', description: 'Concede duty sheet omitted exit' },
  ],
};

const cmd: InterviewCommand = {
  mode: 'ask',
  id: 'arthur',
  stance: 'press',
  show: [],
  question: 'Hello',
  slot: '',
};

describe('minico-client', () => {
  let captured: CapturedRequest[] = [];
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    captured = [];
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as CapturedRequest['body'];
      captured.push({ url: String(url), body });
      return new Response(
        JSON.stringify({
          content: JSON.stringify({
            option: body.json_schema.properties.option.enum[0],
            placements: {},
            answer: '"Evening. Quiet shift so far."',
          }),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('guards greetings and small talk to statement with spoken sampling and trimmed quotes', async () => {
    const hello = await generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' });
    expect(hello.option).toBe('statement');
    expect(hello.answer).toBe('Evening. Quiet shift so far.');

    const req = captured.at(-1)!.body;
    expect(req.json_schema.properties.option.enum).toEqual(['statement']);
    expect(req.temperature).toBe(0.72);
    expect(req.top_p).toBe(0.9);
    expect(req.repeat_penalty).toBe(1.18);
    expect(req.presence_penalty).toBe(0.35);
    expect(req.frequency_penalty).toBe(0.25);
    expect(req.cache_prompt).toBe(false);
    expect(req.json_schema.properties.answer?.maxLength).toBe(260);
    expect(req.prompt).not.toContain('Already committed on record:');
    expect(req.prompt).not.toContain('Exhibits Mara placed on the desk:');

    await generateTestimony({ ...baseCtx, question: 'What you doing?' }, { baseUrl: 'http://127.0.0.1:8080' });
    expect(captured.at(-1)!.body.json_schema.properties.option.enum).toEqual(['statement']);
  });

  it('unlocks concession tactics on substantive investigative questions', async () => {
    await generateTestimony(
      { ...baseCtx, question: 'Why was the buzzer held during your exit?' },
      { baseUrl: 'http://127.0.0.1:8080' },
    );
    expect(captured.at(-1)!.body.json_schema.properties.option.enum).toEqual(['statement', 'hold-line']);
  });

  it('uses deterministic sampling for non-spoken tactic modes', async () => {
    await generateTestimony(
      { ...baseCtx, mode: 'question', question: '' },
      { baseUrl: 'http://127.0.0.1:8080' },
    );
    const req = captured.at(-1)!.body;
    expect(req.temperature).toBe(0);
    expect(req.seed).toBe(42);
    expect(req.cache_prompt).toBe(true);
  });

  it('filters unrevealed entity disclosures in witnessCommit', () => {
    const blocked = witnessCommit(cmd, baseCtx, {
      option: 'statement',
      placements: {},
      answer: 'June held the switch for me.',
    });
    expect(blocked.answer).toBe('');

    const allowed = witnessCommit(
      cmd,
      { ...baseCtx, evidence: [{ id: 'apprentice-key', title: 'Key', text: 'June signed out key' }] },
      { option: 'statement', placements: {}, answer: 'June held the switch for me.' },
    );
    expect(allowed.answer).toBe('June held the switch for me.');
  });
});
