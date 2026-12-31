import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SimulationSession } from "@/types/domain";
import { isSessionId, nextVersion, VersionConflictError, type SessionStore } from "./store";

/** Local development only: one JSON file per session, for a single process. */
export class FileStore implements SessionStore {
  readonly name = "local files";
  /** Serializes writes so a version check and its write cannot interleave. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly directory: string) {}

  private file(id: string) {
    if (!isSessionId(id)) throw new Error("Invalid session id");
    return path.join(/* turbopackIgnore: true */ this.directory, `${id}.json`);
  }

  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }

  private async write(session: SimulationSession) {
    await mkdir(this.directory, { recursive: true });
    const target = this.file(session.id);
    const temporary = `${target}.${crypto.randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(session));
    await rename(temporary, target);
  }

  create(session: SimulationSession) {
    return this.exclusive(async () => {
      if (await this.load(session.id)) throw new VersionConflictError();
      await this.write(session);
    });
  }

  async load(id: string): Promise<SimulationSession | null> {
    try {
      return JSON.parse(await readFile(this.file(id), "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  save(session: SimulationSession) {
    return this.exclusive(async () => {
      if ((await this.load(session.id))?.version !== session.version)
        throw new VersionConflictError();
      const saved = nextVersion(session);
      await this.write(saved);
      return saved;
    });
  }
}
