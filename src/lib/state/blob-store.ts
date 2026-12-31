import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { SimulationSession } from "@/types/domain";
import { isSessionId, nextVersion, VersionConflictError, type SessionStore } from "./store";

/**
 * Private Vercel Blob storage. Each save is conditional on the ETag that was
 * read, so two writers can never overwrite each other. Files expire by themselves.
 */
export class BlobStore implements SessionStore {
  readonly name = "vercel blob";

  private path(id: string) {
    if (!isSessionId(id)) throw new Error("Invalid session id");
    return `sessions/${id}.json`;
  }

  private async read(id: string) {
    const found = await get(this.path(id), { access: "private", useCache: false });
    if (!found || found.statusCode !== 200) return null;
    const session = (await new Response(found.stream).json()) as SimulationSession;
    // Compressed downloads carry a weak ETag (W/"..."), which a conditional write never matches.
    return { session, etag: found.blob.etag.replace(/^W\//, "") };
  }

  private async write(session: SimulationSession, ifMatch?: string) {
    try {
      await put(this.path(session.id), JSON.stringify(session), {
        access: "private",
        contentType: "application/json",
        ...(ifMatch ? { ifMatch, allowOverwrite: true } : {}),
      });
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) throw new VersionConflictError();
      throw error;
    }
  }

  create(session: SimulationSession) {
    return this.write(session);
  }

  async load(id: string) {
    return (await this.read(id))?.session ?? null;
  }

  async save(session: SimulationSession) {
    const current = await this.read(session.id);
    if (current?.session.version !== session.version) throw new VersionConflictError();
    const saved = nextVersion(session);
    await this.write(saved, current.etag);
    return saved;
  }
}
