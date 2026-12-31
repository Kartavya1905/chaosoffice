import { beforeEach, expect, it, vi } from "vitest";
import { FailoverProvider } from "@/lib/providers/failover";
import { ModelError, type ModelErrorKind, type ModelProvider } from "@/lib/providers/provider";

const request = { system: "s", user: "u", schemaName: "x", schema: {}, timeoutMs: 10_000 };
const model = (name: string, fails?: ModelErrorKind) => ({
  model: name,
  complete: vi.fn<ModelProvider["complete"]>(async () => {
    if (fails) throw new ModelError(fails, "no");
    return { text: "{}", tokens: 1 };
  }),
});
beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));

it.each(["timeout", "unavailable", "rate_limit"] as const)("moves on after %s, reports who answered and lets the busy one rest", async (kind) => {
  const [busy, ready] = [model("busy", kind), model("ready")];
  const provider = new FailoverProvider([busy, ready]);
  expect((await provider.complete(request)).model).toBe("ready");
  await provider.complete(request);
  expect(busy.complete).toHaveBeenCalledTimes(1);
  expect(ready.complete).toHaveBeenCalledTimes(2);
});

it("returns to the first model once it has rested", async () => {
  const [first, second] = [model("first"), model("second")];
  first.complete.mockRejectedValueOnce(new ModelError("timeout", "no"));
  const provider = new FailoverProvider([first, second], 1_000, 0);
  expect((await provider.complete(request)).model).toBe("second");
  expect((await provider.complete(request)).model).toBe("first");
});

it("tries again when the only problem was a brief stall", async () => {
  const [first, second] = [model("first"), model("second", "unavailable")];
  first.complete.mockRejectedValueOnce(new ModelError("timeout", "no"));
  expect((await new FailoverProvider([first, second]).complete(request)).model).toBe("first");
});

it("does not hide a refused key", async () => {
  const backup = model("backup");
  await expect(new FailoverProvider([model("a", "auth"), backup]).complete(request)).rejects.toMatchObject({ kind: "auth" });
  expect(backup.complete).not.toHaveBeenCalled();
});

it("fails once every model has failed", async () => {
  const provider = new FailoverProvider([model("a", "timeout"), model("b", "rate_limit")]);
  await expect(provider.complete(request)).rejects.toMatchObject({ kind: "rate_limit" });
});

it("retires a model that is missing or out of quota, and does not ask it again in the same call", async () => {
  for (const kind of ["config", "quota"] as const) {
    const [gone, busy] = [model("gone", kind), model("busy", "unavailable")];
    const provider = new FailoverProvider([gone, busy], 1_000, 0, 1);
    await expect(provider.complete(request)).rejects.toMatchObject({ kind: "unavailable" });
    expect(gone.complete).toHaveBeenCalledTimes(1);
    expect(busy.complete).toHaveBeenCalledTimes(2);
  }
});

it("names the models that were skipped", async () => {
  const provider = new FailoverProvider([model("a", "unavailable"), model("b")]);
  expect((await provider.complete(request)).skipped).toEqual([{ model: "a", reason: "no" }]);
});
