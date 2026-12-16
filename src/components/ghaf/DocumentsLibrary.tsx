import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, FileText, Image as ImageIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { DOCUMENT_GROUPS, type DocumentSlot } from "@/lib/documents";
import { DOCUMENTS_STRINGS, docName, type DocumentsStrings } from "@/lib/documents-i18n";
import { getMyDocumentPreview, getMyDocuments } from "@/lib/documents.functions";
import { getMyMessages } from "@/lib/ticket.functions";
import { ExtraRequestInfo } from "./ExtraRequestInfo";
import { MessageSquare } from "lucide-react";
import { useAppState } from "./app-state";
import { OutcomeBanner } from "./OutcomeBanner";
import { DocumentPreviewDialog } from "./DocumentPreviewDialog";
import { isSentBusinessSlot } from '@/lib/businesses';

export const documentsQueryKey = (customerId: string) => ["documents", customerId] as const;

export function useMyDocuments() {
  const { customerId } = useAppState();
  const fetchDocs = useServerFn(getMyDocuments);
  return useQuery({ queryKey: documentsQueryKey(customerId), queryFn: () => fetchDocs({ data: { customerId } }), enabled: !!customerId, staleTime: 0, refetchOnWindowFocus: true, refetchOnMount: "always" });
}

/** Open officer messages for this customer (one per document at most is shown). */
export function useMyMessages() {
  const { customerId } = useAppState();
  const fn = useServerFn(getMyMessages);
  return useQuery({ queryKey: ["my_messages", customerId], queryFn: () => fn({ data: { customerId } }), enabled: !!customerId && customerId.startsWith("CU-") });
}

export function formatDubai(iso: string, lang: "en" | "ar"): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-AE-u-nu-latn" : "en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function slotLabel(s: DocumentSlot, d: DocumentsStrings): string | null {
  if (s.slots <= 1) return null;
  return s.documentCode === "IDO" ? d.owner(s.slot, s.slots) : s.documentCode === "IDS" ? d.operator(s.slot, s.slots) : `${s.slot} / ${s.slots}`;
}

export function DocumentCard({ s, d, lang, active, onOpen, onUpload, onPerson, readOnly, message }: {
  s: DocumentSlot; d: DocumentsStrings; lang: "en" | "ar"; active: boolean; onOpen: () => void; onUpload?: () => void; onPerson?: () => void; readOnly?: boolean;
  message?: { body: string; createdAt: string } | null;
}) {
  const { customerId } = useAppState();
  const l = s.latest;
  const label = slotLabel(s, d);
  return (
    <li id={`doc-${s.documentCode}-${s.slot}`} className={cn("space-y-3 rounded-2xl border bg-background p-4", active ? "border-primary ring-2 ring-primary/30" : message ? "border-warning" : "border-border")}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{docName(s.documentCode, s.documentType, lang)}</h3>
          {label && <p className="text-[0.8125rem] text-muted-foreground">{label}</p>}
        </div>
        {s.held ? <CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> : null}
      </div>
      {!s.held && <ExtraRequestInfo request={s.extraRequest} />}
      {message && !s.held && (
        <div className="space-y-1 rounded-xl border border-warning/45 bg-warning/15 p-3" role="note" data-testid="officer-message">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-semibold"><MessageSquare className="h-4 w-4 shrink-0" aria-hidden />{d.officerMessage} · {formatDubai(message.createdAt, lang)}</p>
          <p className="whitespace-pre-wrap text-sm">{message.body}</p>
        </div>
      )}
      {s.held ? (
        readOnly
          ? <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-success">{d.heldValid}</p>
              <Button type="button" variant="outline" onClick={onOpen} aria-label={`${d.preview}: ${docName(s.documentCode, s.documentType, lang)}`} className="min-h-11 rounded-full">{d.preview}</Button>
            </div>
          : <p className="text-sm">{d.held} · <Link to="/vault" search={{business:customerId}} onClick={(e) => { const el = document.getElementById("vault-held"); if (el) { e.preventDefault(); el.scrollIntoView({ behavior: "smooth", block: "start" }); } }} className="font-semibold text-primary underline underline-offset-4">{d.openVault}</Link></p>
      ) : !l ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{d.notSent}</p>
          {!readOnly && onUpload && <Button type="button" onClick={onUpload} className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90">{message ? d.sendNewFile : d.upload}</Button>}
        </div>
      ) : (
        <>
          <button type="button" onClick={onOpen} aria-pressed={active} className="flex w-full min-h-11 items-center gap-3 rounded-xl border border-border bg-card p-3 text-start hover:bg-tint">
            {l.mimeType.startsWith("image/") ? <ImageIcon className="h-6 w-6 shrink-0 text-primary" /> : <FileText className="h-6 w-6 shrink-0 text-primary" />}
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{l.fileName}</span>
              <span className="block text-[0.8125rem] text-muted-foreground">{d.uploadedAt} {formatDubai(l.uploadedAt, lang)} · {d.pages(l.pageCount)}</span>
            </span>
          </button>
          {l.outcome && (l.outcome === "fix"
            ? <OutcomeBanner compact result={{ submissionKey: l.id, documentCode: s.documentCode, documentType: s.documentType, outcome: "fix", ruleFailed: l.ruleFailed, cutoffDate: l.cutoffDate, evaluatedOn: "", rule: null }} {...(onPerson ? { onPerson } : {})} />
            : <p className={cn("rounded-xl px-3 py-2 text-sm font-semibold", l.outcome === "passed" ? "bg-success/15 text-success" : "bg-warning/25 text-warning-foreground dark:text-warning")}>{d.result[l.outcome]}</p>)}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.8125rem]"><span className="text-muted-foreground">{d.reviewLabel}: </span><span className="font-semibold">{d.review[l.reviewStatus]}</span></p>
            {!readOnly && ((l.canReplace || message)
              ? onUpload && <Button type="button" variant={message ? "default" : "outline"} onClick={onUpload} className={cn("min-h-11 rounded-full", message && "bg-gold font-semibold text-gold-foreground hover:bg-gold/90")}>{message ? d.sendNewFile : d.replace}</Button>
              : <span className="text-[0.8125rem] text-muted-foreground">{d.locked}</span>)}
          </div>
        </>
      )}
    </li>
  );
}

