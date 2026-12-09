import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod/v4";

/** Model routing: reasoning-heavy, high-stakes steps on Sonnet; cheap classification on Haiku. */
export const MODELS = {
  reasoning: "claude-sonnet-5-5",
  fast: "claude-haiku-5-5",
} as const;

let _client: Anthropic | null = null;
function client() {
  if (!_client) _client = new Anthropic({ maxRetries: 2, timeout: 90_000 });
  return _client;
}

export class LLMError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

export type CallMeta = {
  model: string;
  prompt_version: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  latency_ms: number;
  est_cost_usd: number;
};

// $ per 1M tokens (input, output) — used for the cost readout shown in the UI.
const PRICING: Record<string, [number, number]> = {
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

export async function callStructured<S extends z.ZodType>(opts: {
  model: string;
  promptVersion: string;
  system: string;
  content: Anthropic.MessageParam["content"];
  schema: S;
  effort: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<{ data: z.infer<S>; meta: CallMeta }> {
  const started = Date.now();
  let res;
  try {
    res = await client().messages.parse({
      model: opts.model,
      max_tokens: opts.maxTokens ?? 16000,
      // System prompt is stable per brand → cache it (prefix caching).
      system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: opts.content }],
      output_config: { effort: opts.effort, format: zodOutputFormat(opts.schema) },
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw new LLMError("The AI service is busy. Please retry in a minute.", 429);
    if (err instanceof Anthropic.AuthenticationError) throw new LLMError("AI service is not configured (auth).", 500);
    if (err instanceof Anthropic.BadRequestError) throw new LLMError(`AI request rejected: ${err.message}`, 400);
    if (err instanceof Anthropic.APIError) throw new LLMError(`AI service error (${err.status}).`, 502);
    throw new LLMError("Could not reach the AI service.", 502);
  }

  if (res.stop_reason === "refusal") throw new LLMError("The model declined this request.", 422);
  if (res.stop_reason === "max_tokens") throw new LLMError("The model ran out of output budget; try shorter input.", 422);
  if (!res.parsed_output) throw new LLMError("The model returned output that failed schema validation.", 502);

  const u = res.usage;
  const [pin, pout] = PRICING[opts.model] ?? [0, 0];
  const inputTotal = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
  return {
    data: res.parsed_output as z.infer<S>,
    meta: {
      model: res.model,
      prompt_version: opts.promptVersion,
      input_tokens: inputTotal,
      output_tokens: u.output_tokens,
      cache_read_tokens: u.cache_read_input_tokens ?? 0,
      latency_ms: Date.now() - started,
      est_cost_usd: Number(((inputTotal * pin + u.output_tokens * pout) / 1_000_000).toFixed(5)),
    },
  };
}
