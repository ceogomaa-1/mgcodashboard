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

export async function agentCompletion(body: unknown, apiKey: string, timeoutMs: number) {
  let response: Response;
  try {
    response = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(Math.max(1, Math.min(timeoutMs, 60_000))),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AgentRetryableError("The AI provider is taking longer than usual. Your progress is saved and Rue will retry.");
  }
  if ([408, 429, 500, 502, 503, 504].includes(response.status)) {
    throw new AgentRetryableError("The AI provider is temporarily busy. Your progress is saved and Rue will retry.", retryDelay(response.headers.get("retry-after")));
  }
  if (!response.ok) throw new AgentPermanentError(`The AI provider rejected the request (${response.status}). Your team can check the account configuration.`);
  return response.json();
}

export async function chatResponse(url: string, init: RequestInit) {
  const deadline = Date.now() + 80_000;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(Math.max(1, Math.min(30_000, deadline - Date.now()))) });
      if (![408, 429, 500, 502, 503, 504].includes(response.status)) return response;
      const delay = retryDelay(response.headers.get("retry-after"));
      if (attempt === 2 || Date.now() + delay + 10_000 > deadline) return response;
      await new Promise(resolve => setTimeout(resolve, delay));
    } catch {
      if (attempt === 2 || Date.now() > deadline - 10_000) throw new Error("Rue could not reach the AI provider. Your message has not been submitted as a website update; please retry.");
    }
  }
  throw new Error("Rue is temporarily unavailable. Please retry.");
}
