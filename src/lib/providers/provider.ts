export type ModelErrorKind =
  | "rate_limit"
  | "timeout"
  | "auth"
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

export interface ModelReply {
  text: string;
  tokens: number;
  /** The model that answered, when several could have. */
  model?: string;
}

export interface ModelProvider {
  /** Shown to people, for example "gemini-3.5-flash". */
  readonly model: string;
  complete(request: ModelRequest): Promise<ModelReply>;
}
