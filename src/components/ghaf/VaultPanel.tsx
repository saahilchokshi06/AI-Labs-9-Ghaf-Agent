import { dubaiDateTime, dubaiToday } from "@/lib/review-dates";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CalendarPlus, Eye, KeyRound, ShieldCheck } from "lucide-react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { recordReminderIfAllowed } from "@/lib/customer-extras.functions";
import { buildIcsContent, expiryChipTone, renewByDate } from "@/lib/reminders";
import { getVaultData, getVaultDocumentPreview, logVaultDownload, requestVaultOtp, verifyVaultOtp, type VaultAccessEntry, type VaultDocument } from "@/lib/vault.functions";
import { DEMO_VAULT_PIN } from "@/lib/vault-pin";
import { DOCUMENTS_STRINGS, docName } from "@/lib/documents-i18n";
import { DocumentPreviewDialog, type PreviewSource } from "./DocumentPreviewDialog";
import { cn } from "@/lib/utils";
import { useAppState } from "./app-state";

export function VaultPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const { t, lang, customerId } = useAppState();
  const v = t.vault;
  const codeLength = DEMO_VAULT_PIN?.length ?? 6;
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [spent, setSpent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [docs, setDocs] = useState<VaultDocument[]>([]);
  const [accessLog, setAccessLog] = useState<VaultAccessEntry[]>([]);
  const [expiringAlert, setExpiringAlert] = useState<{ doc: string; expiry: string; renewBy: string } | null>(null);
  const [preview, setPreview] = useState<{ doc: VaultDocument; source: PreviewSource } | null>(null);
  const nameOf = (doc: VaultDocument) => docName(doc.document_code, doc.document_type, lang);

  const reqOtp = useServerFn(requestVaultOtp);
  const verOtp = useServerFn(verifyVaultOtp);
  const loadVault = useServerFn(getVaultData);
  const logRem = useServerFn(recordReminderIfAllowed);
  const previewFn = useServerFn(getVaultDocumentPreview);
  const downloadLogFn = useServerFn(logVaultDownload);

  const openDocument = async (doc: VaultDocument) => {
    if (!challengeId || !customerId) return;
    setPreview({ doc, source: { status: "loading" } });
    try {
      const res = await previewFn({ data: { customerId, challengeId, documentCode: doc.document_code } });
      setAccessLog((log) => [res.logged, ...log]);
      setPreview((p) => p && p.doc.document_code === doc.document_code ? { doc, source: res.kind === "file"
        ? { status: "file", url: res.url, mimeType: res.mimeType, fileName: res.fileName }
        : { status: "sample", code: doc.document_code, docName: nameOf(doc), customerId, validUntil: doc.held_expiry_date, business: res.business, person: res.person, issued: res.issued } } : p);
    } catch {
      setPreview((p) => p && p.doc.document_code === doc.document_code ? { doc, source: { status: "error" } } : p);
    }
  };
  const onDownloaded = () => {
    if (!preview || !challengeId || !customerId) return;
    void downloadLogFn({ data: { customerId, challengeId, documentCode: preview.doc.document_code } })
      .then((entry) => setAccessLog((log) => [entry, ...log])).catch(() => {});
  };
  const logLabel = (method: string) => {
    const [kind, code] = method.split(":");
    const name = code ? docName(code, docs.find((x) => x.document_code === code)?.document_type ?? null, lang) : "";
    return kind === "view" ? v.logViewed(name) : kind === "download" ? v.logDownloaded(name) : kind === "email_otp" ? v.logOpened : kind === "demo_pin" ? v.logDemoPin : method;
  };

  useEffect(() => {
    setUnlocked(false);
    setChallengeId(null);
    setPreviewCode(null);
    setCodeInput("");
    setSpent(false);
    setDocs([]);
    setAccessLog([]);
    setExpiringAlert(null);
    setPreview(null);
    setError("");
  }, [customerId]);

  const onRequestCode = async () => {
    if (!customerId) return;
    setBusy(true);
    setError("");
    try {
      const res = await reqOtp({ data: { customerId: customerId } });
      setChallengeId(res.challengeId);
      setPreviewCode(res.previewCode);
      setCodeInput("");
      setSpent(false);
    } catch {
      setError(t.loadError);
    } finally {
      setBusy(false);
    }
  };

  const onVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || (!challengeId && !DEMO_VAULT_PIN)) return;
    setBusy(true);
    setError("");
    try {
      // The demo PIN needs no request step, so its challenge starts with the first try.
      const id = challengeId ?? (await reqOtp({ data: { customerId } })).challengeId;
      setChallengeId(id);
      const verdict = await verOtp({ data: { customerId: customerId, challengeId: id, code: codeInput.trim() } });
      if (verdict.status !== "open") {
        setCodeInput("");
        if (verdict.status === "wrong") { setError(v.wrongCode(verdict.triesLeft)); return; }
        setChallengeId(null); setPreviewCode(null); setSpent(true);
        setError(verdict.status === "locked" ? v.codeLocked : v.codeExpired);
        return;
      }
      const data = await loadVault({ data: { customerId: customerId, challengeId: id } });
      setDocs(data.documents);
      setAccessLog(data.accessLog);
      setUnlocked(true);

      const today = parseISO(dubaiToday());
      const soon = data.documents.find((d) => {
        if (!d.held_expiry_date) return false;
        const days = differenceInCalendarDays(parseISO(d.held_expiry_date), today);
        return days >= 0 && days < 90;
      });
      if (soon && soon.held_expiry_date) {
        const rDate = renewByDate(soon.held_expiry_date, soon.document_code);
        setExpiringAlert({ doc: docName(soon.document_code, soon.document_type, lang), expiry: soon.held_expiry_date, renewBy: rDate });
        void logRem({
          data: {
            customerId: customerId,
            documentCode: soon.document_code,
            kind: "vault_expiry_90d",
            channel: "in_app",
          },
        }).catch(() => {});
      }
    } catch {
      setError(t.loadError);
    } finally {
      setBusy(false);
    }
  };

  const downloadIcs = (doc: VaultDocument, renewDate: string) => {
    const title = `Renew ${doc.document_type ?? doc.document_code} — Ghaf Bank`;
    const desc = `Renew by ${renewDate} (expires ${doc.held_expiry_date ?? renewDate}).`;
    const ics = buildIcsContent(title, renewDate, desc);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ghaf-renew-${doc.document_code.toLowerCase()}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="vault-held" className="scroll-mt-24 space-y-6">
      {embedded ? <h2 className="text-xl font-bold">{v.renewalTitle}</h2> : <header>
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{t.breadcrumb}</p>
        <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">{v.heading}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{v.sub}</p>
      </header>}

      {!unlocked ? (
        <section className="space-y-4 rounded-3xl border border-border bg-card p-6">
          <div className="flex items-center gap-2 font-bold text-lg">
            <KeyRound className="h-5 w-5 text-primary" />
            <h2>{DEMO_VAULT_PIN ? v.demoTitle : v.gateTitle}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{DEMO_VAULT_PIN ? v.demoBody : v.gateBody}</p>
          {(spent || (!DEMO_VAULT_PIN && !previewCode)) ? (
            <Button type="button" disabled={busy} onClick={() => void onRequestCode()} className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90 font-semibold">
              {spent ? v.newCode : v.sendCode}
            </Button>
          ) : (
            <form onSubmit={onVerify} className="space-y-3">
              <p role="status" className="rounded-2xl border border-warning/50 bg-warning/15 px-4 py-3 text-sm font-medium">
                {DEMO_VAULT_PIN ? v.demoPin(DEMO_VAULT_PIN) : v.previewCodeNote(previewCode ?? "")}
              </p>
              <label className="block space-y-1.5 text-[0.8125rem] font-medium">
                <span>{DEMO_VAULT_PIN ? v.pinLabel : v.codeLabel}</span>
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  dir="ltr"
                  maxLength={codeLength}
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  className="min-h-11 max-w-[14rem] rounded-full text-center tracking-widest"
                  required
                />
              </label>
              <Button type="submit" disabled={busy || codeInput.trim().length !== codeLength} className="min-h-11 rounded-full">
                <ShieldCheck className="h-4 w-4" />{v.verifyBtn}
              </Button>
            </form>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </section>
      ) : (
        <>
          <section className="rounded-3xl border border-border bg-card p-6 space-y-4">
            <ul className="divide-y divide-border">
              {docs.map((d) => {
                const exp = d.held_expiry_date;
                const days = exp ? differenceInCalendarDays(parseISO(exp), parseISO(dubaiToday())) : null;
                const tone = days !== null ? expiryChipTone(days, d.document_code) : "green";
                const rDate = exp ? renewByDate(exp, d.document_code) : null;
                return (
                  <li key={d.document_code} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold">{nameOf(d)}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted-foreground">
                        <span>{days !== null && days < 0 ? v.expiredSince(exp ?? "") : exp ? `${v.validUntil}: ${exp}` : v.noExpiry}</span>
                        {rDate && days !== null && days >= 0 && <span>· {v.renewBy}: {rDate}</span>}
                        {days !== null && (
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold",
                              tone === "red" ? "bg-destructive/15 text-destructive"
                                : tone === "amber" ? "bg-warning/25 text-warning-foreground dark:text-warning"
                                  : "bg-success/15 text-success",
                            )}
                          >
                            {days < 0 ? v.expired : v.daysLeft(days)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {rDate && days !== null && days >= 0 && (
                        <Button type="button" variant="outline" onClick={() => downloadIcs(d, rDate)} className="min-h-11 rounded-full">
                          <CalendarPlus className="h-4 w-4 shrink-0" />
                          {v.addToCalendar}
                        </Button>
                      )}
                      <Button type="button" onClick={() => void openDocument(d)} className="min-h-11 rounded-full font-semibold" data-testid={`vault-view-${d.document_code}`}>
                        <Eye className="h-4 w-4 shrink-0" />{DOCUMENTS_STRINGS[lang].view}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-3xl border border-border bg-card p-6 space-y-3">
            <h2 className="text-lg font-bold">{v.accessLogTitle}</h2>
            {accessLog.length === 0 ? (
              <p className="text-sm text-muted-foreground">{v.accessLogEmpty}</p>
            ) : (
              <ul className="divide-y divide-border text-[0.8125rem]">
                {accessLog.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{logLabel(entry.auth_method)}</span>
                    <span className="text-muted-foreground">{dubaiDateTime(entry.viewed_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <section className="rounded-3xl border border-border bg-muted/40 p-6">
        <h2 className="text-base font-bold">{v.uaePassTitle}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{v.uaePassBody}</p>
      </section>

      <DocumentPreviewDialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}
        title={preview ? nameOf(preview.doc) : ""} source={preview?.source ?? { status: "loading" }} onDownloaded={onDownloaded} />

      <Dialog open={Boolean(expiringAlert)} onOpenChange={(o) => !o && setExpiringAlert(null)}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>{v.expiryAlertTitle}</DialogTitle>
          </DialogHeader>
          {expiringAlert && (
            <p className="text-sm leading-relaxed">
              {v.expiryAlertBody(expiringAlert.doc, expiringAlert.expiry, expiringAlert.renewBy)}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}