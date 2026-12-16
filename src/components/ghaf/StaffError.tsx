import { Link, useRouter } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { useAppState } from './app-state';
import { TopBar } from './TopBar';

const TEXT = {
  en: { title: 'This page could not be loaded', body: 'Try again, or go back to My Workspace.', again: 'Try again', home: 'My Workspace' },
  ar: { title: 'تعذر تحميل هذه الصفحة', body: 'حاول مرة أخرى أو ارجع إلى مساحة عملي.', again: 'حاول مرة أخرى', home: 'مساحة عملي' },
} as const;

/** A staff page that failed to load. Keeps the top bar and a way out. */
export function StaffError({ reset }: { reset?: () => void }) {
  const { lang } = useAppState();
  const router = useRouter();
  const t = TEXT[lang];
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-6">
        <section role="alert" className="space-y-4 rounded-3xl border border-border bg-card p-8">
          <h1 className="text-2xl font-extrabold">{t.title}</h1>
          <p className="text-sm text-muted-foreground">{t.body}</p>
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11 rounded-full" onClick={() => { reset?.(); void router.invalidate(); }}>{t.again}</Button>
            <Button asChild variant="outline" className="min-h-11 rounded-full"><Link to="/staff" search={{}}>{t.home}</Link></Button>
          </div>
        </section>
      </main>
    </div>
  );
}
