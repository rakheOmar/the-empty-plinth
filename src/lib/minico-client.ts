import type { EngineInterviewContext, InterviewCommand, TestimonyModelResult } from '@/types/game';
import { BloodValidationError, type BloodEngine } from '@/lib/blood-engine';
import {
  completeMinico,
  defaultMinicoBaseUrl,
  throwIfCancelled,
} from '@/lib/minico-transport';
import type { MinicoOptions } from '@/lib/minico-contract';
import { prepareTestimony, witnessCommit, type TestimonyRequest } from '@/lib/testimony-policy';

export { checkMinicoHealth, defaultMinicoBaseUrl, isMinicoConnectivityError } from '@/lib/minico-transport';
export { MinicoError, type MinicoOptions } from '@/lib/minico-contract';
export { witnessCommit } from '@/lib/testimony-policy';

type LocalCompletion = (request: TestimonyRequest, signal?: AbortSignal) => Promise<string>;

export async function generateTestimony(
  context: EngineInterviewContext,
  options: MinicoOptions = {},
  local?: LocalCompletion,
): Promise<TestimonyModelResult> {
  const request = prepareTestimony(context);
  if (local) return request.parse(await local(request, options.signal));
  const sampling = request.sampling;
  const output = await completeMinico(request.prompt, request.schema, {
    ...options,
    maxTokens: options.maxTokens ?? sampling.maxTokens,
    temperature: options.temperature ?? sampling.temperature,
    topP: options.topP ?? sampling.topP,
    minP: options.minP ?? sampling.minP,
    repeatPenalty: options.repeatPenalty ?? sampling.repeatPenalty,
    presencePenalty: options.presencePenalty ?? sampling.presencePenalty,
    frequencyPenalty: options.frequencyPenalty ?? sampling.frequencyPenalty,
    cachePrompt: options.cachePrompt ?? sampling.cachePrompt,
  });
  return request.parse(output);
}

export async function runInterviewTurn(
  engine: BloodEngine,
  command: InterviewCommand,
  baseUrl = defaultMinicoBaseUrl(),
  signal?: AbortSignal,
  local?: LocalCompletion,
): Promise<TestimonyModelResult> {
  throwIfCancelled(signal);
  const context = engine.buildContext({
    mode: command.mode,
    id: command.id,
    cards: command.show,
    stance: command.stance,
    slot: command.slot,
    question: command.question,
  });

  const attempt = async (ctx: EngineInterviewContext): Promise<TestimonyModelResult> => {
    const result = await generateTestimony(ctx, { baseUrl, signal }, local);
    throwIfCancelled(signal);
    const commit = witnessCommit(command, ctx, result, { freshGeneration: true });
    const committed = engine.commit(commit);
    const stored = committed?.statements?.[command.id]?.at(-1);
    return { ...result, answer: stored?.answer ?? String(commit.answer ?? '') };
  };

  try {
    return await attempt(context);
  } catch (err) {
    if (!(err instanceof BloodValidationError) || err.code !== 'panel-conflict') throw err;
    return await attempt({
      ...context,
      feedback:
        'The panel operator and Arthur’s location conflicted. If Arthur is the operator, put him at the panel; otherwise choose a different operator.',
    });
  }
}
