import { AgentPermanentError, AgentRetryableError, retryDelay } from "./retry";

export const RUE_MODEL = "claude-sonnet-5-5";
export type ClaudeBlock =
  | { type: "text"; text: string }
  | { type: "image" | "document"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "thinking"; thinking: string; signature: string }
  | { type: "redacted_thinking"; data: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string };
export type ClaudeMessage = { role: "user" | "assistant"; content: string | ClaudeBlock[] };
type ClaudeRequest = {
  system: string;
  messages: ClaudeMessage[];
  max_tokens: number;
  tools?: { name: string; description: string; input_schema: object }[];
  tool_choice?: { type: "auto"; disable_parallel_tool_use?: boolean };
  output_config?: { format: { type: "json_schema"; schema: object } };
};

export function claudeText(blocks: ClaudeBlock[]) {
  return blocks.flatMap(block => block.type === "text" ? [block.text] : []).join("\n").trim();
}

export async function requestClaude(body: ClaudeRequest, timeoutMs: number, attempts = 1) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AgentPermanentError("Rue's AI provider is not configured.");
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 0; ; attempt++) {
    let failure: AgentRetryableError;
    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
        signal: AbortSignal.timeout(Math.max(1, Math.min(65_000, deadline - Date.now()))),
        body: JSON.stringify({ model: RUE_MODEL, thinking: { type: "between_tools" }, ...body }),
      });
      if (response.ok) {
        const result = await response.json() as { content?: ClaudeBlock[]; stop_reason?: string };
        if (result.stop_reason === "refusal") throw new AgentPermanentError("Rue could not safely complete this request.");
        if (Array.isArray(result.content) && result.content.length && result.stop_reason !== "max_tokens") return result.content;
        failure = new AgentRetryableError("Rue received an incomplete AI response.", 2000);
      } else {
        if (response.status !== 408 && response.status !== 429 && response.status < 500) {
          throw new AgentPermanentError(`Rue's AI provider rejected the request (${response.status}).`);
        }
        failure = new AgentRetryableError("Rue's AI provider is temporarily busy.", retryDelay(response.headers.get("retry-after")));
      }
    } catch (error) {
      if (error instanceof AgentPermanentError) throw error;
      failure = new AgentRetryableError("Rue's AI provider is taking longer than usual.", 2000);
    }
    if (attempt + 1 >= attempts || Date.now() + failure.retryAfterMs + 5000 >= deadline) throw failure;
    await new Promise(resolve => setTimeout(resolve, failure.retryAfterMs));
  }
}
