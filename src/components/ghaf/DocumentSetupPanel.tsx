import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppState } from "./app-state";
import { formatDubai } from "./DocumentsLibrary";
import { docName } from "@/lib/documents-i18n";
import { SETUP_STRINGS } from "@/lib/setup-i18n";
import {
  VALID_RULE_OPTIONS,
  ISSUE_OPTIONS,
  canProposeSetup,
  canDecideSetup,
  type SetupRule,
  type SetupProposal,
} from "@/lib/document-setup";
import {
  getDocumentSetup,
  getDocumentSetupHistory,
  proposeDocumentSetup,
  decideDocumentSetup,
  undoDocumentSetup,
} from "@/lib/document-setup.functions";
import type { StaffActor } from "@/lib/staff";

const control =
  "min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm";
function useSetupData(filters?: {
  kind?: string;
  document?: string;
  author?: string;
  from?: string;
  to?: string;
  page?: number;
}) {
  const fn = useServerFn(getDocumentSetup);
  return useQuery({
    queryKey: ["document_setup", filters ?? {}],
    queryFn: () => fn({ data: filters }),
    refetchOnWindowFocus: true,
  });
}
export function SetupProposalForm({
  rule,
  customerId,
  onDone,
}: {
  rule: SetupRule;
  customerId?: string;
  onDone: () => void;
}) {
  const { lang } = useAppState();
  const s = SETUP_STRINGS[lang];
  const qc = useQueryClient();
  const fn = useServerFn(proposeDocumentSetup);
  const [id] = useState(() => crypto.randomUUID());
  const [valid, setValid] = useState(rule.valid_rule ?? VALID_RULE_OPTIONS[0]);
  const [issued, setIssued] = useState(rule.issued_within ?? ISSUE_OPTIONS[0]);
  const [reason, setReason] = useState("");
  const [en, setEn] = useState("");
  const [ar, setAr] = useState("");
  const [ruleEn, setRuleEn] = useState(rule.rule_en ?? "");
  const [ruleAr, setRuleAr] = useState(rule.rule_ar ?? "");
  const [source, setSource] = useState(customerId ? "Doc07 s7" : "Doc07 s3");
  const save = useMutation({
    mutationFn: () =>
      fn({
        data: {
          id,
          kind: customerId ? "extra" : "rule",
          documentCode: rule.document_code,
          ...(customerId ? { customerId } : {}),
          baseVersion: rule.version,
          ...(!customerId
            ? {
                changes: {
                  valid_rule: valid as (typeof VALID_RULE_OPTIONS)[number],
                  issued_within: issued as (typeof ISSUE_OPTIONS)[number],
                  rule_en: ruleEn,
                  rule_ar: ruleAr,
                },
              }
            : {}),
          reason,
          reasonEn: en,
          reasonAr: ar,
          source,
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["document_setup"] });
      onDone();
    },
  });
  const textField = (
    label: string,
    value: string,
    set: (v: string) => void,
    dir?: "ltr" | "rtl",
  ) => (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <textarea
        aria-label={label}
        required
        maxLength={1500}
        dir={dir}
        value={value}
        onChange={(e) => set(e.target.value)}
        className={control}
        rows={2}
      />
    </label>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <p className="font-semibold">
        {rule.document_code} · {docName(rule.document_code, rule.document_type, lang)}
        {customerId ? ` · ${customerId}` : ""}
      </p>
      {!customerId && (
        <>
          <label className="block space-y-1 text-sm">
            {s.valid}
            <select className={control} value={valid} onChange={(e) => setValid(e.target.value)}>
              {VALID_RULE_OPTIONS.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            {s.issued}
            <select className={control} value={issued} onChange={(e) => setIssued(e.target.value)}>
              {ISSUE_OPTIONS.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {textField(s.ruleEn, ruleEn, setRuleEn, "ltr")}
          {textField(s.ruleAr, ruleAr, setRuleAr, "rtl")}
        </>
      )}
      {textField(s.reason, reason, setReason)}
      {textField(s.reasonEn, en, setEn, "ltr")}
      {textField(s.reasonAr, ar, setAr, "rtl")}
      <label className="block space-y-1 text-sm">
        {s.source}
        <input
          required
          className={control}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
      </label>
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={save.isPending} className="rounded-full">
          {s.submit}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} className="rounded-full">
          {s.cancel}
        </Button>
      </div>
    </form>
  );
}
export function AskExtraDocument({ customerId, actor }: { customerId: string; actor: StaffActor }) {
  const { lang } = useAppState();
  const s = SETUP_STRINGS[lang];
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState(false);
  const { data } = useSetupData();
  if (!canProposeSetup(actor.role)) return null;
  const rule = data?.rules.find((r) => r.document_code === code);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="rounded-full"
        onClick={() => {
          setOpen(true);
          setSaved(false);
        }}
      >
        {s.extra}
      </Button>
      {saved && (
        <p role="status" className="text-sm text-success">
          {s.saved}
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle>{s.extra}</DialogTitle>
          </DialogHeader>
          <label className="block space-y-1 text-sm">
            {s.document}
            <select className={control} value={code} onChange={(e) => setCode(e.target.value)}>
              <option value="">—</option>
              {data?.rules.map((r) => (
                <option key={r.document_code} value={r.document_code}>
                  {r.document_code} · {docName(r.document_code, r.document_type, lang)}
                </option>
              ))}
            </select>
          </label>
          {rule && (
            <SetupProposalForm
              key={`${customerId}:${code}`}
              rule={rule}
              customerId={customerId}
              onDone={() => {
                setOpen(false);
                setSaved(true);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
export function DocumentSetupPanel({
  actor,
  approvals = false,
}: {
  actor: StaffActor;
  approvals?: boolean;
}) {
  const { lang } = useAppState();
  const s = SETUP_STRINGS[lang];
  const qc = useQueryClient();
  const filters = getRouteApi("/_authenticated/_staff/staff").useSearch();
  const page = Math.max(0, Math.floor(filters.setupPage ?? 0));
  const { data, isPending, error } = useSetupData({
    kind: filters.setupKind ?? "",
    document: filters.setupDoc ?? "",
    author: filters.setupAuthor ?? "",
    from: filters.setupFrom ?? "",
    to: filters.setupTo ?? "",
    page,
  });
  const [edit, setEdit] = useState<SetupRule | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<{
    decision: "approved" | "returned";
    ids: string[];
    mode: "single" | "bulk";
  } | null>(null);
  const [reason, setReason] = useState("");
  const [last, setLast] = useState<{
    batchId: string;
    effectiveAt: string;
    decision: string;
    count: number;
  } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState("");
  const navigate = useNavigate({ from: "/staff" });
  const update = (
    key: "setupKind" | "setupDoc" | "setupAuthor" | "setupFrom" | "setupTo",
    value: string,
  ) => {
    void navigate({
      to: "/staff",
      search: (prev) => ({ ...prev, [key]: value || undefined, setupPage: 0 }),
      replace: true,
    });
    setSelected([]);
  };
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["document_setup"] });
    void qc.invalidateQueries({ queryKey: ["document_setup_history"] });
    void qc.invalidateQueries({ queryKey: ["periodic_review"] });
    void qc.invalidateQueries({ queryKey: ["documents"] });
    void qc.invalidateQueries({ queryKey: ["staff_customer"] });
    void qc.invalidateQueries({ queryKey: ["staff_ticket"] });
  };
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: ["document_setup"] });
  }, [approvals, qc]);
  useEffect(() => {
    if (data?.undoBatch) setLast(data.undoBatch);
  }, [data?.undoBatch]);
  const decisionFn = useServerFn(decideDocumentSetup);
  const undoFn = useServerFn(undoDocumentSetup);
  const decide = useMutation({
    mutationFn: () => {
      if (!confirm) throw new Error("Choose items.");
      return decisionFn({ data: { batchId: crypto.randomUUID(), ...confirm, reason } });
    },
    onSuccess: (r) => {
      setLast({ ...r, decision: confirm?.decision ?? "", count: confirm?.ids.length ?? 0 });
      setConfirm(null);
      setSelected([]);
      setReason("");
      invalidate();
    },
  });
  const undo = useMutation({
    mutationFn: () => undoFn({ data: { batchId: last?.batchId ?? "" } }),
    onSuccess: () => {
      setLast(null);
      setNotice(s.undone);
      invalidate();
    },
  });
  useEffect(() => {
    if (!last) return;
    const tick = () => {
      const n = Math.max(0, Math.ceil((Date.parse(last.effectiveAt) - Date.now()) / 1000));
      setSeconds(n);
      if (n === 0) invalidate();
    };
    tick();
    const id = setInterval(tick, 500);
    const end = setTimeout(
      () => {
        clearInterval(id);
        tick();
      },
      Math.max(0, Date.parse(last.effectiveAt) - Date.now()) + 600,
    );
    return () => {
      clearInterval(id);
      clearTimeout(end);
    };
  }, [last]);
  if (isPending) return <Skeleton className="h-44 w-full rounded-3xl" aria-label={s.loading} />;
  if (error || !data) return <p role="alert">{s.error}</p>;
  const pending = data.proposals;
  const eligible = pending.filter((p) => canDecideSetup(actor, p));
  const selectedRows = pending.filter((p) => selected.includes(p.id) && canDecideSetup(actor, p));
  const choose = (decision: "approved" | "returned", ids: string[], mode: "single" | "bulk") => {
    decide.reset();
    setReason("");
    setConfirm({ decision, ids, mode });
  };
  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5">
      <h2 className="text-xl font-bold">{approvals ? s.approvals : s.title}</h2>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {last && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-tint p-3 text-sm"
        >
          <span>
            {last.decision === "approved" ? s.approved : s.returned} {last.count} {s.items}
          </span>
          {seconds > 0 ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => undo.mutate()}
                disabled={undo.isPending}
                className="rounded-full"
              >
                {s.undo} · {seconds}
              </Button>
              <span>{s.delay}</span>
            </>
          ) : (
            <span>{last.decision === "approved" ? s.live : s.returned}</span>
          )}
        </div>
      )}
      {undo.error && (
        <p role="alert" className="text-sm text-destructive">
          {undo.error.message}
        </p>
      )}
      {!approvals ? (
        <ul className="divide-y divide-border">
          {data.rules.map((r) => (
            <li key={r.document_code} className="space-y-2 py-4">
              <div className="flex flex-wrap justify-between gap-3">
                <h3 className="font-semibold">
                  {r.document_code} · {docName(r.document_code, r.document_type, lang)}
                </h3>
                <span className="text-sm text-muted-foreground">
                  {s.version} {r.version}
                </span>
              </div>
              <p className="text-sm">
                {s.who}: {r.who_sends_it}
              </p>
              <p className="text-sm">
                {lang === "ar" && r.rule_ar ? (
                  r.rule_ar
                ) : (
                  <>
                    {s.valid}: {r.valid_rule} · {s.issued}: {r.issued_within}
                  </>
                )}
              </p>
              <p className="text-[0.8125rem] text-muted-foreground">{r.source}</p>
              <div className="flex flex-wrap gap-2">
                {canProposeSetup(actor.role) && (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setEdit(r)}
                  >
                    {s.propose}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => setHistory(history === r.document_code ? null : r.document_code)}
                >
                  {s.history}
                </Button>
              </div>
              {history === r.document_code && <SetupHistory code={r.document_code} />}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-sm">
              {s.type}
              <select
                className={control}
                value={filters.setupKind ?? ""}
                onChange={(e) => update("setupKind", e.target.value)}
              >
                <option value="">{s.all}</option>
                <option value="rule">{s.rule}</option>
                <option value="extra">{s.request}</option>
              </select>
            </label>
            <label className="text-sm">
              {s.document}
              <select
                className={control}
                value={filters.setupDoc ?? ""}
                onChange={(e) => update("setupDoc", e.target.value)}
              >
                <option value="">{s.all}</option>
                {data.rules.map((r) => (
                  <option key={r.document_code}>{r.document_code}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              {s.author}
              <select
                className={control}
                value={filters.setupAuthor ?? ""}
                onChange={(e) => update("setupAuthor", e.target.value)}
              >
                <option value="">{s.all}</option>
                {[...new Set(data.proposals.map((p) => p.proposed_by))].map((id) => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              {s.from}
              <input
                type="date"
                className={control}
                value={filters.setupFrom ?? ""}
                onChange={(e) => update("setupFrom", e.target.value)}
              />
            </label>
            <label className="text-sm">
              {s.to}
              <input
                type="date"
                className={control}
                value={filters.setupTo ?? ""}
                onChange={(e) => update("setupTo", e.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={eligible.length > 0 && eligible.every((p) => selected.includes(p.id))}
                onChange={(e) => setSelected(e.target.checked ? eligible.map((p) => p.id) : [])}
                disabled={!eligible.length}
              />
              {s.selectAll}
            </label>
            <Button
              type="button"
              disabled={!selectedRows.length}
              className="rounded-full"
              onClick={() =>
                choose(
                  "approved",
                  selectedRows.map((p) => p.id),
                  "bulk",
                )
              }
            >
              {s.approve} ({selectedRows.length})
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!selectedRows.length}
              className="rounded-full"
              onClick={() =>
                choose(
                  "returned",
                  selectedRows.map((p) => p.id),
                  "bulk",
                )
              }
            >
              {s.return} ({selectedRows.length})
            </Button>
          </div>
          <ul className="divide-y divide-border">
            {pending.map((p) => (
              <li key={p.id} className="space-y-2 py-4">
                <div className="flex items-start gap-3">
                  {canDecideSetup(actor, p) ? (
                    <label className="flex min-h-11 min-w-11 items-center justify-center">
                      <input
                        type="checkbox"
                        aria-label={`${p.document_code} ${p.customer_id ?? p.id}`}
                        checked={selected.includes(p.id)}
                        onChange={(e) =>
                          setSelected((old) =>
                            e.target.checked ? [...old, p.id] : old.filter((id) => id !== p.id),
                          )
                        }
                      />
                    </label>
                  ) : (
                    <span className="text-sm text-muted-foreground">{s.self}</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">
                      {p.kind === "rule" ? s.rule : s.request} · {p.document_code}
                      {p.customer_id ? ` · ${p.customer_id}` : ""}
                    </h3>
                    <p className="text-sm">{p.reason}</p>
                    <p className="text-sm">
                      {p.kind === "rule"
                        ? `${p.changes.valid_rule} · ${p.changes.issued_within}`
                        : lang === "ar"
                          ? p.reason_ar
                          : p.reason_en}
                    </p>
                    <p className="text-[0.8125rem] text-muted-foreground">
                      {p.proposed_by} · {formatDubai(p.created_at, lang)} · {p.source}
                    </p>
                  </div>
                </div>
                {canDecideSetup(actor, p) && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      className="rounded-full"
                      onClick={() => choose("approved", [p.id], "single")}
                    >
                      {s.approve}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => choose("returned", [p.id], "single")}
                    >
                      {s.return}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!pending.length && <p className="text-sm text-muted-foreground">{s.empty}</p>}
          <div className="flex flex-wrap gap-3 text-sm">
            <Button
              type="button"
              variant="outline"
              disabled={page === 0}
              onClick={() => {
                setSelected([]);
                void navigate({
                  to: "/staff",
                  search: (prev) => ({ ...prev, setupPage: page - 1 }),
                });
              }}
            >
              {lang === "ar" ? "السابق" : "Previous"}
            </Button>
            <span>
              {page * 100 + pending.length} / {data.total}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={(page + 1) * 100 >= data.total}
              onClick={() => {
                setSelected([]);
                void navigate({
                  to: "/staff",
                  search: (prev) => ({ ...prev, setupPage: page + 1 }),
                });
              }}
            >
              {lang === "ar" ? "التالي" : "Next"}
            </Button>
          </div>
        </>
      )}
      <Dialog
        open={!!edit}
        onOpenChange={(o) => {
          if (!o) setEdit(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle>{s.propose}</DialogTitle>
          </DialogHeader>
          {edit && (
            <SetupProposalForm
              rule={edit}
              onDone={() => {
                setEdit(null);
                setNotice(s.saved);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!confirm}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle>
              {confirm?.decision === "approved" ? s.approve : s.return} ({confirm?.ids.length ?? 0})
            </DialogTitle>
          </DialogHeader>
          <ul className="space-y-2 text-sm">
            {data.proposals
              .filter((p) => confirm?.ids.includes(p.id))
              .map((p) => (
                <li key={p.id}>
                  {p.document_code} · {p.customer_id ?? s.rule} · {p.reason}
                </li>
              ))}
          </ul>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              decide.mutate();
            }}
          >
            <label className="block text-sm">
              {s.decisionReason}
              <textarea
                required
                maxLength={1500}
                className={control}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {decide.error && (
              <p role="alert" className="text-sm text-destructive">
                {decide.error.message}
              </p>
            )}
            <Button disabled={decide.isPending} className="rounded-full">
              {s.confirm}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function SetupHistory({ code }: { code: string }) {
  const { lang } = useAppState();
  const s = SETUP_STRINGS[lang];
  const [page, setPage] = useState(0);
  const fn = useServerFn(getDocumentSetupHistory);
  const { data, error } = useQuery({
    queryKey: ["document_setup_history", code, page],
    queryFn: () => fn({ data: { code, page } }),
  });
  const actions: Record<string, string> =
    lang === "ar"
      ? {
          proposal: "اقتراح",
          approved: "موافقة",
          returned: "إعادة",
          undo: "تراجع",
          activation: "سريان مجدول",
          extra_request: "طلب مجدول",
          live: "ساري",
        }
      : {
          proposal: "Proposed",
          approved: "Approved",
          returned: "Returned",
          undo: "Undone",
          activation: "Scheduled rule",
          extra_request: "Scheduled request",
          live: "Live",
        };
  if (error) return <p role="alert">{s.error}</p>;
  if (!data) return <Skeleton className="h-24 rounded-2xl" />;
  return (
    <div className="space-y-2 rounded-2xl bg-background p-3">
      {data.versions.map((v) => (
        <p key={v.id} className="text-sm">
          {s.version} {v.version} · {formatDubai(v.effective_at, lang)}
          {v.undone_at ? ` · ${actions["undo"]}` : ""}
        </p>
      ))}
      {data.activity.map((a) => (
        <p key={a.id} className="text-sm">
          {formatDubai(a.created_at, lang)} · {a.actor_id} · {actions[a.action] ?? a.action} ·{" "}
          {a.reason} · {lang === "ar" ? (a.mode === "bulk" ? "جماعي" : "فردي") : a.mode}
        </p>
      ))}
      {!data.activity.length && <p className="text-sm">{s.nothing}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={!page}
          onClick={() => setPage((p) => p - 1)}
        >
          {lang === "ar" ? "السابق" : "Previous"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={(page + 1) * 50 >= data.total}
          onClick={() => setPage((p) => p + 1)}
        >
          {lang === "ar" ? "التالي" : "Next"}
        </Button>
      </div>
    </div>
  );
}
