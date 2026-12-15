import { useState, type FormEvent } from "react";
import { MessageCircle, X } from "lucide-react";
import { useAppState } from "./app-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getReply, type Intent } from "@/lib/chat";
import { HOME_STRINGS } from "@/lib/home-i18n";
import { STRINGS } from "@/lib/i18n";

type Msg = { from: "bot" | "you"; text: string };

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

  if (!open) {
    return (
      <button type="button" onClick={() => onOpenChange(true)} className="fixed bottom-4 end-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-start shadow-lg hover:bg-tint">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tint text-primary"><MessageCircle className="h-5 w-5" /></span>
        <span className="min-w-0"><span className="block text-sm font-semibold">{h.bubbleTitle}</span><span className="block text-[0.75rem] text-muted-foreground">{h.bubbleSub}</span></span>
      </button>
    );
  }
  return (
    <section role="dialog" aria-label={h.chatTitle} className="fixed bottom-4 end-4 z-40 flex max-h-[80vh] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-2xl border border-border bg-card shadow-xl">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="min-w-0 font-semibold">{h.chatTitle}</h2>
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
