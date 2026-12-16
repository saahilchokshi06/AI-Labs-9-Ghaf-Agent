// Server only: one question to Google Gemini with the team's own key. The key is a secret named GEMINI_API_KEY
// (Lovable: More > Secrets). It never goes in the code, the browser or a log.
const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const geminiModel = () => process.env['GEMINI_MODEL'] || 'gemini-3.8-flash';

export type GeminiPart =
  | { type: 'text'; text: string }
  | { type: 'document' | 'image'; data: string; mime_type: string };
export interface GeminiRequest { instructions: string; parts: GeminiPart[]; schema: unknown; timeoutMs: number }

/** `code` is safe to log: never the key, the question or the file. */
export class GeminiError extends Error {
  constructor(readonly code: 'no_key' | 'limit' | 'refused' | 'empty' | `http_${number}`) { super(`Gemini: ${code}`); }
}

/** The answer as JSON in the form of `schema`. The caller must still check it: a model can be wrong or be tricked. */
export async function askGemini({ instructions, parts, schema, timeoutMs }: GeminiRequest): Promise<unknown> {
  const key = process.env['GEMINI_API_KEY'];
  if (!key) throw new GeminiError('no_key');
  const res = await fetch(URL, {
    method: 'POST', signal: AbortSignal.timeout(timeoutMs),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' },
    body: JSON.stringify({
      model: geminiModel(), system_instruction: instructions, input: parts,
      store: false, // Google must not keep the conversation for later use
      generation_config: { thinking_level: 'low', max_output_tokens: 3000 },
      response_format: { type: 'text', mime_type: 'application/json', schema },
    }),
  });
  if (!res.ok) throw new GeminiError(res.status === 429 ? 'limit' : res.status === 401 || res.status === 403 ? 'refused' : `http_${res.status}`);
  const reply = await res.json() as { steps?: { type?: string; content?: { type?: string; text?: string }[] }[] };
  const text = (reply.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
  if (!text) throw new GeminiError('empty');
  return JSON.parse(text);
}
