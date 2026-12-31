import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { StreamMessage } from "@/types/stream";

vi.mock("next/server", () => ({ after: () => {} }));
beforeAll(() => {
  vi.spyOn(process, "cwd").mockReturnValue(mkdtempSync(path.join(tmpdir(), "chaosoffice-")));
  for (const name of ["GEMINI_API_KEY", "OLLAMA_MODEL"]) vi.stubEnv(name, "");
});

let address = 0;
const post = async (body: unknown, ip = `10.0.0.${(address += 1)}`) => {
  const { POST } = await import("@/app/api/runs/route");
  return POST(
    new Request("http://localhost/api/runs", {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
};
const load = async (id: string) => {
  const { GET } = await import("@/app/api/sessions/[id]/route");
  return GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });
};

describe("POST /api/runs", () => {
  it("streams a complete run and saves what it streamed", async () => {
    const response = await post({ strategy: "rules", disruptions: ["duplicate_transaction"] });
    expect(response.status).toBe(200);
    const messages = (await response.text()).trim().split("\n").map((l) => JSON.parse(l) as StreamMessage);
    const first = messages[0];
    if (first.kind !== "session") throw new Error("The session must come first");
    expect(messages.at(-1)).toEqual({ kind: "done", saved: true });

    const events = messages.flatMap((m) => (m.kind === "event" ? [m.event] : []));
    const saved = await (await load(first.session.id)).json();
    expect(saved.runs[0].events).toEqual(events);
    expect(saved.runs[0].outcome).toBe("recovered");
  });

  it("finishes the run and says so when storage is down", async () => {
    const { FileStore } = await import("@/lib/state/file-store");
    const create = vi.spyOn(FileStore.prototype, "create").mockRejectedValueOnce(new Error("quota"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const text = await (await post({ strategy: "rules", disruptions: ["duplicate_transaction"] })).text();
    expect(text).toContain("\"outcome\":\"recovered\"");
    expect(JSON.parse(text.trim().split("\n").at(-1)!)).toEqual({ kind: "done", saved: false });
    create.mockRestore();
    log.mockRestore();
  });

  it.each([
    ["broken JSON", "{", 400],
    ["no disruption", { strategy: "rules", disruptions: [] }, 400],
    ["an unknown disruption", { strategy: "rules", disruptions: ["rm -rf"] }, 400],
    ["an unknown strategy", { strategy: "hack", disruptions: ["budget_cut"] }, 400],
    ["extra fields", { strategy: "rules", disruptions: ["budget_cut"], limits: { maxTokens: 1e9 } }, 400],
    ["an oversized body", { strategy: "rules", custom: "x".repeat(5000) }, 413],
  ])("rejects %s", async (_, body, status) => {
    expect((await post(body)).status).toBe(status);
  });

  it("refuses to pretend when no AI model is connected", async () => {
    const response = await post({ strategy: "team", disruptions: ["budget_cut"] });
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain("No AI model");
  });

  it("refuses requests sent by another site", async () => {
    const { POST } = await import("@/app/api/runs/route");
    const response = await POST(
      new Request("http://localhost/api/runs", {
        method: "POST",
        headers: { "sec-fetch-site": "cross-site" },
        body: JSON.stringify({ strategy: "rules", disruptions: ["budget_cut"] }),
      }),
    );
    expect(response.status).toBe(403);
  });

  it("limits how often one address can start runs", async () => {
    const statuses = [];
    for (let i = 0; i < 13; i += 1) statuses.push((await post("{", "10.9.9.9")).status);
    expect(statuses.at(-2)).toBe(400);
    expect(statuses.at(-1)).toBe(429);
  });

  it("lets only a few AI runs share the free quota at once, and keeps fixed rules open", async () => {
    vi.stubEnv("OLLAMA_MODEL", "m");
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    try {
      const ask = (strategy: string) => post({ strategy, disruptions: ["budget_cut"] });
      const statuses = await Promise.all([1, 2, 3, 4].map(() => ask("team").then((r) => r.status)));
      expect(statuses.sort()).toEqual([200, 200, 200, 429]);
      expect((await ask("rules")).status).toBe(200);
    } finally {
      vi.unstubAllGlobals();
      vi.stubEnv("OLLAMA_MODEL", "");
    }
  });
});

describe("GET /api/sessions/[id]", () => {
  it.each(["../../package.json", "abc", crypto.randomUUID()])("answers 404 for %s", async (id) => {
    expect((await load(id)).status).toBe(404);
  });
});
