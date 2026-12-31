import { ModelError, type ModelProvider, type ModelReply, type ModelRequest } from "./provider";

const SWITCHABLE = new Set(["timeout", "unavailable", "rate_limit"]);

/**
 * Free model capacity comes and goes. When one model stalls or refuses, the
 * same request goes to the next, and round again while time remains. Models are
 * asked in list order, but one that just failed waits at the back for a while.
 */
export class FailoverProvider implements ModelProvider {
  readonly model: string;
  private readonly failedAt = new Map<ModelProvider, number>();

  constructor(
    private readonly providers: readonly ModelProvider[],
    private readonly patienceMs = 10_000,
    private readonly restMs = 20_000,
  ) {
    const backups = providers.length - 1;
    this.model = `${providers[0].model} (${backups} backup${backups === 1 ? "" : "s"})`;
  }

  private inOrder() {
    const now = performance.now();
    const resting = (p: ModelProvider) => now - (this.failedAt.get(p) ?? -Infinity) < this.restMs;
    return [...this.providers.filter((p) => !resting(p)), ...this.providers.filter(resting)];
  }

  async complete(request: ModelRequest): Promise<ModelReply> {
    const deadline = performance.now() + request.timeoutMs;
    const order = this.inOrder();
    let failure: ModelError | null = null;
    for (const provider of [...order, ...order]) {
      const left = deadline - performance.now();
      if (failure && left < 1_000) break;
      try {
        const reply = await provider.complete({ ...request, timeoutMs: Math.min(left, this.patienceMs) });
        return { ...reply, model: provider.model };
      } catch (error) {
        if (!(error instanceof ModelError) || !SWITCHABLE.has(error.kind)) throw error;
        this.failedAt.set(provider, performance.now());
        console.warn(`${provider.model}: ${error.message}`);
        failure = error;
      }
    }
    throw new ModelError(failure!.kind, "None of the AI models answered", failure!.retryAfterMs);
  }
}
