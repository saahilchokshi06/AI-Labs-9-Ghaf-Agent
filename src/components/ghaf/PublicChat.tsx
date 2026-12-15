import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { NabatLauncher, NabatMark } from "./NabatLauncher";
import { useAppState } from "./app-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getReply, type Intent } from "@/lib/chat";
import { HOME_STRINGS } from "@/lib/home-i18n";
import { STRINGS } from "@/lib/i18n";

type Msg = { from: "bot" | "you"; text: string };

/** Nabat on a page with no chat of its own: holds its own open state. */
export function PublicNabat() {
  const [open, setOpen] = useState(false);
  return <PublicChat open={open} onOpenChange={setOpen} />;
}

/** Public assistant: fixed replies through getReply with no customer context. */
export function PublicChat({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { lang } = useAppState();
  const h = HOME_STRINGS[lang];
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const first = STRINGS[lang].first;
  const ask = (intent: Intent, q: string) => {
    const reply = getReply(intent, q, { lang, toSend: 0, sent: 0, held: 0, audience: "public" });
    setMsgs((m) => [...m, { from: "you", text: q }, { from: "bot", text: reply }]);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); const q = text.trim(); if (!q) return; ask("free_text", q); setText(""); };

  if (!open) return <NabatLauncher onOpen={() => onOpenChange(true)} />;
  return (
    <section role="dialog" aria-label={h.chatTitle} className="fixed bottom-5 end-5 z-40 flex max-h-[80vh] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-2xl border border-border bg-card shadow-xl">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="flex min-w-0 items-center gap-2 font-semibold"><NabatMark className="h-8 w-9 shrink-0" />{h.chatTitle}</h2>
        <button type="button" onClick={() => onOpenChange(false)} aria-label={h.close} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-tint"><X className="h-4 w-4" /></button>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto p-4 text-sm" aria-live="polite">
        <p className="rounded-xl bg-tint p-3">{first}</p>
        {msgs.map((m, i) => (
          <p key={i} className={m.from === "you" ? "ms-8 rounded-xl bg-primary p-3 text-primary-foreground" : "me-8 rounded-xl bg-tint p-3"}>{m.text}</p>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 px-4 pb-2">
        <Button type="button" variant="outline" size="sm" className="h-auto min-h-11" onClick={() => ask("what_to_send", h.chips.docs)}>{h.chips.docs}</Button>
        <Button type="button" variant="outline" size="sm" className="h-auto min-h-11" onClick={() => ask("status", h.chips.review)}>{h.chips.review}</Button>
        <Button type="button" variant="outline" size="sm" className="h-auto min-h-11" onClick={() => ask("person", h.chips.person)}>{h.chips.person}</Button>
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-border p-3">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={h.placeholder} aria-label={h.placeholder} className="min-h-11" />
        <Button type="submit" className="h-auto min-h-11">{h.send}</Button>
      </form>
    </section>
  );
}
