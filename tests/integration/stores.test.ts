import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FileStore } from "@/lib/state/file-store";
import { MemoryStore } from "@/lib/state/memory-store";
import { SupabaseStore } from "@/lib/state/supabase-store";
import { VersionConflictError, type SessionStore } from "@/lib/state/store";
import { makeSession } from "../helpers";

afterEach(() => vi.unstubAllGlobals());

const stores: [string, () => Promise<SessionStore>][] = [
  ["memory", async () => new MemoryStore()],
  ["file", async () => new FileStore(await mkdtemp(path.join(tmpdir(), "chaosoffice-")))],
];

describe.each(stores)("%s store", (_, make) => {
  it("saves, reloads and advances the version", async () => {
    const store = await make();
    const { session } = makeSession();
    await store.create(session);
    session.state.cashCents = 1;
    expect((await store.save(session)).version).toBe(2);
    expect((await store.load(session.id))!.state.cashCents).toBe(1);
    expect(await store.load(crypto.randomUUID())).toBeNull();
  });

  it("lets only one of two concurrent writers win", async () => {
    const store = await make();
    const { session } = makeSession();
    await store.create(session);
    const results = await Promise.allSettled([store.save(session), store.save(session)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: expect.any(VersionConflictError) });
  });

  it("keeps sessions apart", async () => {
    const store = await make();
    const [a, b] = [makeSession().session, makeSession().session];
    await Promise.all([store.create(a), store.create(b)]);
    a.state.cashCents = 5;
    await store.save(a);
    expect((await store.load(b.id))!.state.cashCents).toBe(82_600);
  });
});

it("the file store refuses ids that could leave its folder", async () => {
  const store = new FileStore(await mkdtemp(path.join(tmpdir(), "chaosoffice-")));
  await expect(store.load("../../secrets")).rejects.toThrow("Invalid session id");
});

describe("Supabase store requests", () => {
  const { session } = makeSession();

  it("makes updates conditional on the version", async () => {
    const fetch = vi.fn(async (...args: [string, RequestInit]) => Response.json(args.length ? [{ document: session }] : []));
    vi.stubGlobal("fetch", fetch);
    await new SupabaseStore("https://x.supabase.co/", "sb_secret_test").save(session);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`https://x.supabase.co/rest/v1/simulation_sessions?id=eq.${session.id}&version=eq.1&select=document`);
    expect(init.method).toBe("PATCH");
  });

  it("reports a conflict when no row matched", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
    await expect(new SupabaseStore("https://x.supabase.co", "k").save(session)).rejects.toBeInstanceOf(VersionConflictError);
  });
});
