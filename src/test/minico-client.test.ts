import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_QUESTIONS } from '@/lib/constants';
import { generateTestimony, witnessCommit } from '@/lib/minico-client';
import type { EngineInterviewContext, InterviewCommand, SlotId } from '@/types/game';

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
      await generateTestimony({ ...baseCtx, question }, { baseUrl: 'http://127.0.0.1:8080' });
      const req = captured.at(-1)!.body;
      expect(req.json_schema.properties.option.enum, question).toEqual(['statement']);
      expect(req.json_schema.properties.placements.properties, question).toEqual({});
      expect(req.prompt, question).not.toContain('Concede duty sheet omitted exit');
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
      { baseUrl: 'http://127.0.0.1:8080' },
    );
    const req = captured.at(-1)!.body;
    expect(req.json_schema.properties.option.enum).toEqual(['statement']);
    expect(req.json_schema.properties.placements.properties).toEqual({});
    expect(req.prompt).not.toContain('Concede duty sheet omitted exit');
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
      await generateTestimony({ ...baseCtx, question }, { baseUrl: 'http://127.0.0.1:8080' });
      expect(captured.at(-1)!.body.json_schema.properties.option.enum, question).toEqual([
        'statement',
        'hold-line',
      ]);
    }
  });

  it('uses tuned spoken sampling defaults and allows explicit caller overrides', async () => {
    await generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' });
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
      baseUrl: 'http://127.0.0.1:8080',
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
    await generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' });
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
    const tagged = await generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' });
    expect(tagged.answer).toBe('Good morning.');

    nextReply = () => ({
      option: 'statement',
      placements: {},
      answer: 'I say we check the register.',
    });
    const preserved = await generateTestimony(
      { ...baseCtx, question: 'What about the register?' },
      { baseUrl: 'http://127.0.0.1:8080' },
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
        { baseUrl: 'http://127.0.0.1:8080' },
      ),
    ).rejects.toThrow(/repeated an earlier answer/i);
  });

  it('rejects blank or quote-only spoken answers and clears answer in non-spoken modes', async () => {
    for (const answer of ['', '   ', '""', undefined]) {
      nextReply = () => ({ option: 'statement', placements: {}, answer });
      await expect(
        generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' }),
      ).rejects.toThrow(/no usable spoken answer/i);
    }

    nextReply = () => ({ option: 'hold-line', placements: {}, answer: 'Should be ignored' });
    const tactic = await generateTestimony(
      { ...baseCtx, mode: 'question', question: '' },
      { baseUrl: 'http://127.0.0.1:8080' },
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

    const programBlocked = witnessCommit(
      cmd,
      { ...baseCtx, evidence: [{ id: 'program', title: 'Program', text: 'Founding donor tribute' }] },
      { option: 'statement', placements: {}, answer: 'The sponsorship terms matter.' },
    );
    expect(programBlocked.answer).toBe('');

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

    await generateTestimony({ ...juneCtx, stance: 'press' }, { baseUrl: 'http://127.0.0.1:8080' });
    expect(captured.at(-1)!.body.prompt).toContain('Prefer point-to-runner.');

    await generateTestimony(
      { ...juneCtx, stance: 'reassure' },
      { baseUrl: 'http://127.0.0.1:8080' },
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
      { baseUrl: 'http://127.0.0.1:8080' },
    );
    expect(captured.at(-1)!.body.prompt).toContain('Prefer dispute-custody.');
    expect(captured.at(-1)!.body.prompt).not.toContain('Prefer dispute-motive.');
  });

  it('keeps reconstruction branches, confrontation required_slot, and feedback intact', async () => {
    await generateTestimony(
      {
        ...baseCtx,
        mode: 'reconstruct',
        question: '',
        slots: ALL_SLOTS,
        options: [{ id: 'statement', description: 'Fill board' }],
      },
      { baseUrl: 'http://127.0.0.1:8080' },
    );
    const branches = captured.at(-1)!.body.json_schema.properties.placements.anyOf ?? [];
    expect(branches).toHaveLength(2);
    for (const branch of branches) {
      expect(branch.required).toHaveLength(9);
    }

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
      { baseUrl: 'http://127.0.0.1:8080' },
    );
    const confrontReq = captured.at(-1)!.body;
    expect(confrontReq.json_schema.properties.placements.required).toEqual(['1844-carton']);
    expect(confrontReq.prompt).toContain('Prefer trace-carton.');
    expect(confrontReq.prompt).toContain('Correction: Operator and location conflicted.');
  });

  it('rejects unavailable tactics, array placements, and non-string spoken answers', async () => {
    nextReply = () => ({ option: 'bogus', placements: {}, answer: 'Hi.' });
    await expect(
      generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' }),
    ).rejects.toThrow(/unavailable tactic/i);

    nextReply = () => ({ option: 'statement', placements: [], answer: 'Hi.' });
    await expect(
      generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' }),
    ).rejects.toThrow(/valid answer/i);

    nextReply = () => ({ option: 'statement', placements: {}, answer: 42 });
    await expect(
      generateTestimony(baseCtx, { baseUrl: 'http://127.0.0.1:8080' }),
    ).rejects.toThrow(/valid answer/i);
  });
});
