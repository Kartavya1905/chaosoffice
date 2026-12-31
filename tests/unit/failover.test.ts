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

it.each(["timeout", "unavailable", "rate_limit"] as const)("moves on after %s, reports who answered and remembers it", async (kind) => {
  const [busy, ready] = [model("busy", kind), model("ready")];
  const provider = new FailoverProvider([busy, ready]);
  expect((await provider.complete(request)).model).toBe("ready");
  await provider.complete(request);
  expect(busy.complete).toHaveBeenCalledTimes(1);
  expect(ready.complete).toHaveBeenCalledTimes(2);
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
