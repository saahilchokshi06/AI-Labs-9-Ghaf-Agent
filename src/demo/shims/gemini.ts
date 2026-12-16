/**
 * Demo build only. The public preview has no key: Nabat gives its fixed replies, no file is read,
 * and the staff "Ask the AI" shows a fixed explanation instead of a model answer.
 */
export const geminiModel = () => "none";
export class GeminiError extends Error { code = "no_key" as const; }

/** No numbers or document codes here: the answer check would block them. */
export const DEMO_ANSWER = {
  kind: "explain",
  answer: "This is the demo preview, so the live AI is not connected. In the app, the AI drafts this answer from the review rows and document rules listed under Source. A person decides.",
};

export async function askGemini(request: { schema: unknown }): Promise<{ answer: unknown; model: string }> {
  if (!JSON.stringify(request.schema).includes('"not_in_data"')) throw new GeminiError("No AI in the preview");
  return { answer: DEMO_ANSWER, model: "demo" };
}
