import { ModelError, type ModelProvider, type ModelReply, type ModelRequest, type SkippedModel } from "./provider";

/** Worth asking another model. A refused key is not: every model shares it. */
const SWITCHABLE = new Set(["timeout", "unavailable", "rate_limit", "quota", "config"]);
/** Asking the same model again soon cannot help. */
const LASTING = new Set(["quota", "config"]);
const LASTING_REST_MS = 30 * 60_000;
const LONGEST_REST_MS = 5 * 60_000;

/** Spreads retries out, so visitors do not all come back at the same moment. */
export const jitter = (ms: number) => Math.round(ms * (0.75 + Math.random() * 0.5));

/**
 * Free model capacity comes and goes. When one model stalls or refuses, the
 * same request goes to the next, then once more round after a short pause.
 * Models are asked in list order, but one that failed rests first: longer each
 * time in a row, and much longer when its daily quota is gone or it is missing.
 */
export class FailoverProvider implements ModelProvider {
  readonly model: string;
  private readonly rest = new Map<ModelProvider, { until: number; failures: number; lasting: boolean }>();

  constructor(
    private readonly providers: readonly ModelProvider[],
    private readonly patienceMs = 10_000,
    private readonly restMs = 20_000,
    private readonly pauseMs = 700,
  ) {
    const backups = providers.length - 1;
    this.model = `${providers[0].model} (${backups} backup${backups === 1 ? "" : "s"})`;
  }

  private resting(provider: ModelProvider, lastingOnly = false) {
    const rest = this.rest.get(provider);
    return !!rest && rest.until > performance.now() && (!lastingOnly || rest.lasting);
  }

  private noteFailure(provider: ModelProvider, error: ModelError) {
    const failures = (this.rest.get(provider)?.failures ?? 0) + 1;
    const lasting = LASTING.has(error.kind);
    const usual = Math.min(this.restMs * 2 ** (failures - 1), LONGEST_REST_MS);
    const ms = lasting ? LASTING_REST_MS : Math.max(jitter(usual), error.retryAfterMs ?? 0);
    this.rest.set(provider, { until: performance.now() + ms, failures, lasting });
  }

  async complete(request: ModelRequest): Promise<ModelReply> {
    const deadline = performance.now() + request.timeoutMs;
    const order = [...this.providers.filter((p) => !this.resting(p)), ...this.providers.filter((p) => this.resting(p))];
    const skipped: SkippedModel[] = [];
    let failure: ModelError | null = null;

    for (const round of [1, 2]) {
      // If every model is out for long, one is still asked, in case it is back.
      const able = order.filter((p) => !this.resting(p, true));
      const candidates = able.length || round > 1 ? able : order.slice(0, 1);
      if (round > 1 && candidates.length) {
        const pause = jitter(this.pauseMs);
        if (deadline - performance.now() < pause + 1_000) break;
        await new Promise((resolve) => setTimeout(resolve, pause));
      }
      for (const provider of candidates) {
        const left = deadline - performance.now();
        if (failure && left < 1_000) break;
        try {
          const reply = await provider.complete({ ...request, timeoutMs: Math.min(left, this.patienceMs) });
          this.rest.delete(provider);
          return { ...reply, model: provider.model, ...(skipped.length ? { skipped } : {}) };
        } catch (error) {
          if (!(error instanceof ModelError) || !SWITCHABLE.has(error.kind)) throw error;
          this.noteFailure(provider, error);
          console.warn(`${provider.model}: ${error.kind}: ${error.message}`);
          if (!skipped.some((s) => s.model === provider.model)) skipped.push({ model: provider.model, reason: error.message });
          // The most hopeful failure decides whether asking again makes sense.
          if (!failure || !LASTING.has(error.kind)) failure = error;
        }
      }
    }
    const reasons = [...new Set(skipped.map((s) => s.reason))].join("; ");
    throw new ModelError(failure!.kind, `None of the ${this.providers.length} AI models answered (${reasons})`, failure!.retryAfterMs);
  }
}
