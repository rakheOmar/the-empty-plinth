import { isRecord, MinicoError, type MinicoOptions, type MinicoSampling } from '@/lib/minico-contract';

type CompletionOptions = MinicoSampling & Pick<MinicoOptions, 'baseUrl' | 'endpoint' | 'timeoutMs' | 'signal'>;
const UNAVAILABLE_HTTP = new Set([401, 403, 404, 405, 501, 502, 503, 504]);

export function defaultMinicoBaseUrl(): string {
  const configured = (import.meta.env.VITE_MINICO_BASE_URL as string | undefined)?.trim() || '/minico';
  try {
    return new URL(configured, typeof location === 'undefined' ? undefined : location.origin).href;
  } catch {
    return configured;
  }
}

function configuredUrl(value: string): URL {
  try {
    return new URL(value);
  } catch (error) {
    throw new MinicoError('protocol', 'The Minico endpoint URL is invalid. Check the API configuration.', undefined, { cause: error });
  }
}

function resolveEndpoint(baseUrl: string, route: 'health' | 'completion'): URL {
  const url = configuredUrl(baseUrl);
  url.pathname = url.pathname.replace(/\/+$/, '').replace(/\/v1$/, '') + `/${route}`;
  return url;
}

export function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new MinicoError('aborted', 'Minico request cancelled.');
}

async function withDeadline<T>(
  timeoutMs: number,
  parent: AbortSignal | undefined,
  request: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  throwIfCancelled(parent);
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  parent?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const result = await request(controller.signal);
    throwIfCancelled(parent);
    if (timedOut) throw new MinicoError('timeout', 'Minico request timed out.');
    return result;
  } catch (error) {
    if (parent?.aborted) throw new MinicoError('aborted', 'Minico request cancelled.', undefined, { cause: error });
    if (timedOut) throw new MinicoError('timeout', 'Minico request timed out.', undefined, { cause: error });
    if (error instanceof MinicoError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new MinicoError('network', `Minico request failed: ${message}`, undefined, { cause: error });
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener('abort', cancel);
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new MinicoError('protocol', 'Minico returned non-JSON data. Check the Minico server or proxy configuration.', undefined, { cause: error });
    }
    throw error;
  }
}

export async function checkMinicoHealth(baseUrl = defaultMinicoBaseUrl(), signal?: AbortSignal): Promise<boolean> {
  try {
    return await withDeadline(3000, signal, async (requestSignal) => {
      const response = await fetch(resolveEndpoint(baseUrl, 'health'), { signal: requestSignal });
      if (!response.ok) return false;
      const health = await readJson(response);
      return isRecord(health) && health.status === 'ok';
    });
  } catch {
    return false;
  }
}

export async function completeMinico(
  prompt: string,
  schema: Record<string, unknown>,
  options: CompletionOptions,
): Promise<string> {
  const endpoint = options.endpoint
    ? configuredUrl(options.endpoint)
    : resolveEndpoint(options.baseUrl ?? defaultMinicoBaseUrl(), 'completion');
  const body: Record<string, unknown> = {
    prompt,
    json_schema: schema,
    stop: ['<|im_end|>'],
    n_predict: options.maxTokens,
    temperature: options.temperature,
    cache_prompt: options.cachePrompt,
  };
  if (options.temperature === 0) {
    body.seed = 42;
  } else {
    body.top_p = options.topP;
    body.min_p = options.minP;
    body.repeat_penalty = options.repeatPenalty;
    body.presence_penalty = options.presencePenalty;
    body.frequency_penalty = options.frequencyPenalty;
  }

  return withDeadline(options.timeoutMs ?? 60000, options.signal, async (signal) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      const message = UNAVAILABLE_HTTP.has(response.status)
        ? 'Minico is unavailable. No testimony was recorded.'
        : response.status === 429
          ? 'Minico is busy. Try this interview action again shortly.'
          : 'Minico could not complete the interview. No testimony was recorded.';
      throw new MinicoError('http', message, response.status);
    }
    const output = await readJson(response);
    if (!isRecord(output)) {
      throw new MinicoError('protocol', 'Minico returned an invalid completion response.');
    }
    if (output.stopped_limit || output.stop_type === 'limit') {
      throw new MinicoError('model', 'Minico exhausted its reply budget. Try the interview action again.');
    }
    if (typeof output.content !== 'string') {
      throw new MinicoError('protocol', 'Minico returned an empty completion.');
    }
    return output.content;
  });
}

export function isMinicoConnectivityError(error: unknown): boolean {
  return error instanceof MinicoError && (
    error.kind === 'network' || error.kind === 'timeout' ||
    (error.kind === 'http' && UNAVAILABLE_HTTP.has(error.status ?? 0))
  );
}
