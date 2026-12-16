import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENT_GROUPS } from "@/lib/documents";
import { DOCUMENTS_STRINGS, docName } from "@/lib/documents-i18n";
import { getCustomerDocumentsForStaff, getDocumentPreviewForStaff } from "@/lib/documents.functions";
import type { DocumentSlot } from "@/lib/documents";
import { useAppState } from "./app-state";
import { DocumentPreviewDialog } from "./DocumentPreviewDialog";
import { DocumentCard, PreviewPane, formatDubai } from "./DocumentsLibrary";

/** Staff view of a customer's Documents page, with every earlier version kept for audit. */
export function StaffCustomerDocuments({ customerId }: { customerId: string }) {
  const { lang } = useAppState();
  const d = DOCUMENTS_STRINGS[lang];
  const fetchDocs = useServerFn(getCustomerDocumentsForStaff);
  const previewFn = useServerFn(getDocumentPreviewForStaff);
  const { data, isPending } = useQuery({ queryKey: ["staff_docs", customerId], queryFn: () => fetchDocs({ data: { customerId } }) });
  const [open, setOpen] = useState<string | null>(null);
  const [held, setHeld] = useState<DocumentSlot | null>(null);
  const preview = useQuery({ queryKey: ["staff_preview", customerId, open], queryFn: () => previewFn({ data: { customerId, uploadId: open ?? "" } }), enabled: !!open, retry: false });
  if (isPending) return <Skeleton className="h-48 w-full rounded-3xl" />;
  if (!data) return null;
  const openRow = data.uploads.find((u) => u.id === open);
  const versionsLabel = lang === "ar" ? "كل الإصدارات (للتدقيق)" : "All versions (audit)";
  const latestLabel = lang === "ar" ? "الأحدث" : "Latest";
  const earlierLabel = lang === "ar" ? "إصدار سابق" : "Earlier version";
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        {DOCUMENT_GROUPS.map((g) => {
          const slots = data.slots.filter((s) => (g.codes as readonly string[]).includes(s.documentCode));
          if (!slots.length) return null;
          return (
            <section key={g.key} className="space-y-3 rounded-3xl border border-border bg-card p-5">
              <h3 className="text-lg font-bold">{d.groups[g.key].title}</h3>
              <ul className="space-y-3">
                {slots.map((s) => <DocumentCard key={`${s.documentCode}:${s.slot}`} s={s} d={d} lang={lang} readOnly active={!!open && s.latest?.id === open} onOpen={() => (s.held ? setHeld(s) : setOpen(s.latest?.id ?? null))} />)}
              </ul>
            </section>
          );
        })}
        {data.uploads.length > 0 && (
          <section className="space-y-2 rounded-3xl border border-border bg-card p-5">
            <h3 className="text-lg font-bold">{versionsLabel}</h3>
            <ul className="divide-y divide-border">
              {data.uploads.map((u) => (
                <li key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">{u.documentCode}{u.slot > 1 ? ` · ${u.slot}` : ""} · {u.fileName}</p>
                    <p className="text-[0.8125rem] text-muted-foreground">{formatDubai(u.uploadedAt, lang)} · {d.pages(u.pageCount)} · {u.isLatest ? latestLabel : earlierLabel}</p>
                  </div>
                  <Button type="button" variant="outline" className="min-h-11" onClick={() => setOpen(u.id)}>{d.preview}</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {open && openRow && <PreviewPane title={openRow.fileName} url={preview.data?.url ?? null} mimeType={preview.data?.mimeType ?? null} onClose={() => setOpen(null)} d={d} isPending={preview.isPending} isError={preview.isError} />}
      <DocumentPreviewDialog open={Boolean(held)} onOpenChange={(o) => !o && setHeld(null)} title={held ? docName(held.documentCode, held.documentType, lang) : ""}
        source={held ? { status: "sample", code: held.documentCode, docName: docName(held.documentCode, held.documentType, lang), customerId, validUntil: data.held[held.documentCode]?.expires ?? null, issued: data.held[held.documentCode]?.issued ?? null, business: data.business, person: data.person } : { status: "loading" }} />
    </div>
  );
}
