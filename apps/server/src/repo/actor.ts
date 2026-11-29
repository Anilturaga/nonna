/** Who is writing. Every write records author and (for agent writes) the run id. */
export interface Actor {
  author: "user" | "agent" | "system";
  runId: string | null;
}
export const USER: Actor = { author: "user", runId: null };
export const SYSTEM: Actor = { author: "system", runId: null };
export const agentActor = (runId: string): Actor => ({ author: "agent", runId });

export const nowIso = (): string => new Date().toISOString();

export class NotFoundError extends Error {
  override name = "NotFoundError";
}
export class ValidationFailure extends Error {
  override name = "ValidationFailure";
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
