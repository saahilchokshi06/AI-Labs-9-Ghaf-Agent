/**
 * Demo build only: an in-browser stand-in for Supabase so the app's own server functions run
 * on GitHub Pages without a backend. Tables live in memory and are saved to localStorage.
 * Implements only the query-builder calls this app uses. Never imported by the Lovable build.
 */
import { buildSeed } from "./seed";
import { runRpc } from "./rpc";

type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;
type Result = { data: unknown; error: { message: string; code?: string } | null; count?: number | null };

/** Raise the number whenever seed.ts changes, or returning visitors keep their old data. */
const DB_KEY = "ghaf-demo-db-v5";
const OLD_DB_KEYS = ["ghaf-demo-db-v1", "ghaf-demo-db-v2", "ghaf-demo-db-v3", "ghaf-demo-db-v4"];
const SESSION_KEY = "ghaf-demo-session-v1";

let tables: Tables = load();

function load(): Tables {
  try {
    for (const k of OLD_DB_KEYS) localStorage.removeItem(k);
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw) as Tables;
  } catch { /* fall through to a fresh seed */ }
  return buildSeed();
}
let saveTimer: ReturnType<typeof setTimeout> | null = null;
export function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { localStorage.setItem(DB_KEY, JSON.stringify(tables)); } catch { /* quota: keep in memory */ }
  }, 50);
}
export function resetDemo() {
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.clear();
  files.clear(); void fileStore("readwrite", (s) => s.clear());
  tables = buildSeed();
}
export function table(name: string): Row[] {
  return (tables[name] ??= []);
}

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** Column defaults the real database fills in. */
function withDefaults(name: string, row: Row): Row {
  const r: Row = { ...row };
  const t = nowIso();
  const fill = (k: string, v: unknown) => { if (r[k] === undefined) r[k] = v; };
  const idTables = ["activity_log", "ai_activity_log", "business_activity_log", "chat_feedback_log", "customer_document_requests", "document_check_log", "document_rule_versions",
    "document_setup_activity", "document_setup_batches", "document_setup_proposals", "document_uploads", "handover_log", "reminder_log", "review_log", "ticket_history",
    "ticket_messages", "tickets", "user_roles", "vault_access_log", "vault_otp_codes"];
  if (idTables.includes(name)) fill("id", uuid());
  for (const k of ["created_at", "updated_at", "uploaded_at", "registered_at", "sent_at", "viewed_at", "occurred_at", "logged_at", "time", "added_at"]) {
    if (k in r || defaultsFor(name).includes(k)) fill(k, t);
  }
  if (name === "tickets") {
    fill("checks", {}); fill("possible_alteration", false); fill("origin", "event"); fill("status", "new");
    fill("assigned_to", null); fill("taken_by", null); fill("decided_by", null); fill("decided_at", null); fill("merged_into", null);
    fill("ticket_code", nextTicketCode());
  }
  if (name === "customer_profiles") {
    for (const k of ["owner_countries", "licence_types", "sectors", "sanctioned_links", "sections_saved"]) fill(k, []);
  }
  if (name === "ticket_messages") fill("resolved_at", null);
  return r;
}
function defaultsFor(name: string): string[] {
  const map: Record<string, string[]> = {
    tickets: ["registered_at", "updated_at"], ticket_history: ["created_at"], ticket_messages: ["created_at"], activity_log: ["created_at"],
    ai_activity_log: ["time"], business_activity_log: ["occurred_at"], chat_feedback_log: ["created_at"], document_check_log: ["time"],
    document_uploads: ["uploaded_at"], handover_log: ["time"], reminder_log: ["sent_at"], review_log: ["logged_at"], vault_access_log: ["viewed_at"],
    vault_otp_codes: ["created_at"], customer_profiles: ["updated_at"], customer_reviews: ["updated_at"], reminder_preferences: ["updated_at"],
    account_links: ["created_at"], business_profiles: ["added_at"], document_setup_proposals: ["created_at"], document_setup_activity: ["created_at"],
    document_setup_batches: ["created_at"],
  };
  return map[name] ?? [];
}
export function nextTicketCode(): string {
  const max = table("tickets").reduce((m, t) => Math.max(m, Number(String(t.ticket_code).replace(/\D/g, "")) || 0), 0);
  return `TK-${String(max + 1).padStart(4, "0")}`;
}

