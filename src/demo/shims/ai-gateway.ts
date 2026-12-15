/**
 * Demo build only: stands in for @lovable.dev/ai-gateway. The preview has no AI connection,
 * so "Ask the AI" returns a fixed explanation instead of a model answer.
 */
export class GatewayError extends Error {
  code = "demo";
  httpStatus = 503;
}

const ANSWER = JSON.stringify({
  kind: "explain",
  answer: "This is the demo preview, so the live AI is not connected. In the app, Lovable AI drafts this answer from the review rows and Doc07 rules listed under sources. A person decides.",
});

export async function streamResponse(_opts: unknown) {
  return (async function* () {
    yield { type: "response.output_text.delta", delta: ANSWER };
  })();
}
