export type ModelErrorKind =
  | "rate_limit"
  /** The free allowance for the day is used up. */
  | "quota"
  | "timeout"
  | "auth"
  /** The model does not exist or cannot take this kind of request. */
  | "config"
  | "unavailable"
  | "invalid_output";

export class ModelError extends Error {
  constructor(
    readonly kind: ModelErrorKind,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

export interface ModelRequest {
  system: string;
  user: string;
  schemaName: string;
  /** JSON Schema the reply must follow. */
  schema: Record<string, unknown>;
  timeoutMs: number;
}

export interface SkippedModel {
  model: string;
  reason: string;
}

export interface ModelReply {
  text: string;
  tokens: number;
  /** The model that answered, when several could have. */
  model?: string;
  /** Models that were asked first and did not answer. */
  skipped?: SkippedModel[];
}

export interface ModelProvider {
  /** Shown to people, for example "gemini-3.5-flash". */
  readonly model: string;
  complete(request: ModelRequest): Promise<ModelReply>;
}