/** Unique keys the app relies on for safe retries (error 23505 on a duplicate). */
const UNIQUE: Record<string, string[][]> = {
  document_check_log: [["submission_key"]], handover_log: [["event_key"]], business_activity_log: [["event_key"]],
  account_links: [["user_id"], ["account_id"]], customer_profiles: [["customer_id"]], customer_reviews: [["customer_id"]],
  reminder_preferences: [["customer_id"]], business_profiles: [["user_id", "customer_id"]], tickets: [["ticket_code"]],
};
function conflict(name: string, row: Row, keys?: string[]): Row | undefined {
  const sets = keys ? [keys] : (UNIQUE[name] ?? []);
  for (const set of sets) {
    if (set.some((k) => row[k] === undefined || row[k] === null)) continue;
    const hit = table(name).find((r) => set.every((k) => r[k] === row[k]));
    if (hit) return hit;
  }
  return undefined;
}

type Filter = (r: Row) => boolean;
const val = (r: Row, k: string) => (r[k] === undefined ? null : r[k]);
const likeToRegex = (p: string, flags = "") => new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".")}$`, flags);
function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return (a as number | string) < (b as number | string) ? -1 : 1;
}
function opFilter(col: string, op: string, value: unknown): Filter {
  switch (op) {
    case "eq": return (r) => val(r, col) === value;
    case "neq": return (r) => val(r, col) !== value;
    case "gt": return (r) => val(r, col) !== null && compare(val(r, col), value) > 0;
    case "gte": return (r) => val(r, col) !== null && compare(val(r, col), value) >= 0;
    case "lt": return (r) => val(r, col) !== null && compare(val(r, col), value) < 0;
    case "lte": return (r) => val(r, col) !== null && compare(val(r, col), value) <= 0;
    case "like": return (r) => likeToRegex(String(value)).test(String(val(r, col) ?? ""));
    case "ilike": return (r) => likeToRegex(String(value), "i").test(String(val(r, col) ?? ""));
    case "is": return (r) => (value === null || value === "null" ? val(r, col) === null : val(r, col) === value);
    case "in": {
      const list = Array.isArray(value) ? value : String(value).replace(/^\(|\)$/g, "").split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
      return (r) => list.includes(val(r, col));
    }
    case "cs": return (r) => Array.isArray(val(r, col)) && (value as unknown[]).every((v) => (val(r, col) as unknown[]).includes(v));
    default: throw new Error(`Demo database: unsupported filter ${op}`);
  }
}
/** PostgREST "or" strings such as "status.eq.new,status.eq.returned". */
function orFilter(expr: string): Filter {
  const parts = expr.split(",").map((p) => {
    const [col, op, ...rest] = p.split(".");
    const raw = rest.join(".");
    const value = raw === "null" ? null : raw === "true" ? true : raw === "false" ? false : raw;
    return opFilter(col, op, op === "in" ? raw : value);
  });
  return (r) => parts.some((f) => f(r));
}

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private cols = "*";
  private returning = false;
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private lim: number | null = null;
  private from_ = 0;
  private mode: "many" | "single" | "maybe" = "many";
  private countMode: string | null = null;
  private head = false;
  private payload: Row[] = [];
  private patch: Row = {};
  private upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  constructor(private name: string) {}

  select(cols = "*", opts?: { count?: string; head?: boolean }) {
    if (this.op === "select") { this.cols = cols; this.countMode = opts?.count ?? null; this.head = !!opts?.head; }
    else { this.returning = true; this.cols = cols; }
    return this;
  }
  insert(rows: Row | Row[]) { this.op = "insert"; this.payload = Array.isArray(rows) ? rows : [rows]; return this; }
  upsert(rows: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) { this.op = "upsert"; this.payload = Array.isArray(rows) ? rows : [rows]; this.upsertOpts = opts ?? {}; return this; }
  update(patch: Row) { this.op = "update"; this.patch = patch; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push(opFilter(c, "eq", v)); return this; }
  neq(c: string, v: unknown) { this.filters.push(opFilter(c, "neq", v)); return this; }
  gt(c: string, v: unknown) { this.filters.push(opFilter(c, "gt", v)); return this; }
  gte(c: string, v: unknown) { this.filters.push(opFilter(c, "gte", v)); return this; }
  lt(c: string, v: unknown) { this.filters.push(opFilter(c, "lt", v)); return this; }
  lte(c: string, v: unknown) { this.filters.push(opFilter(c, "lte", v)); return this; }
  like(c: string, v: string) { this.filters.push(opFilter(c, "like", v)); return this; }
  ilike(c: string, v: string) { this.filters.push(opFilter(c, "ilike", v)); return this; }
  is(c: string, v: unknown) { this.filters.push(opFilter(c, "is", v)); return this; }
  in(c: string, v: unknown[]) { this.filters.push(opFilter(c, "in", v)); return this; }
  contains(c: string, v: unknown[]) { this.filters.push(opFilter(c, "cs", v)); return this; }
  not(c: string, op: string, v: unknown) { const f = opFilter(c, op, v); this.filters.push((r) => !f(r)); return this; }
  filter(c: string, op: string, v: unknown) { this.filters.push(opFilter(c, op, v)); return this; }
  match(obj: Row) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }
  or(expr: string) { this.filters.push(orFilter(expr)); return this; }
  order(col: string, opts?: { ascending?: boolean }) { this.orders.push({ col, asc: opts?.ascending !== false }); return this; }
  limit(n: number) { this.lim = n; return this; }
  range(a: number, b: number) { this.from_ = a; this.lim = b - a + 1; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  abortSignal() { return this; }
  throwOnError() { return this; }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return Promise.resolve().then(() => this.run()).then(ok, bad);
  }

  private matches(): Row[] { return table(this.name).filter((r) => this.filters.every((f) => f(r))); }
  private project(r: Row): Row {
    if (this.cols.trim() === "*" || this.cols.includes("*")) return clone(r);
    const out: Row = {};
    for (const c of this.cols.split(",").map((s) => s.trim()).filter(Boolean)) {
      const [src, alias] = c.includes(":") ? [c.split(":")[1], c.split(":")[0]] : [c, c];
      out[alias] = clone(val(r, src));
    }
    return out;
  }
  private shape(rows: Row[], count?: number): Result {
    const data = rows.map((r) => this.project(r));
    if (this.head) return { data: null, error: null, count: count ?? rows.length };
    if (this.mode === "single") {
      if (data.length !== 1) return { data: null, error: { message: data.length ? "More than one row" : "No rows found", code: "PGRST116" } };
      return { data: data[0], error: null };
    }
    if (this.mode === "maybe") {
      if (data.length > 1) return { data: null, error: { message: "More than one row", code: "PGRST116" } };
      return { data: data[0] ?? null, error: null };
    }
    return { data, error: null, count: this.countMode ? (count ?? data.length) : null };
  }

  private run(): Result {
    try {
      if (this.op === "select") {
        let rows = this.matches();
        const total = rows.length;
        for (const o of [...this.orders].reverse()) rows = [...rows].sort((a, b) => (o.asc ? 1 : -1) * compare(val(a, o.col), val(b, o.col)));
        rows = rows.slice(this.from_, this.lim === null ? undefined : this.from_ + this.lim);
        return this.shape(rows, total);
      }
      if (this.op === "insert") {
        const added: Row[] = [];
        for (const raw of this.payload) {
          const row = withDefaults(this.name, raw);
          if (conflict(this.name, row)) return { data: null, error: { message: "duplicate key value violates unique constraint", code: "23505" } };
          table(this.name).push(row); added.push(row);
        }
        onWrite(this.name, added);
        save();
        return this.returning ? this.shape(added) : { data: null, error: null };
      }
      if (this.op === "upsert") {
        const keys = this.upsertOpts.onConflict?.split(",").map((s) => s.trim());
        const out: Row[] = [];
        for (const raw of this.payload) {
          const existing = conflict(this.name, raw, keys);
          if (existing) {
            if (!this.upsertOpts.ignoreDuplicates) { Object.assign(existing, raw); out.push(existing); }
          } else {
            const row = withDefaults(this.name, raw);
            table(this.name).push(row); out.push(row);
          }
        }
        save();
        return this.returning ? this.shape(out) : { data: null, error: null };
      }
      if (this.op === "update") {
        const rows = this.matches();
        for (const r of rows) Object.assign(r, clone(this.patch));
        save();
        return this.returning ? this.shape(rows) : { data: null, error: null };
      }
      const doomed = new Set(this.matches());
      tables[this.name] = table(this.name).filter((r) => !doomed.has(r));
      save();
      return this.returning ? this.shape([...doomed]) : { data: null, error: null };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
    }
  }
}

/** Side effects the real database does with triggers. */
function onWrite(name: string, added: Row[]) {
  if (name === "customer_profiles") {
    for (const r of added) if (!table("customer_reviews").some((c) => c.customer_id === r.customer_id)) {
      table("customer_reviews").push({ customer_id: r.customer_id, status: "open", completed_at: null, closed_at: null, closed_by: null, updated_at: nowIso() });
    }
  }
}

// ---------- Auth (accounts are the demo IDs; any password works for them) ----------
type User = { id: string; email: string };
type Session = { access_token: string; refresh_token: string; expires_at: number; token_type: "bearer"; user: User };
type AuthListener = (event: string, session: Session | null) => void;
const listeners = new Set<AuthListener>();

function readSession(): Session | null {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Session | null; } catch { return null; }
}
function makeSession(user: User): Session {
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "");
  return { access_token: `${b64({ alg: "none" })}.${b64({ sub: user.id, email: user.email })}.demo`, refresh_token: "demo", expires_at: Math.floor(Date.now() / 1000) + 86400 * 30, token_type: "bearer", user };
}
function emit(event: string, session: Session | null) { for (const l of listeners) queueMicrotask(() => l(event, session)); }
const authUser = (u: User) => ({ id: u.id, email: u.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: nowIso() });

export function currentUser(): User | null { return readSession()?.user ?? null; }

const auth = {
  async getSession() { return { data: { session: readSession() }, error: null }; },
  async getUser() { const s = readSession(); return { data: { user: s ? authUser(s.user) : null }, error: null }; },
  async getClaims() { const s = readSession(); return { data: s ? { claims: { sub: s.user.id, email: s.user.email } } : null, error: s ? null : { message: "No session" } }; },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    const user = table("auth_users").find((u) => String(u.email).toLowerCase() === email.toLowerCase());
    if (!user || !password) return { data: { user: null, session: null }, error: { message: "Invalid login credentials", status: 400, code: "invalid_credentials" } };
    const session = makeSession({ id: String(user.id), email: String(user.email) });
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    emit("SIGNED_IN", session);
    return { data: { user: authUser(session.user), session }, error: null };
  },
  async signOut() { localStorage.removeItem(SESSION_KEY); emit("SIGNED_OUT", null); return { error: null }; },
  onAuthStateChange(cb: AuthListener) {
    listeners.add(cb);
    queueMicrotask(() => cb("INITIAL_SESSION", readSession()));
    return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
  },
  async refreshSession() { return { data: { session: readSession(), user: readSession()?.user ?? null }, error: null }; },
  async setSession() { return { data: { session: readSession() }, error: null }; },
  admin: {
    async createUser({ email, password }: { email: string; password: string }) {
      if (table("auth_users").some((u) => u.email === email)) return { data: { user: null }, error: { message: "User already registered" } };
      const user = { id: uuid(), email, password_set: !!password };
      table("auth_users").push(user); save();
      return { data: { user: authUser({ id: user.id, email }) }, error: null };
    },
    async deleteUser(id: string) { tables.auth_users = table("auth_users").filter((u) => u.id !== id); save(); return { data: {}, error: null }; },
  },
};

// ---------- Storage (uploaded files stay in this browser; seeded files are drawn when opened) ----------
const files = new Map<string, Blob>();

/** Uploaded files are also kept in IndexedDB, so they still open after a reload. Any failure just means memory only. */
function fileStore<T>(mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    try {
      const open = indexedDB.open("ghaf-demo-files", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("files");
      open.onerror = () => done(null);
      open.onsuccess = () => {
        const db = open.result, req = use(db.transaction("files", mode).objectStore("files"));
        req.onsuccess = () => { done(req.result ?? null); db.close(); };
        req.onerror = () => { done(null); db.close(); };
      };
    } catch { done(null); }
  });
}
/** A marked sample page for a seeded file, from the upload row and the customer's profile. */
async function seededFile(path: string): Promise<Blob | null> {
  const up = table("document_uploads").find((u) => u.file_path === path);
  if (!up) return null;
  const { sampleDocumentBlob } = await import("@/lib/sample-document");
  const { docName } = await import("@/lib/documents-i18n");
  const p = table("customer_profiles").find((x) => x.customer_id === up.customer_id);
  const s = (up.demo_sample ?? {}) as { lang?: "en" | "ar"; issued?: string; expires?: string | null; blurred?: boolean };
  const lang = s.lang ?? "en", code = String(up.document_code);
  const type = table("document_rules").find((r) => r.document_code === code)?.document_type as string | undefined;
  return sampleDocumentBlob({ code, docName: docName(code, type, lang), customerId: String(up.customer_id), business: (p?.legal_name as string) ?? null, person: (p?.full_name as string) ?? null,
    country: (p?.country_incorporated as string) ?? null, issued: s.issued ?? null, expires: s.expires ?? null, blurred: s.blurred, lang });
}
async function readFile(path: string): Promise<Blob | null> {
  const found = files.get(path) ?? await fileStore<Blob>("readonly", (s) => s.get(path)) ?? await seededFile(path);
  if (found) files.set(path, found);
  return found;
}
const storage = {
  from(_bucket: string) {
    return {
      async upload(path: string, file: Blob) { files.set(path, file); await fileStore("readwrite", (s) => s.put(file, path)); return { data: { path }, error: null }; },
      async createSignedUrl(path: string) { const f = await readFile(path); return f ? { data: { signedUrl: URL.createObjectURL(f) }, error: null } : { data: null, error: { message: "Not found" } }; },
      async remove(paths: string[]) { for (const p of paths) { files.delete(p); await fileStore("readwrite", (s) => s.delete(p)); } return { data: [], error: null }; },
      async download(path: string) { const f = await readFile(path); return f ? { data: f, error: null } : { data: null, error: { message: "Not found" } }; },
    };
  },
};

export const demoClient = {
  from: (name: string) => new Query(name),
  rpc: async (fn: string, args: Record<string, unknown> = {}): Promise<Result> => {
    try { const data = await runRpc(fn, args); save(); return { data: clone(data), error: null }; }
    catch (e) { return { data: null, error: { message: e instanceof Error ? e.message : String(e) } }; }
  },
  auth,
  storage,
  channel: () => ({ on() { return this; }, subscribe() { return this; }, unsubscribe() {} }),
  removeChannel: () => {},
};
