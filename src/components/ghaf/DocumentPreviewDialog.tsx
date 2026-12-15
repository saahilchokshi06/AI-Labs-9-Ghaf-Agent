import { useEffect, useState } from "react";
import { Download, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENTS_STRINGS } from "@/lib/documents-i18n";
import { useAppState } from "./app-state";

/** What the popup shows: a real file, or a marked sample page for a document Ghaf holds but this prototype has no copy of. */
export type PreviewSource =
  | { status: "loading" }
  | { status: "error" }
  | { status: "file"; url: string; mimeType: string; fileName: string }
  | { status: "sample"; code: string; docName: string; customerId: string; validUntil: string | null };

/**
 * One popup for every document preview: the page itself, then Download.
 * onDownloaded runs after a download starts (the vault logs it).
 */
export function DocumentPreviewDialog({ open, onOpenChange, title, source, onDownloaded }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; source: PreviewSource; onDownloaded?: () => void;
}) {
  const { lang } = useAppState();
  const d = DOCUMENTS_STRINGS[lang];
  const sample = useSampleImage(open && source.status === "sample" ? source : null, lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => { if (!open) { setBusy(false); setError(false); } }, [open]);

  const shown = source.status === "file" ? { url: source.url, mimeType: source.mimeType, fileName: source.fileName }
    : source.status === "sample" && sample ? { url: sample, mimeType: "image/png", fileName: `ghaf-demo-sample-${source.code.toLowerCase()}.png` }
    : null;

  const download = async () => {
    if (!shown) return;
    setBusy(true); setError(false);
    try {
      await saveFile(shown.url, shown.fileName);
      onDownloaded?.();
    } catch {
      setError(true);
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[calc(100vw-2rem)] max-w-3xl flex-col gap-4 rounded-3xl p-5 sm:p-6" data-testid="document-preview">
        <DialogHeader className="pe-8 text-start">
          <DialogTitle className="text-lg">{title}</DialogTitle>
          <DialogDescription className="truncate">{shown?.fileName ?? d.preview}</DialogDescription>
        </DialogHeader>
        {source.status === "sample" && (
          <p className="flex items-start gap-2 rounded-2xl bg-warning/15 px-3 py-2 text-[0.8125rem]" role="note">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{d.sampleNote}
          </p>
        )}
        <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-border bg-muted/40">
          {source.status === "error" ? <p className="p-6 text-sm text-destructive">{d.previewError}</p>
            : !shown ? <Skeleton className="h-[60vh] w-full rounded-2xl" />
            : shown.mimeType.startsWith("image/") ? <img src={shown.url} alt={d.previewTitle(title)} className="mx-auto max-h-[64vh] w-auto object-contain" />
            : <iframe src={shown.url} title={d.previewTitle(title)} className="h-[64vh] w-full rounded-2xl bg-card" />}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {error && <p role="alert" className="me-auto text-sm text-destructive">{d.downloadError}</p>}
          {shown && source.status === "file" && (
            <a href={shown.url} target="_blank" rel="noreferrer" className="me-auto inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">{d.openNewTab}</a>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-11 rounded-full">{d.close}</Button>
          <Button type="button" onClick={() => void download()} disabled={!shown || busy} className="min-h-11 rounded-full font-semibold">
            <Download className="h-4 w-4" />{busy ? d.downloading : d.download}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Save under the file's own name. Falls back to a new tab when the file host refuses a direct read. */
async function saveFile(url: string, fileName: string): Promise<void> {
  let href = url; let revoke = false;
  if (!url.startsWith("blob:") && !url.startsWith("data:")) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      href = URL.createObjectURL(await res.blob()); revoke = true;
    } catch {
      if (!window.open(url, "_blank", "noopener")) throw new Error("blocked");
      return;
    }
  }
  const a = document.createElement("a");
  a.href = href; a.download = fileName; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  if (revoke) setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** Draws a plainly marked sample page (A4 proportions) for a held document with no file. */
function useSampleImage(src: Extract<PreviewSource, { status: "sample" }> | null, lang: "en" | "ar"): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const key = src ? `${src.code}|${src.docName}|${src.customerId}|${src.validUntil}|${lang}` : "";
  useEffect(() => {
    if (!src) { setUrl(null); return; }
    const W = 794, H = 1123;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rtl = lang === "ar";
    const font = (size: number, weight = 400) => `${weight} ${size}px "Segoe UI", Tahoma, Arial, sans-serif`;
    const x0 = rtl ? W - 64 : 64;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#1f4d3a"; ctx.fillRect(0, 0, W, 120);
    ctx.direction = rtl ? "rtl" : "ltr"; ctx.textAlign = rtl ? "right" : "left";
    ctx.fillStyle = "#ffffff"; ctx.font = font(34, 700);
    ctx.fillText(rtl ? "بنك الغاف" : "Ghaf Bank", x0, 74);
    ctx.fillStyle = "#b42318"; ctx.font = font(22, 700);
    ctx.fillText(rtl ? "نموذج تجريبي · ليس مستنداً حقيقياً" : "DEMO SAMPLE · NOT A REAL DOCUMENT", x0, 180);
    ctx.fillStyle = "#16211d"; ctx.font = font(36, 700);
    wrap(ctx, src.docName, x0, 250, W - 128, 46);
    ctx.font = font(22); ctx.fillStyle = "#3d4a45";
    // Codes and dates stay left-to-right inside Arabic lines.
    const iso = (v: string) => `\u2066${v}\u2069`;
    const lines = [
      `${rtl ? "رمز المستند" : "Document code"}: ${iso(src.code)}`,
      `${rtl ? "العميل" : "Customer"}: ${iso(src.customerId)}`,
      `${rtl ? "سارٍ حتى" : "Valid until"}: ${src.validUntil ? iso(src.validUntil) : (rtl ? "بلا تاريخ انتهاء" : "No expiry date")}`,
    ];
    lines.forEach((l, i) => ctx.fillText(l, x0, 380 + i * 40));
    ctx.fillStyle = "#e7ece9";
    for (let i = 0; i < 9; i++) ctx.fillRect(64, 540 + i * 44, i % 3 === 2 ? 420 : W - 128, 16);
    ctx.save(); ctx.translate(W / 2, H / 2 + 120); ctx.rotate(-Math.PI / 6);
    ctx.textAlign = "center"; ctx.fillStyle = "rgba(180, 35, 24, 0.12)"; ctx.font = font(120, 800);
    ctx.fillText(rtl ? "نموذج" : "SAMPLE", 0, 0); ctx.restore();
    ctx.fillStyle = "#6b7671"; ctx.font = font(18);
    ctx.fillText(rtl ? "نموذج أولي لبنك الغاف. يحتفظ البنك بالمستند الأصلي." : "Ghaf Bank prototype. The bank holds the original document.", x0, H - 60);
    let made: string | null = null;
    canvas.toBlob((blob) => { if (blob) { made = URL.createObjectURL(blob); setUrl(made); } }, "image/png");
    return () => { if (made) URL.revokeObjectURL(made); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return url;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  let line = ""; let yy = y;
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > max && line) { ctx.fillText(line, x, yy); line = word; yy += lh; } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}
