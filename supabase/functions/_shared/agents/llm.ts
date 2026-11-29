// Thin, provider-agnostic wrapper over the OpenAI-compatible chat endpoint that
// HAMLET already uses for Horatio (Groq). Agents work without it: every agent's
// rules run deterministically, and the model only adds a plain-English summary.
// If the key is missing or the call fails, callers fall back to rule output.

export interface LlmConfig {
  apiKey: string | undefined;
  model?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export const DEFAULT_AGENT_MODEL = 'qwen/qwen3.8-27b';

export interface JsonCompletionRequest {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
}

/** Returns parsed JSON, or null when the model is unavailable or misbehaves. */
export async function completeJson<T>(
  config: LlmConfig,
  request: JsonCompletionRequest,
): Promise<T | null> {
  const apiKey = config.apiKey?.trim();
  if (!apiKey) return null;
  const doFetch = config.fetchImpl ?? fetch;
  try {
    const response = await doFetch(
      `${config.baseUrl ?? 'https://api.groq.com/openai/v1'}/chat/completions`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(config.timeoutMs ?? 30_000),
        body: JSON.stringify({
          model: config.model?.trim() || DEFAULT_AGENT_MODEL,
          temperature: 0.1,
          max_tokens: request.maxTokens ?? 800,
          response_format: {
            type: 'json_schema',
            json_schema: { name: request.schemaName, strict: true, schema: request.schema },
          },
          messages: [
            { role: 'system', content: request.system },
            { role: 'user', content: request.user },
          ],
        }),
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) return null;
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

/** Untrusted text (listing descriptions, issue text) is fenced before it reaches a prompt. */
export function fenceUntrusted(text: string, max = 2000): string {
  const cleaned = Array.from(text, ch => {
    const code = ch.charCodeAt(0);
    return code < 32 && code !== 9 && code !== 10 && code !== 13 ? ' ' : ch;
  }).join('').slice(0, max);
  return `<untrusted_data>\n${cleaned}\n</untrusted_data>`;
}
