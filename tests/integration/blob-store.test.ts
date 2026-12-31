import { beforeEach, expect, it, vi } from "vitest";
import { BlobStore } from "@/lib/state/blob-store";
import { VersionConflictError } from "@/lib/state/store";
import { makeSession } from "../helpers";

/** Behaves like the live service: strong ETags on write, weak ones on compressed reads. */
const files = vi.hoisted(() => new Map<string, { body: string; etag: string }>());
vi.mock("@vercel/blob", () => {
  class BlobPreconditionFailedError extends Error {}
  let writes = 0;
  return {
    BlobPreconditionFailedError,
    get: async (path: string) => {
      const file = files.get(path);
      return file && { statusCode: 200, stream: new Response(file.body).body, blob: { etag: `W/${file.etag}` } };
    },
    put: async (path: string, body: string, options: { ifMatch?: string }) => {
      if (options.ifMatch && files.get(path)?.etag !== options.ifMatch) throw new BlobPreconditionFailedError();
      files.set(path, { body, etag: `"${(writes += 1)}"` });
    },
  };
});
beforeEach(() => files.clear());

it("saves twice in a row and reads back the latest version", async () => {
  const store = new BlobStore();
  const { session } = makeSession(["budget_cut"]);
  await store.create(session);
  const second = await store.save(session);
  const third = await store.save(second);
  expect((await store.load(session.id))?.version).toBe(third.version);
});

it("refuses to overwrite a newer version", async () => {
  const store = new BlobStore();
  const { session } = makeSession(["budget_cut"]);
  await store.create(session);
  await store.save(session);
  await expect(store.save(session)).rejects.toBeInstanceOf(VersionConflictError);
});
