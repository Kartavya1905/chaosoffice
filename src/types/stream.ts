import type { BusinessState, ExecutionEvent, SimulationSession } from "./domain";

/** One line of the NDJSON stream sent while a run is in progress. */
export type StreamMessage =
  | { kind: "session"; session: SimulationSession }
  | { kind: "event"; event: ExecutionEvent; state?: BusinessState }
  | { kind: "done"; saved: boolean }
  | { kind: "error"; message: string };
