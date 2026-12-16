/** Demo build only. The public preview has no key, so Nabat gives its fixed replies and no file is read. */
export const geminiModel = () => "none";
export class GeminiError extends Error { code = "no_key" as const; }
export async function askGemini(_request: unknown): Promise<unknown> { throw new GeminiError("No AI in the preview"); }
