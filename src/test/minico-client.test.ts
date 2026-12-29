import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_QUESTIONS } from '@/lib/constants';
import { checkMinicoHealth, generateTestimony, isMinicoConnectivityError, MinicoError, runInterviewTurn, witnessCommit } from '@/lib/minico-client';
import { BloodValidationError, type BloodEngine } from '@/lib/blood-engine';
import type { EngineInterviewContext, InterviewCommand, SlotId } from '@/types/game';

const BASE_URL = 'http://127.0.0.1:8080';

interface CapturedRequest {
  url: string;
  body: {
    prompt: string;
    n_predict: number;
    temperature: number;
    seed?: number;
    top_p?: number;
    min_p?: number;
    repeat_penalty?: number;
    presence_penalty?: number;
    frequency_penalty?: number;
    cache_prompt: boolean;
    json_schema: {
      properties: {
        option: { enum: string[] };
        placements: {
          properties?: Record<string, unknown>;
          required?: string[];
          anyOf?: Array<{ required: string[] }>;
        };
        answer?: { maxLength: number };
      };
    };
  };
}

const ALL_SLOTS: Record<SlotId, string[]> = {
  '1842-arthur': ['desk', 'door', 'alley', 'unknown'],
  '1842-carton': ['van', 'tailgate', 'threshold', 'inside', 'unknown'],
  '1842-operator': ['inactive', 'Arthur', 'another person', 'unknown'],
  '1844-arthur': ['desk', 'panel', 'threshold', 'alley', 'unknown'],
  '1844-carton': ['van', 'tailgate', 'threshold', 'inside', 'unknown'],
  '1844-operator': ['Arthur', 'another person', 'inactive', 'unknown'],
  '1846-arthur': ['desk', 'threshold', 'alley', 'inside', 'unknown'],
  '1846-carton': ['van', 'tailgate', 'threshold', 'inside', 'unknown'],
  '1846-operator': ['inactive', 'Arthur', 'another person', 'unknown'],
};

