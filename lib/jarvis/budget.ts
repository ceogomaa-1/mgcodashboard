import { AgentPermanentError } from "./retry";

export type ClaudeUsage = {
  input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  output_tokens?: number;
};

export type RueBudget = { calls: number; usd: number; cachedInputTokens: number };
export class RueBudgetError extends AgentPermanentError {}

const MAX_JOB_CALLS = 64;
const MAX_JOB_ESTIMATED_USD = 2;

export function requireBudget(budget: RueBudget, reserveCalls = 1) {
  if (budget.calls + reserveCalls > MAX_JOB_CALLS || budget.usd >= MAX_JOB_ESTIMATED_USD) {
    throw new RueBudgetError("This update reached its processing limit. Please split it into smaller changes.");
  }
}

export function recordUsage(budget: RueBudget, usage: ClaudeUsage) {
  const cached = usage.cache_read_input_tokens || 0;
  // Sonnet 5.5 list rates per million tokens, including five-minute cache writes.
  budget.usd += ((usage.input_tokens || 0) * 2 + (usage.cache_creation_input_tokens || 0) * 2.5 + cached * 0.1 + (usage.output_tokens || 0) * 10) / 1_000_000;
  budget.cachedInputTokens += cached;
}
