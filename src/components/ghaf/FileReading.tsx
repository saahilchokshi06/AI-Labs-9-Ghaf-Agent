import { useEffect, useRef } from 'react';
import { AlertCircle, Camera, LoaderCircle, MessageCircle, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Clarity, Problem, SavedConfirmation } from '@/lib/file-reading';
import { FILE_READING_STRINGS } from '@/lib/file-reading-i18n';
import { CHECK_STRINGS } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useAppState } from './app-state';

/** Shown while the file is checked. The customer can always type the dates instead. */
export function FileReadingStatus({ onSkip }: { onSkip?: (() => void) | undefined }) {
  const s = FILE_READING_STRINGS[useAppState().lang];
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-tint px-4 py-3 text-sm" data-testid="reading-file">
      <LoaderCircle className="size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
      <div className="min-w-0 flex-1"><p className="font-semibold">{s.reading}</p><p className="text-[0.8125rem] text-muted-foreground">{s.readingNote}</p></div>
      {onSkip && <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={onSkip}>{s.skip}</Button>}
    </div>
  );
}

/** The file can't be used: says what is wrong, what to do, and offers a person. */
export function UnclearFile({ problems, onPhoto, onFile, onPerson }: { problems: Problem[]; onPhoto: () => void; onFile: () => void; onPerson: () => void }) {
  const s = FILE_READING_STRINGS[useAppState().lang];
  const box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.scrollIntoView?.({ block: 'center' }); }, [problems]); // it can open below the screen
  return (
    <section ref={box} role="alert" data-testid="unclear-file" className="space-y-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0 space-y-1.5 text-sm">
          <p className="font-bold">{s.unclearTitle}</p>
          {problems.map((p) => <p key={p}>{s.problems[p]}</p>)}
          <p className="text-muted-foreground">{s.unclearRule}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-11 rounded-full" onClick={onPhoto}><Camera />{s.newPhoto}</Button>
        <Button type="button" variant="outline" className="min-h-11 rounded-full bg-background" onClick={onFile}><Upload />{s.newFile}</Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-destructive/20 pt-3">
        <p className="text-[0.8125rem] text-muted-foreground">{s.personLead}</p>
        <Button type="button" variant="ghost" className="min-h-11 rounded-full" onClick={onPerson}><MessageCircle />{s.person}</Button>
      </div>
    </section>
  );
}

/** The file can be sent, but something may be wrong: hard to read in places, or another kind of document. */
export function ReadingWarning({ clarity, problems }: { clarity: Clarity; problems: Problem[] }) {
  const s = FILE_READING_STRINGS[useAppState().lang];
  if (clarity !== 'partly' && !problems.includes('wrong_document')) return null;
  return (
    <p role="note" data-testid="reading-partly" className="rounded-2xl bg-warning/15 px-4 py-3 text-sm"><span className="font-semibold">{s.aiLabel}: </span>{clarity === 'partly' && `${s.partly} `}{problems.map((p) => s.problems[p]).join(' ')}</p>
  );
}

/** For the officer: the date the AI read next to the date the customer sent. */
export function StaffFileReading({ reading }: { reading: SavedConfirmation }) {
  const { lang } = useAppState();
  const s = FILE_READING_STRINGS[lang].staff, label = FILE_READING_STRINGS[lang].aiLabel;
  const day = (iso: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
  return (
    <section className="space-y-2 rounded-2xl border border-border bg-muted/30 p-4 text-sm" data-testid="staff-file-reading">
      <h3 className="flex flex-wrap items-center gap-2 font-bold">{s.title}<span className="rounded-full bg-primary px-2 py-0.5 text-[0.75rem] font-semibold text-primary-foreground">{label}</span></h3>
      {reading.wrongDocument && <p className="rounded-xl bg-warning/15 px-3 py-2">{s.wrongDocument}</p>}
      {reading.clarity === 'partly' && <p className="rounded-xl bg-warning/15 px-3 py-2">{s.partly}</p>}
      {reading.dates.length === 0 && <p>{s.noDates}</p>}
      {reading.dates.map((d) => (
        <p key={d.key} className={cn('rounded-xl px-3 py-2', d.customer === d.read ? 'bg-success/10' : 'bg-warning/15')}>
          <span className="font-semibold">{CHECK_STRINGS[lang][d.key]}: </span>
          {d.customer === d.read ? s.same(day(d.read)) : d.customer ? s.changed(day(d.read), day(d.customer)) : s.unsure(day(d.read))}
        </p>
      ))}
      <p className="text-[0.8125rem] text-muted-foreground">{s.note}</p>
      <p className="text-[0.75rem] text-muted-foreground">{s.source}</p>
    </section>
  );
}
