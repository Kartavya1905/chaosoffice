import path from "node:path";
import type { AppEnv } from "@/lib/validation/env";
import { BlobStore } from "./blob-store";
import { FileStore } from "./file-store";
import { MemoryStore } from "./memory-store";
import type { SessionStore } from "./store";
import { SupabaseStore } from "./supabase-store";

let store: SessionStore | undefined;

/**
 * Supabase, then Vercel Blob, then local files. On a host without a durable
 * disk and without either service, sessions live in memory and health says so.
 */
export function getStore(env: AppEnv): SessionStore {
  store ??=
    env.SUPABASE_URL && env.SUPABASE_SECRET_KEY
      ? new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY)
      : env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN
        ? new BlobStore()
        : env.VERCEL
          ? new MemoryStore()
          : new FileStore(path.join(process.cwd(), ".data", "sessions"));
  return store;
}
