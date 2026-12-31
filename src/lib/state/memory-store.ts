import type { SimulationSession } from "@/types/domain";
import { nextVersion, VersionConflictError, type SessionStore } from "./store";

/** For tests and benchmarks. */
export class MemoryStore implements SessionStore {
  readonly name = "memory";
  private readonly sessions = new Map<string, SimulationSession>();

  async create(session: SimulationSession) {
    if (this.sessions.has(session.id)) throw new VersionConflictError();
    this.sessions.set(session.id, structuredClone(session));
  }

  async load(id: string) {
    const session = this.sessions.get(id);
    return session ? structuredClone(session) : null;
  }

  async save(session: SimulationSession) {
    if (this.sessions.get(session.id)?.version !== session.version)
      throw new VersionConflictError();
    const saved = nextVersion(session);
    this.sessions.set(session.id, structuredClone(saved));
    return saved;
  }
}
