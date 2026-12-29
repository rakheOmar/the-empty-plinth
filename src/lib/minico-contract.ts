export interface MinicoOptions {
  baseUrl?: string;
  endpoint?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  minP?: number;
  repeatPenalty?: number;
  presencePenalty?: number;
  frequencyPenalty?: number;
  cachePrompt?: boolean;
}

export type MinicoSampling = Required<Pick<MinicoOptions,
  'maxTokens' | 'temperature' | 'topP' | 'minP' | 'repeatPenalty' | 'presencePenalty' | 'frequencyPenalty' | 'cachePrompt'
>>;

export type MinicoErrorKind = 'network' | 'timeout' | 'aborted' | 'http' | 'protocol' | 'model';

export class MinicoError extends Error {
  constructor(
    public readonly kind: MinicoErrorKind,
    message: string,
    public readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'MinicoError';
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

