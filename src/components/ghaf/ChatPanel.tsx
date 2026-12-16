import { Fragment, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { RotateCcw, Send, ThumbsDown, ThumbsUp, Minus, X } from "lucide-react";
import { TreeLogo } from "./TreeLogo";
import { useAppState } from "./app-state";
import { OutcomeBanner } from "./OutcomeBanner";
import { OfficerMessages, type OfficerMessage } from "./OfficerMessages";
import { BookCallButton, CallPicker, MyCalls, progressText, type CallPickerMode } from "./BookCallDialog";
import { saveChatFeedback } from "@/lib/customer-extras.functions";
import type { CheckResult } from "@/lib/document-check";
import { isHandoverRequest } from "@/lib/handover";
import { getReply, type Intent } from "@/lib/chat";
import { cn } from "@/lib/utils";
import type { ExtraRequest } from "@/lib/document-setup";
import { docName } from "@/lib/documents-i18n";
import { Button } from "@/components/ui/button";

/** After these the customer starts typing; officer messages sit between the two. */
const OPENING = /^(intro|doc|extra)-/;

interface Msg {
  id: string;
  from: "bot" | "me";
  text: string;
  result?: CheckResult;
}

export function ChatPanel({ toSend, sent, held, empty = false, locked = false, extraRequests = [], officerMessages = [], onMinimise, onClose }: { toSend: number; sent: number; held: number; empty?: boolean; locked?: boolean; extraRequests?: (ExtraRequest & { documentName: string })[]; officerMessages?: OfficerMessage[]; onMinimise?: () => void; onClose?: () => void }) {
  const { t, lang, customerId, currentCustomer, checkEvents, personRequests, requestPerson, handoverError, handoverBusy } = useAppState();
  const sendFeedback = useServerFn(saveChatFeedback);
  const [ratings, setRatings] = useState<Record<string, "up" | "down">>({});
  const eventReply = (result: (typeof checkEvents)[number]): Msg => ({
    id: `doc-${result.submissionKey}`,
    from: "bot",
    text: getReply("document_result", "", { lang, toSend, sent, held, result }),
    result,
  });
  // review-prep: disclosure, counts (Y = all to send), who decides. Then stop.
  const intro = (): Msg[] => locked
    ? [{ id: "intro-1", from: "bot", text: t.first }, { id: "intro-locked", from: "bot", text: t.profileFirst }]
    : empty
    ? [{ id: "intro-1", from: "bot", text: t.first }, { id: "intro-empty", from: "bot", text: t.noRows }]
    : [
        { id: "intro-1", from: "bot", text: t.first },
        { id: "intro-2", from: "bot", text: t.second(held, Math.max(0,toSend-sent)) },
        { id: "intro-3", from: "bot", text: t.whoDecides },
        ...checkEvents.map(eventReply),
        ...extraRequests.map(r => ({ id: `extra-${r.id}`, from: "bot" as const, text: getReply("extra_request", "", { lang, toSend, sent, held, extraDocument: { name: docName(r.documentCode, r.documentName, lang), reason: lang === "ar" ? r.reasonAr : r.reasonEn } }) })),
        ...(personRequests > 0 ? [{ id: "pr-me", from: "me" as const, text: t.chips.person }, { id: "pr-bot", from: "bot" as const, text: getReply("person", t.chips.person, { lang, toSend, sent, held }) }] : []),
      ];
  const [msgs, setMsgs] = useState<Msg[]>(intro);
  const [text, setText] = useState("");
  const [picker, setPicker] = useState<CallPickerMode | null>(null);
  const lastQuestion = [...msgs].reverse().find((m) => m.from === "me")?.text;
  const endRef = useRef<HTMLDivElement>(null);
  const displayedEvents = useRef(new Set(checkEvents.map((r) => r.submissionKey)));

  const displayedPersonRequests = useRef(personRequests);
  useEffect(() => {
    if (personRequests > displayedPersonRequests.current) {
      const seq = personRequests;
      setMsgs((m) => [...m, { id: `pr-me-${seq}`, from: "me", text: t.chips.person }, { id: `pr-bot-${seq}`, from: "bot", text: getReply("person", t.chips.person, { lang, toSend, sent, held }) }]);
    }
    displayedPersonRequests.current = personRequests;
  }, [personRequests, lang, toSend, sent, held, t]);

  // Update the one live count line without discarding an existing conversation.
  useEffect(() => {
    setMsgs(previous=>previous.map(message=>message.id==='intro-2'?{...message,text:t.second(held,Math.max(0,toSend-sent))}:message));
  },[sent,toSend,held,t]);

  // Restart when the customer or language changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setMsgs(intro());
    displayedEvents.current = new Set(checkEvents.map((r) => r.submissionKey));
  }, [customerId, lang, held, toSend, empty, locked, extraRequests.map(r => r.id).join(",")]);
  useEffect(() => {
    const unseen = checkEvents.filter((r) => !displayedEvents.current.has(r.submissionKey));
    if (!unseen.length) return;
    unseen.forEach((r) => displayedEvents.current.add(r.submissionKey));
    setMsgs((previous) => [...previous, ...unseen.map(eventReply)]);
  }, [checkEvents, lang]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [msgs, officerMessages.length]);
  const lastOpening = msgs.reduce((at, m, i) => (OPENING.test(m.id) ? i : at), -1);

  const ask = async (intent: Intent, userText: string) => {
    try {
      const reply = intent === 'person' || (intent === 'free_text' && isHandoverRequest(userText))
        ? await requestPerson({ text: userText, source: 'chat', publish: false })
        : getReply(intent, userText, { lang, toSend, sent, held, ownId: customerId, ownBusiness: currentCustomer?.business_name ?? null, profileLocked: locked });
      const key = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setMsgs((m) => [...m, { id: `me-${key}`, from: "me", text: userText }, { id: `bot-${key}`, from: "bot", text: reply }]);
      if (intent === "free_text") setText("");
    } catch { /* Shared retryable save error; never claim an unrecorded handover. */ }
  };

  const rate = (messageKey: string, rating: "up" | "down") => {
    setRatings((prev) => ({ ...prev, [messageKey]: rating }));
    if (!customerId) return;
    void sendFeedback({
      data: { customerId: customerId, messageKey, rating, lang },
    }).catch(() => {});
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
      <div className="flex items-center gap-3 border-b border-border p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-lime">
          <TreeLogo />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{t.assistant}</p>
          <p className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-primary" /> {t.aiAssistant}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setMsgs(intro())}
          aria-label={t.restart}
          title={t.restart}
          className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
        {onMinimise && (
          <Button type="button" variant="ghost" size="icon" onClick={onMinimise} aria-label={t.minimiseChat} title={t.minimiseChat}
            className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border text-muted-foreground hover:text-foreground">
            <Minus className="h-4 w-4" />
          </Button>
        )}
        {onClose && (
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label={t.closeChat} title={t.closeChat}
            className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {msgs.map((m, i) => (
          <Fragment key={m.id}>
          <div className={cn("flex flex-col", m.from === "me" ? "items-end" : "items-start")}>
            {m.result ? (
              <div className="w-full max-w-[92%]">
                <OutcomeBanner result={m.result} compact />
              </div>
            ) : (
              <p
                className={cn(
                  "max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                  m.from === "me" ? "bg-tint text-foreground" : "bg-muted text-foreground",
                )}
              >
                {m.text}
              </p>
            )}
            {m.from === "bot" && (
              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  aria-label={t.feedbackHelpful}
                  aria-pressed={ratings[m.id] === "up"}
                  onClick={() => rate(m.id, "up")}
                  className={cn(
                    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted",
                    ratings[m.id] === "up" && "text-success",
                  )}
                >
                  <ThumbsUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={t.feedbackNotHelpful}
                  aria-pressed={ratings[m.id] === "down"}
                  onClick={() => rate(m.id, "down")}
                  className={cn(
                    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted",
                    ratings[m.id] === "down" && "text-destructive",
                  )}
                >
                  <ThumbsDown className="h-4 w-4" />
                </button>
                {ratings[m.id] && <span className="text-[0.8125rem] text-muted-foreground">{t.feedbackSaved}</span>}
              </div>
            )}
          </div>
          {i === lastOpening && <OfficerMessages messages={officerMessages} />}
          </Fragment>
        ))}
        <MyCalls onChange={(call) => setPicker({ kind: "change", call })} />
        <div ref={endRef} />
      </div>
      <div className="space-y-3 border-t border-border p-4">
        {handoverError && <p role="alert" className="text-sm text-destructive">{t.handoverError}</p>}
        <div className="flex flex-wrap gap-2">
          {(["what_to_send", "status", "person"] as const).map((k) => (
            <Button
              key={k}
              variant="outline"
              type="button"
              disabled={handoverBusy}
              onClick={() => { void ask(k, t.chips[k]); }}
              className="min-h-11 rounded-full border border-border bg-background px-3.5 py-2 text-[0.8125rem] font-medium hover:bg-tint"
            >
              {t.chips[k]}
            </Button>
          ))}
          <BookCallButton sent={sent} total={toSend} held={held} onOpen={setPicker} />
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = text.trim();
            if (!v) return;
            void ask("free_text", v);
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            className="min-h-11 min-w-0 flex-1 rounded-full border border-input bg-background px-4 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring"
          />
          <Button
            type="submit"
            disabled={handoverBusy}
            className="flex min-h-11 items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-sm font-semibold text-gold-foreground hover:bg-gold/90"
          >
            <Send className="h-4 w-4 rtl:-scale-x-100" /> {t.send}
          </Button>
        </form>
      </div>
      {picker && (
        <div className="absolute inset-0 z-20 flex items-end bg-foreground/25 p-3" onKeyDown={(e) => { if (e.key === "Escape") setPicker(null); }}>
          <div role="dialog" aria-modal="true" aria-label={picker.kind === "change" ? t.call.changeTitle : t.call.title} className="max-h-full w-full overflow-y-auto rounded-3xl bg-card p-4 shadow-xl">
            <CallPicker mode={picker} question={lastQuestion} progress={progressText(sent, toSend, held)} onDone={() => setPicker(null)} onClose={() => setPicker(null)} />
          </div>
        </div>
      )}
    </div>
  );
}