const baseCtx: EngineInterviewContext = {
  witness: 'Arthur Bell',
  brief: 'My hands hurt and I am up for renewal.',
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
    { id: 'hold-line', description: 'Maintain original signed duty-sheet account' },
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
  let nextReply: (body: CapturedRequest['body']) => unknown;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    captured = [];
    nextReply = (body) => ({
      option: body.json_schema.properties.option.enum[0],
      placements: {},
      answer: '"Evening. Quiet shift so far."',
    });
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as CapturedRequest['body'];
      captured.push({ url: String(url), body });
      return new Response(JSON.stringify({ content: JSON.stringify(nextReply(body)) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('guards greetings and social questions to statement only', async () => {
    const social = [
      'Hello',
      'Good morning',
      'Hello June',
      'What you doing?',
      'Who are you?',
      'Can you help?',
      'What time is it?',
    ];

    for (const question of social) {
      await generateTestimony({ ...baseCtx, question }, { baseUrl: BASE_URL });
      const req = captured.at(-1)!.body;
      expect(req.json_schema.properties.option.enum, question).toEqual(['statement']);
      expect(req.json_schema.properties.placements.properties, question).toEqual({});
      expect(req.prompt, question).not.toContain('Maintain original signed duty-sheet account');
    }
  });

  it('keeps greetings isolated even when evidence accumulated in the pass', async () => {
    await generateTestimony(
      {
        ...baseCtx,
        question: 'Hello',
        evidence: [
          { id: 'door', title: 'West door', text: 'Badge #04 out 18:42:00' },
          { id: 'panel', title: 'Panel', text: 'Spring-return button' },
          { id: 'alley', title: 'Alley', text: 'Arthur outside' },
        ],
        slots: ALL_SLOTS,
      },
      { baseUrl: BASE_URL },
    );
    const req = captured.at(-1)!.body;
    expect(req.json_schema.properties.option.enum).toEqual(['statement']);
    expect(req.json_schema.properties.placements.properties).toEqual({});
    expect(req.prompt).not.toContain('Maintain original signed duty-sheet account');
    expect(req.prompt).not.toContain('Shown this pass:');
  });

  it('unlocks concession tactics on all starter questions and substantive timestamps', async () => {
    const allQuestions = [
      ...Object.values(STARTER_QUESTIONS).flat(),
      '18:44?',
      '07:42?',
      'Where were you last night?',
    ];

    for (const question of allQuestions) {
      await generateTestimony({ ...baseCtx, question }, { baseUrl: BASE_URL });
      expect(captured.at(-1)!.body.json_schema.properties.option.enum, question).toEqual([
        'statement',
        'hold-line',
      ]);
    }
  });

  it('uses tuned spoken sampling defaults and allows explicit caller overrides', async () => {
    await generateTestimony(baseCtx, { baseUrl: BASE_URL });
    const req = captured.at(-1)!.body;
    expect(req.temperature).toBe(0.55);
    expect(req.top_p).toBe(0.9);
    expect(req.min_p).toBe(0.05);
    expect(req.repeat_penalty).toBe(1.08);
    expect(req.presence_penalty).toBe(0.1);
    expect(req.frequency_penalty).toBe(0.05);
    expect(req.cache_prompt).toBe(true);
    expect(req.n_predict).toBe(160);
    expect(req.json_schema.properties.answer?.maxLength).toBe(160);

    await generateTestimony(baseCtx, {
      baseUrl: BASE_URL,
      temperature: 0,
      maxTokens: 90,
      cachePrompt: false,
    });
    const overridden = captured.at(-1)!.body;
    expect(overridden.temperature).toBe(0);
    expect(overridden.seed).toBe(42);
    expect(overridden.n_predict).toBe(90);
    expect(overridden.cache_prompt).toBe(false);
  });

  it('keeps ChatML template clean and excludes verbatim briefs from spoken prompts', async () => {
    await generateTestimony(baseCtx, { baseUrl: BASE_URL });
    const { prompt } = captured.at(-1)!.body;
    expect(prompt.match(/Reasoning effort: low/g)).toHaveLength(1);
    expect(prompt.endsWith('<|im_start|>assistant\n<think></think>\n')).toBe(true);
    expect(prompt).not.toContain(baseCtx.brief);
  });

  it('strips trailing attribution tags without damaging normal speech', async () => {
    nextReply = () => ({
      option: 'statement',
      placements: {},
      answer: '"Good morning." I say.',
    });
    const tagged = await generateTestimony(baseCtx, { baseUrl: BASE_URL });
    expect(tagged.answer).toBe('Good morning.');

    nextReply = () => ({
      option: 'statement',
      placements: {},
      answer: 'I say we check the register.',
    });
    const preserved = await generateTestimony(
      { ...baseCtx, question: 'What about the register?' },
      { baseUrl: BASE_URL },
    );
    expect(preserved.answer).toBe('I say we check the register.');
  });

  it('rejects repeated substantive replies regardless of casing or punctuation', async () => {
    nextReply = () => ({
      option: 'statement',
      placements: {},
      answer: 'i was just doing my rounds around here!',
    });
    await expect(
      generateTestimony(
        {
          ...baseCtx,
          question: 'Where were you last night?',
          recent_dialogue: ['Q: Hello\nA: I was just doing my rounds around here.'],
        },
        { baseUrl: BASE_URL },
      ),
    ).rejects.toThrow(/repeated an earlier answer/i);
  });

  it('rejects blank or quote-only spoken answers and clears answer in non-spoken modes', async () => {
    for (const answer of ['', '   ', '""', undefined]) {
      nextReply = () => ({ option: 'statement', placements: {}, answer });
      await expect(
        generateTestimony(baseCtx, { baseUrl: BASE_URL }),
      ).rejects.toThrow(/no usable spoken answer/i);
    }

    nextReply = () => ({ option: 'hold-line', placements: {}, answer: 'Should be ignored' });
    const tactic = await generateTestimony(
      { ...baseCtx, mode: 'question', question: '' },
      { baseUrl: BASE_URL },
    );
    expect(tactic.answer).toBe('');
    expect(captured.at(-1)!.body.temperature).toBe(0);
    expect(captured.at(-1)!.body.seed).toBe(42);
    expect(captured.at(-1)!.body.cache_prompt).toBe(true);
  });

  it('isolates entity disclosures and preserves safe opening sentences', () => {
    const coatRackAllowed = witnessCommit(
      cmd,
      baseCtx,
      { option: 'trace-carton', placements: {}, answer: 'Look behind the coat rack.' },
    );
    expect(coatRackAllowed.answer).toBe('Look behind the coat rack.');

    const urnBlocked = witnessCommit(
      cmd,
      baseCtx,
      { option: 'trace-carton', placements: {}, answer: 'It holds a coffee urn.' },
    );
    expect(urnBlocked.answer).toBe('');

    expect(() => witnessCommit(
      cmd,
      { ...baseCtx, evidence: [{ id: 'program', title: 'Program', text: 'Founding donor tribute' }] },
      { option: 'statement', placements: {}, answer: 'The sponsorship terms matter.' },
    )).toThrow(/unestablished details/i);

    const reyesAllowed = witnessCommit(
      cmd,
      {
        ...baseCtx,
        evidence: [{ id: 'reyes-draft', title: 'Transcript', text: 'Unpaid night cleaners' }],
      },
      { option: 'statement', placements: {}, answer: 'She mentions unpaid night cleaners.' },
    );
    expect(reyesAllowed.answer).toBe('She mentions unpaid night cleaners.');

    const partial = witnessCommit(
      cmd,
      baseCtx,
      { option: 'statement', placements: {}, answer: 'I left the desk. June held the switch.' },
    );
    expect(partial.answer).toBe('I left the desk.');
  });

  it('steers June stance preferences and keeps Sato reply focused on custody', async () => {
    const juneCtx: EngineInterviewContext = {
      ...baseCtx,
      witness: 'June Bell',
      mode: 'question',
      question: '',
      options: [
        { id: 'request-privacy', description: 'Offer private signed correction' },
        { id: 'point-to-runner', description: 'Point to setup runner' },
      ],
    };

    await generateTestimony({ ...juneCtx, stance: 'press' }, { baseUrl: BASE_URL });
    expect(captured.at(-1)!.body.prompt).toContain('Prefer point-to-runner.');

    await generateTestimony(
      { ...juneCtx, stance: 'reassure' },
      { baseUrl: BASE_URL },
    );
    expect(captured.at(-1)!.body.prompt).toContain('Prefer request-privacy.');

    await generateTestimony(
      {
        ...baseCtx,
        witness: 'Mina Sato',
        mode: 'reply',
        stance: 'press',
        question: '',
        options: [
          { id: 'dispute-motive', description: 'Dispute funding threat' },
          { id: 'dispute-custody', description: 'Refer to clerk copy' },
        ],
      },
      { baseUrl: BASE_URL },
    );
    expect(captured.at(-1)!.body.prompt).toContain('Prefer dispute-custody.');
    expect(captured.at(-1)!.body.prompt).not.toContain('Prefer dispute-motive.');
  });

  it('keeps reconstruction branches, confrontation required_slot, and feedback intact', async () => {
    nextReply = () => ({ option: 'statement', placements: Object.fromEntries(Object.keys(ALL_SLOTS).map((slot) => [slot, 'unknown'])) });
    await generateTestimony(
      {
        ...baseCtx,
        mode: 'reconstruct',
        question: '',
        slots: ALL_SLOTS,
        options: [{ id: 'statement', description: 'Fill board' }],
      },
      { baseUrl: BASE_URL },
    );
    const branches = captured.at(-1)!.body.json_schema.properties.placements.anyOf ?? [];
    expect(branches).toHaveLength(2);
    for (const branch of branches) {
      expect(branch.required).toHaveLength(9);
    }

    nextReply = () => ({ option: 'trace-carton', placements: { '1844-carton': 'unknown' } });
    await generateTestimony(
      {
        ...baseCtx,
        mode: 'confront',
        question: '',
        slots: ALL_SLOTS,
        required_slot: '1844-carton',
        feedback: 'Operator and location conflicted.',
        options: [
          { id: 'hold-line', description: 'Hold line' },
          { id: 'trace-carton', description: 'Point to coat rack' },
        ],
      },
      { baseUrl: BASE_URL },
    );
    const confrontReq = captured.at(-1)!.body;
    expect(confrontReq.json_schema.properties.placements.required).toEqual(['1844-carton']);
    expect(confrontReq.prompt).toContain('Prefer trace-carton.');
    expect(confrontReq.prompt).toContain('Correction: Operator and location conflicted.');
  });

  it('rejects unavailable tactics, array placements, and non-string spoken answers', async () => {
    nextReply = () => ({ option: 'bogus', placements: {}, answer: 'Hi.' });
    await expect(
      generateTestimony(baseCtx, { baseUrl: BASE_URL }),
    ).rejects.toThrow(/unavailable tactic/i);

    nextReply = () => ({ option: 'statement', placements: [], answer: 'Hi.' });
    await expect(
      generateTestimony(baseCtx, { baseUrl: BASE_URL }),
    ).rejects.toThrow(/valid answer/i);

    nextReply = () => ({ option: 'statement', placements: {}, answer: 42 });
    await expect(
      generateTestimony(baseCtx, { baseUrl: BASE_URL }),
    ).rejects.toThrow(/valid answer/i);
  });
  it('keeps neutral questions from silently editing a populated board', async () => {
    const ctx = { ...baseCtx, slots: ALL_SLOTS, question: 'Who are you?' };
    await generateTestimony(ctx, { baseUrl: BASE_URL });
    expect(captured.at(-1)!.body.json_schema.properties.placements.properties).toEqual({});
    nextReply = () => ({ option: 'statement', placements: { '1844-carton': 'inside' }, answer: 'I work here.' });
    await expect(generateTestimony(ctx, { baseUrl: BASE_URL })).rejects.toMatchObject({ kind: 'model' });
  });

  it('validates placement values, required slots, JSON roots and answer bounds before commit', async () => {
    const ctx = { ...baseCtx, slots: ALL_SLOTS, question: 'Where were you at 18:44?' };
    nextReply = () => ({ option: 'statement', placements: { '1844-carton': 'moon' }, answer: 'I was there.' });
    await expect(generateTestimony(ctx, { baseUrl: BASE_URL })).rejects.toMatchObject({ kind: 'model' });
    nextReply = () => ({ option: 'statement', placements: { invented: 'desk' }, answer: 'I was there.' });
    await expect(generateTestimony(ctx, { baseUrl: BASE_URL })).rejects.toMatchObject({ kind: 'model' });
    nextReply = () => ({ option: 'statement', placements: {}, answer: 'I was there.' });
    await expect(generateTestimony({ ...ctx, mode: 'reconstruct' }, { baseUrl: BASE_URL })).rejects.toThrow(/invalid placement/i);
    nextReply = () => null;
    await expect(generateTestimony(ctx, { baseUrl: BASE_URL })).rejects.toBeInstanceOf(MinicoError);
    nextReply = () => ({ option: 'statement', placements: {}, answer: 'a'.repeat(161) });
    await expect(generateTestimony(ctx, { baseUrl: BASE_URL })).rejects.toThrow(/overlong answer/i);
  });

  it('uses the engine witness id and structured recent turns instead of display labels and delimiter parsing', async () => {
    const ctx: EngineInterviewContext = {
      ...baseCtx,
      witness: 'Display label changed',
      witness_id: 'june',
      mode: 'question',
      options: [{ id: 'request-privacy', description: 'Offer privacy' }],
      stance: 'reassure',
    };
    await generateTestimony(ctx, { baseUrl: BASE_URL });
    expect(captured.at(-1)!.body.prompt).toContain('Prefer request-privacy.');
    expect(captured.at(-1)!.body.prompt).not.toContain('evening front desk');
    nextReply = () => ({ option: 'statement', placements: {}, answer: 'I told Mara the full story here.' });
    await expect(generateTestimony({
      ...baseCtx,
      question: 'What happened last night?',
      recent_dialogue: ['Q: Misleading\nA: Different answer.'],
      recent_turns: [{ question: 'Earlier', answer: 'I told Mara the full story here.' }],
    }, { baseUrl: BASE_URL })).rejects.toThrow(/repeated an earlier answer/i);
  });
});

describe('Minico transport and interview orchestration', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('uses the documented health JSON contract and a normalized endpoint', async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    expect(await checkMinicoHealth(`${BASE_URL}/v1/`)).toBe(true);
    expect(String(fetcher.mock.calls[0]?.[0])).toBe(`${BASE_URL}/health`);
    fetcher.mockResolvedValueOnce(new Response('<html>SPA</html>', { status: 200 }));
    expect(await checkMinicoHealth(BASE_URL)).toBe(false);
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'loading' }), { status: 200 }));
    expect(await checkMinicoHealth(BASE_URL)).toBe(false);
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Loading model' } }), { status: 503 }));
    expect(await checkMinicoHealth(BASE_URL)).toBe(false);
  });

  it('distinguishes transport outages, other HTTP errors and bad JSON', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    fetcher.mockResolvedValueOnce(new Response('loading', { status: 503 }));
    const unavailable = await generateTestimony(baseCtx, { baseUrl: BASE_URL }).catch((error) => error);
    expect(unavailable).toMatchObject({ kind: 'http', status: 503 });
    expect(isMinicoConnectivityError(unavailable)).toBe(true);
    fetcher.mockResolvedValueOnce(new Response('<!doctype html><html><h1>Unsupported method</h1></html>', { status: 501 }));
    const unsupported = await generateTestimony(baseCtx, { baseUrl: BASE_URL }).catch((error) => error);
    expect(unsupported).toMatchObject({ kind: 'http', status: 501, message: 'Minico is unavailable. No testimony was recorded.' });
    expect(isMinicoConnectivityError(unsupported)).toBe(true);
    fetcher.mockResolvedValueOnce(new Response('limited', { status: 429 }));
    const limited = await generateTestimony(baseCtx, { baseUrl: BASE_URL }).catch((error) => error);
    expect(limited).toMatchObject({ kind: 'http', status: 429 });
    expect(isMinicoConnectivityError(limited)).toBe(false);
    fetcher.mockResolvedValueOnce(new Response('<html>SPA</html>', { status: 200 }));
    const invalid = await generateTestimony(baseCtx, { baseUrl: BASE_URL }).catch((error) => error);
    expect(invalid).toMatchObject({ kind: 'protocol' });
    expect(isMinicoConnectivityError(invalid)).toBe(false);
    fetcher.mockRejectedValueOnce(new TypeError('connection lost'));
    const network = await generateTestimony(baseCtx, { baseUrl: BASE_URL }).catch((error) => error);
    expect(network).toMatchObject({ kind: 'network' });
    expect(isMinicoConnectivityError(network)).toBe(true);
    expect(isMinicoConnectivityError(new Error('An unrelated engine timeout message'))).toBe(false);
    await expect(generateTestimony(baseCtx, { baseUrl: 'not a URL' })).rejects.toMatchObject({ kind: 'protocol' });
  });

  it('cancels requests with a deadline and supports caller cancellation without treating it as offline', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    })));
    const expired = generateTestimony(baseCtx, { baseUrl: BASE_URL, timeoutMs: 20 }).catch((error) => error);
    await vi.advanceTimersByTimeAsync(21);
    expect(await expired).toMatchObject({ kind: 'timeout' });
    const controller = new AbortController();
    const cancelled = generateTestimony(baseCtx, { baseUrl: BASE_URL, signal: controller.signal }).catch((error) => error);
    controller.abort();
    const error = await cancelled;
    expect(error).toMatchObject({ kind: 'aborted' });
    expect(isMinicoConnectivityError(error)).toBe(false);
  });

  it('only retries a typed panel conflict, not an invalid slot or unrelated message', async () => {
    const ctx = { ...baseCtx, question: 'Where were you?' };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ content: JSON.stringify({ option: 'statement', placements: {}, answer: 'I was there.' }) })));
    vi.stubGlobal('fetch', fetcher);
    const commit = vi.fn().mockImplementationOnce(() => { throw new BloodValidationError('Panel conflict', 'panel-conflict'); });
    const engine = { buildContext: vi.fn(() => ctx), commit } as unknown as BloodEngine;
    await runInterviewTurn(engine, cmd, BASE_URL);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(commit).toHaveBeenCalledTimes(2);
    fetcher.mockClear();
    commit.mockClear().mockImplementationOnce(() => { throw new BloodValidationError('invalid slot', 'invalid-placement'); });
    await expect(runInterviewTurn(engine, cmd, BASE_URL)).rejects.toMatchObject({ code: 'invalid-placement' });
    expect(fetcher).toHaveBeenCalledTimes(1);
    fetcher.mockClear();
    commit.mockClear().mockImplementationOnce(() => { throw new Error('impossible combination'); });
    await expect(runInterviewTurn(engine, cmd, BASE_URL)).rejects.toThrow('impossible combination');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not commit a model response after the caller cancelled', async () => {
    let complete!: (value: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { complete = resolve; })));
    const controller = new AbortController();
    const commit = vi.fn();
    const engine = { buildContext: vi.fn(() => baseCtx), commit } as unknown as BloodEngine;
    const pending = runInterviewTurn(engine, cmd, BASE_URL, controller.signal).catch((error) => error);
    controller.abort();
    complete(new Response(JSON.stringify({ content: JSON.stringify({ option: 'statement', placements: {}, answer: 'Hello.' }) })));
    expect(await pending).toMatchObject({ kind: 'aborted' });
    expect(commit).not.toHaveBeenCalled();
  });
});
