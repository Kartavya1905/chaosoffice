import type { SimulationSession } from "@/types/domain";
import { nextVersion, VersionConflictError, type SessionStore } from "./store";

/** Supabase over its REST API. The version filter makes each update conditional. */
export class SupabaseStore implements SessionStore {
  readonly name = "supabase";

  constructor(
    private readonly url: string,
    private readonly key: string,
  ) {}

  private async request(query: string, init: RequestInit = {}) {
    const response = await fetch(`${this.url.replace(/\/$/, "")}/rest/v1/simulation_sessions${query}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        apikey: this.key,
        // Legacy service_role keys are JWTs and also go in Authorization.
        ...(this.key.startsWith("sb_") ? {} : { Authorization: `Bearer ${this.key}` }),
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
    });
    if (response.status === 409) throw new VersionConflictError();
    if (!response.ok) throw new Error(`Supabase answered ${response.status}`);
    return (await response.json()) as { document: SimulationSession }[];
  }

  async create(session: SimulationSession) {
    await this.request("", {
      method: "POST",
      body: JSON.stringify({ id: session.id, version: session.version, document: session }),
    });
  }

  async load(id: string) {
    const rows = await this.request(`?id=eq.${encodeURIComponent(id)}&select=document`);
    return rows[0]?.document ?? null;
  }

  async save(session: SimulationSession) {
    const saved = nextVersion(session);
    const rows = await this.request(
      `?id=eq.${encodeURIComponent(session.id)}&version=eq.${session.version}&select=document`,
      {
        method: "PATCH",
        body: JSON.stringify({ version: saved.version, document: saved, updated_at: saved.updatedAt }),
      },
    );
    if (rows.length === 0) throw new VersionConflictError();
    return saved;
  }
}
