import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { askStaffAI, getStaffAiStatus, setStaffAi } from '@/lib/ai-assist.functions';
import { AI_STRINGS } from '@/lib/ai-assist-i18n';
import type { AskAnswer } from '@/lib/ai-assist';

/** Staff-only. Drafts and explains; never sends. onUse fills the officer's message box when one is open. */
export function StaffAskAI({ lang, customerId, draftLang, onUse }: { lang: 'en' | 'ar'; customerId?: string; draftLang?: 'en' | 'ar'; onUse?: ((text: string) => void) | null }) {
  const t = AI_STRINGS[lang];
  const ask = useServerFn(askStaffAI);
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState(false);
  const [used, setUsed] = useState(false);
  const m = useMutation({ mutationFn: (question: string) => ask({ data: { question, ...(customerId ? { customerId } : {}), lang: draftLang ?? lang } }) as Promise<AskAnswer>, onSuccess: () => { setCopied(false); setUsed(false); }, onSettled: () => { void qc.invalidateQueries({ queryKey: ['staff_ai_status'] }); } });
  const qc = useQueryClient();
  const fetchStatus = useServerFn(getStaffAiStatus);
  const switchFn = useServerFn(setStaffAi);
  const status = useQuery({ queryKey: ['staff_ai_status'], queryFn: () => fetchStatus(), staleTime: 0, refetchOnWindowFocus: true });
  const flip = useMutation({ mutationFn: (on: boolean) => switchFn({ data: { on } }), onSettled: () => qc.invalidateQueries({ queryKey: ['staff_ai_status'] }) });
  const s = status.data;
  const capped = !!s && s.used >= s.cap;
  const a = m.data;
  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-5" aria-labelledby="ask-ai-h">
      <h2 id="ask-ai-h" className="flex items-center gap-2 text-lg font-bold"><Sparkles className="size-5 shrink-0 text-primary" aria-hidden />{t.title}</h2>
      <p className="text-[0.8125rem] text-muted-foreground">{t.note}</p>
      {status.isError && <p role="alert" className="text-sm text-destructive">{t.statusError}</p>}
      {s && (
        <div className="flex flex-wrap items-center gap-2" data-testid="ai-status">
          <p role="status" className={!s.on || capped ? 'rounded-2xl bg-warning/15 px-3 py-2 text-sm font-semibold' : 'text-[0.75rem] text-muted-foreground'}>{!s.on ? t.off : capped ? t.capReached(s.cap) : t.left(s.used, s.cap)}</p>
          {s.canSwitch && <Button type="button" variant="outline" size="sm" className="min-h-9 rounded-full" disabled={flip.isPending} onClick={() => flip.mutate(!s.on)}>{s.on ? t.turnOff : t.turnOn}</Button>}
        </div>
      )}
      {flip.error && <p role="alert" className="text-sm text-destructive">{flip.error instanceof Error ? flip.error.message : 'Error'}</p>}
      {s?.on && <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2 && !m.isPending) m.mutate(q.trim()); }}>
        <label className="block space-y-1 text-sm">
          <span className="text-[0.8125rem] font-semibold text-muted-foreground">{t.label}</span>
          <Textarea value={q} onChange={(e) => setQ(e.target.value)} rows={2} maxLength={500} placeholder={t.placeholder} />
        </label>
        <Button type="submit" disabled={m.isPending || capped || q.trim().length < 2}>{m.isPending ? t.thinking : t.send}</Button>
      </form>}
      {m.error && <p role="alert" className="text-sm text-destructive">{m.error instanceof Error ? m.error.message : 'Error'}</p>}
      {a && (
        <div className="space-y-2 rounded-2xl border border-border bg-tint p-4" data-testid="ai-answer">
          <span className="inline-block rounded-full bg-primary px-2.5 py-0.5 text-[0.75rem] font-semibold text-primary-foreground">{t.badge}</span>
          <p dir="auto" className="whitespace-pre-wrap text-sm">{a.answer}</p>
          <p className="text-[0.75rem] text-muted-foreground"><span className="font-semibold">{t.source} </span>{a.sources.join(' · ')}</p>
          {a.kind === 'draft' && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => { void navigator.clipboard.writeText(a.answer).then(() => setCopied(true)); }}>{copied ? t.copied : t.copy}</Button>
              {onUse !== undefined && <Button type="button" variant="outline" disabled={!onUse} onClick={() => { onUse?.(a.answer); setUsed(true); }}>{used ? t.used : t.use}</Button>}
            </div>
          )}
          {a.kind === 'draft' && onUse === null && <p className="text-[0.75rem] text-muted-foreground">{t.useHint}</p>}
        </div>
      )}
    </section>
  );
}
