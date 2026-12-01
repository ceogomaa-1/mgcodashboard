// Provider failures must never discard an otherwise valid editing session.
export class AgentRetryableError extends Error {
  constructor(message: string, public retryAfterMs = 15_000) { super(message); }
}
export class AgentPermanentError extends Error {}

export function retryDelay(header: string | null, now = Date.now()) {
  if (!header) return 15_000;
  const seconds = Number(header);
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now;
  return Number.isFinite(delay) ? Math.max(1000, Math.min(delay, 120_000)) : 15_000;
}
