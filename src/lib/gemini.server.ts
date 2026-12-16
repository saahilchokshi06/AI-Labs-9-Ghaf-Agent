// Server only: one question to Google Gemini with the team's own key. The key is a secret named GEMINI_API_KEY
// (Lovable: More > Secrets). It never goes in the code, the browser or a log.
const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** Flash-Lite answers in a few seconds. On the free plan, 3.8 Flash allows 20 questions a day (checked 16 Dec 2026). */
export const geminiModel = () => process.env['GEMINI_MODEL'] || 'gemini-3.5-flash-lite';
/** Asked when the first model is busy or slow. */
const BACKUP_MODEL = 'gemini-3.1-flash-lite';

export type GeminiPart =
  | { type: 'text'; text: string }
  | { type: 'document' | 'image'; data: string; mime_type: string };
export interface GeminiRequest { instructions: string; parts: GeminiPart[]; schema: unknown; timeoutMs: number }

/** `code` is safe to log: never the key, the question or the file. */
export class GeminiError extends Error {
  constructor(readonly code: 'no_key' | 'limit' | 'refused' | 'empty' | `http_${number}`) { super(`Gemini: ${code}`); }
}

/** The answer as JSON in the form of `schema`, and the model that gave it. The caller must still check it: a model can be wrong or be tricked. */
export async function askGemini(request: GeminiRequest): Promise<{ answer: unknown; model: string }> {
  const key = process.env['GEMINI_API_KEY'];
  if (!key) throw new GeminiError('no_key');
  const first = geminiModel(), end = Date.now() + request.timeoutMs;
  try { return { answer: await ask(key, first, request, request.timeoutMs * 0.5), model: first }; }
  catch (e) {
    const busy = e instanceof GeminiError ? ['limit', 'http_500', 'http_503'].includes(e.code) : e instanceof DOMException;
    if (!busy || first === BACKUP_MODEL) throw e;
    return { answer: await ask(key, BACKUP_MODEL, request, Math.max(1000, end - Date.now())), model: BACKUP_MODEL };
  }
}

async function ask(key: string, model: string, { instructions, parts, schema }: GeminiRequest, timeoutMs: number): Promise<unknown> {
  const res = await fetch(URL, {
    method: 'POST', signal: AbortSignal.timeout(timeoutMs),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' },
    body: JSON.stringify({
      model, system_instruction: instructions, input: parts,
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
