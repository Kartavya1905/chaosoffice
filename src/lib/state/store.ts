import type { SimulationSession } from "@/types/domain";

export class VersionConflictError extends Error {
  constructor() {
    super("The session was changed by another request");
  }
}

/**
 * Persistence for whole sessions. `save` writes only if the stored version is
 * still the one that was read, then advances it.
 */
export interface SessionStore {
  readonly name: string;
  create(session: SimulationSession): Promise<void>;
  load(id: string): Promise<SimulationSession | null>;
  save(session: SimulationSession): Promise<SimulationSession>;
}

export const nextVersion = (session: SimulationSession): SimulationSession => ({
  ...session,
  version: session.version + 1,
  updatedAt: new Date().toISOString(),
});

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Ids become file names and URLs, so anything but a UUID is refused. */
export const isSessionId = (id: string) => SESSION_ID.test(id);
