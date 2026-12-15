import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { bookCallback } from "@/lib/customer-extras.functions";
import { getCallbackSlots } from "@/lib/working-hours";
import { useAppState } from "./app-state";

export function BookCallButton({
  sent,
  total,
  held,
  variant = "outline",
}: {
  sent: number;
  total: number;
  held: number;
  variant?: "outline" | "default";
}) {
  const { t, lang, customerId } = useAppState();
  const [open, setOpen] = useState(false);
  const slots = useMemo(() => getCallbackSlots(new Date(), 16), []);
  const [slot, setSlot] = useState(slots[0] ?? "");
  const [callLang, setCallLang] = useState<"en" | "ar">(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<{ code: string; slot: string } | null>(null);
  const bookFn = useServerFn(bookCallback);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot || !customerId) return;
    setBusy(true);
    setError("");
    try {
      const progressSummary = `${sent}/${total} sent, ${held} held`;
      const res = await bookFn({
        data: {
          customerId: customerId,
          slot,
          language: callLang,
          progressSummary,
        },
      });
      setBooked({ code: res.ticketCode, slot });
    } catch {
      setError(t.handoverError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant={variant}
        onClick={() => { setBooked(null); setError(""); setCallLang(lang); setOpen(true); }}
        className="min-h-11 rounded-full"
      >
        <PhoneCall className="h-4 w-4 shrink-0" />
        {t.bookCall}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>{t.bookCallTitle}</DialogTitle>
          </DialogHeader>
          {booked ? (
            <div role="status" className="space-y-4 rounded-2xl border border-success/40 bg-success/10 p-4 text-sm">
              <p className="font-semibold">{t.bookCallBooked(booked.code, booked.slot)}</p>
              <Button type="button" onClick={() => setOpen(false)} className="min-h-11 rounded-full">
                {t.prevDoc}
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <p className="text-sm text-muted-foreground">{t.bookCallSub}</p>
              <div className="space-y-2">
                <label htmlFor="callback-slot" className="text-[0.8125rem] font-semibold">
                  {t.bookCallSlot}
                </label>
                <select
                  id="callback-slot"
                  value={slot}
                  onChange={(e) => setSlot(e.target.value)}
                  className="min-h-11 w-full rounded-2xl border border-input bg-background px-3 py-2 text-sm"
                >
                  {slots.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <p className="text-[0.8125rem] font-semibold">{t.bookCallLang}</p>
                <div className="flex flex-wrap gap-2">
                  {(["en", "ar"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setCallLang(l)}
                      aria-pressed={callLang === l}
                      className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                        callLang === l ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"
                      }`}
                    >
                      {l === "en" ? "English" : "العربية"}
                    </button>
                  ))}
                </div>
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button
                type="submit"
                disabled={busy}
                className="min-h-11 w-full rounded-full bg-gold text-gold-foreground hover:bg-gold/90 font-semibold"
              >
                {t.bookCallConfirm}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}