export function PreviewPane({ title, url, mimeType, onClose, d, isPending, isError }: { title: string; url: string | null; mimeType: string | null; onClose: () => void; d: DocumentsStrings; isPending: boolean; isError: boolean }) {
  return (
    <aside className="space-y-3 rounded-3xl border border-border bg-card p-4 lg:sticky lg:top-24" aria-label={d.previewTitle(title)}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className="text-sm font-semibold">{d.previewTitle(title)}</h2>
        <Button type="button" variant="ghost" onClick={onClose} aria-label={d.close} className="min-h-11 min-w-11"><X /></Button>
      </div>
      {isPending ? <Skeleton className="h-[28rem] w-full rounded-2xl" /> : isError || !url ? <p className="text-sm text-destructive">{d.previewError}</p> : (
        <>
          {mimeType?.startsWith("image/") ? <img src={url} alt={title} className="max-h-[36rem] w-full rounded-2xl object-contain" /> : <iframe src={url} title={title} className="h-[36rem] w-full rounded-2xl border border-border" />}
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">{d.openNewTab}</a>
        </>
      )}
    </aside>
  );
}

export function DocumentsLibrary({ onUpload, onPerson, embedded = false }: { onUpload: (code: string, slot: number) => void; onPerson: () => void; embedded?: boolean }) {
  const { lang, customerId } = useAppState();
  const d = DOCUMENTS_STRINGS[lang];
  const { data, isPending, isError } = useMyDocuments();
  const messages = useMyMessages().data ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const previewFn = useServerFn(getMyDocumentPreview);
  const preview = useQuery({ queryKey: ["doc_preview", customerId, open], queryFn: () => previewFn({ data: { customerId, uploadId: open ?? "" } }), enabled: !!open, staleTime: 240_000, retry: false });

  if (isPending) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-40 w-full rounded-3xl" /><Skeleton className="h-40 w-full rounded-3xl" /></div>;
  if (isError || !data) return <p className="text-destructive">{d.uploadError}</p>;
  const openSlot = data.slots.find((s) => s.latest?.id === open);
  return (
    <div className="grid gap-6">
      <div className="space-y-5">
        {embedded ? <p className="text-[0.8125rem] text-muted-foreground">{d.noDelete}</p> : <header>
          <h1 className="text-3xl font-bold">{d.heading}</h1>
          <p className="mt-1 text-muted-foreground">{d.intro}</p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">{d.noDelete}</p>
        </header>}
        {DOCUMENT_GROUPS.map((g) => {
          const slots = data.slots.filter((s) => (g.codes as readonly string[]).includes(s.documentCode));
          if (!slots.length) return null;
          const sent = slots.filter(isSentBusinessSlot).length;
          return (
            <section key={g.key} className="space-y-3 rounded-3xl border border-border bg-card p-5" aria-labelledby={`grp-${g.key}`}>
              <div>
                <h2 id={`grp-${g.key}`} className="text-lg font-bold">{d.groups[g.key].title} · <span className="font-semibold text-primary">{d.sentCount(sent, slots.length)}</span></h2>
                <p className="text-sm text-muted-foreground">{d.groups[g.key].desc}</p>
              </div>
              <ul className="space-y-3">
                {slots.map((s) => (
                  <DocumentCard key={`${s.documentCode}:${s.slot}`} s={s} d={d} lang={lang} active={!!open && s.latest?.id === open}
                    onOpen={() => setOpen(s.latest?.id ?? null)} onUpload={() => onUpload(s.documentCode, s.slot)} onPerson={onPerson}
                    message={s.held ? null : (messages.find((m) => m.documentCode === s.documentCode) ?? null)} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <DocumentPreviewDialog open={Boolean(open && openSlot?.latest)} onOpenChange={(o) => !o && setOpen(null)}
        title={openSlot ? docName(openSlot.documentCode, openSlot.documentType, lang) : ""}
        source={preview.isError ? { status: "error" } : preview.data && openSlot?.latest
          ? { status: "file", url: preview.data.url, mimeType: preview.data.mimeType, fileName: openSlot.latest.fileName } : { status: "loading" }} />
    </div>
  );
}
