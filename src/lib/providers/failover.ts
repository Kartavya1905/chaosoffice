import { ModelError, type ModelProvider, type ModelReply, type ModelRequest } from "./provider";

const SWITCHABLE = new Set(["timeout", "unavailable", "rate_limit"]);

/**
 * Free model capacity comes and goes. When one model stalls or refuses, the
 * same request goes to the next. The one that last answered is asked first.
 */
export class FailoverProvider implements ModelProvider {
  readonly model: string;
  private preferred = 0;

  constructor(
    private readonly providers: readonly ModelProvider[],
    private readonly patienceMs = 15_000,
  ) {
    const backups = providers.length - 1;
    this.model = `${providers[0].model} (${backups} backup${backups === 1 ? "" : "s"})`;
  }

  async complete(request: ModelRequest): Promise<ModelReply> {
    const deadline = performance.now() + request.timeoutMs;
    const first = this.preferred;
    let failure: ModelError | null = null;
    for (let i = 0; i < this.providers.length; i += 1) {
      const left = deadline - performance.now();
      if (failure && left < 1_000) break;
      const index = (first + i) % this.providers.length;
      const provider = this.providers[index];
      try {
        const reply = await provider.complete({ ...request, timeoutMs: Math.min(left, this.patienceMs) });
        this.preferred = index;
        return { ...reply, model: provider.model };
      } catch (error) {
        if (!(error instanceof ModelError) || !SWITCHABLE.has(error.kind)) throw error;
        console.warn(`${provider.model}: ${error.message}`);
        failure = error;
      }
    }
    throw new ModelError(failure!.kind, "None of the AI models answered", failure!.retryAfterMs);
  }
}
