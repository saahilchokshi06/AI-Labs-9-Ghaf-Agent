/**
 * Demo build only: stands in for @tanstack/react-start. A server function runs its handler
 * right here in the browser, with the same input validation and the signed-in demo user as context.
 */
import { demoClient, currentUser } from "../db";

type Validator = ((input: unknown) => unknown) | { parse: (input: unknown) => unknown };
type Handler = (ctx: { data: unknown; context: Record<string, unknown> }) => unknown;

const copy = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export function createServerFn(_opts?: unknown) {
  let validator: Validator | null = null;
  let needsAuth = false;
  const builder = {
    middleware(list: unknown[]) { needsAuth = needsAuth || list.length > 0; return builder; },
    inputValidator(v: Validator) { validator = v; return builder; },
    validator(v: Validator) { validator = v; return builder; },
    handler(h: Handler) {
      const fn = async (arg?: { data?: unknown }) => {
        const raw = copy(arg?.data);
        let data: unknown;
        try {
          data = validator ? (typeof validator === "function" ? validator(raw) : validator.parse(raw)) : raw;
        } catch (e) {
          console.warn("[demo] input rejected:", e);
          throw e;
        }
        let context: Record<string, unknown> = {};
        if (needsAuth) {
          const user = currentUser();
          if (!user) throw new Error("Unauthorized: No authorization header provided");
          context = { supabase: demoClient, userId: user.id, claims: { sub: user.id, email: user.email } };
        }
        try {
          return copy(await h({ data, context }));
        } catch (e) {
          console.warn("[demo] server function failed:", e);
          throw e;
        }
      };
      return Object.assign(fn, { url: "/_demo", method: "POST" });
    },
  };
  return builder;
}

export const useServerFn = <T,>(fn: T): T => fn;
export const createMiddleware = () => { const m = { server: () => m, client: () => m, middleware: () => m }; return m; };
export const createStart = (f: unknown) => f;
export const createCsrfMiddleware = () => createMiddleware();
