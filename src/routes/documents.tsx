import { ruleText } from '@/lib/rule-text';
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BackBar } from "@/components/ghaf/BackBar";
import { PublicNabat } from "@/components/ghaf/PublicChat";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { TopBar } from "@/components/ghaf/TopBar";
import { useAppState } from "@/components/ghaf/app-state";
import { getPublicRules } from "@/lib/required-docs.functions";
import { groupRules } from "@/lib/required-docs";
import { HOME_STRINGS } from "@/lib/home-i18n";
import { RequiredDocsWizard } from "@/components/ghaf/RequiredDocsWizard";

const rulesQuery = queryOptions({ queryKey: ["public-rules"], queryFn: () => getPublicRules(), staleTime: 5 * 60_000 });
const TITLE = "Required documents · Ghaf Bank";
const DESC = "Which documents a business sends to Ghaf Bank, with the rule for each one.";

export const Route = createFileRoute("/documents")({
  head: () => ({
    meta: [
      { title: TITLE }, { name: "description", content: DESC },
      { property: "og:title", content: TITLE }, { property: "og:description", content: DESC },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(rulesQuery),
  errorComponent: () => <p className="p-8 text-center">Rules are not available right now.</p>,
  notFoundComponent: () => <p className="p-8 text-center">Not found.</p>,
  component: DocumentsPage,
});

function DocumentsPage() {
  const { lang } = useAppState();
  const h = HOME_STRINGS[lang];
  const { data } = useSuspenseQuery(rulesQuery);
  const groups = groupRules(data);
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar action={<Link to="/login" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 text-[0.8125rem] font-semibold text-primary-foreground hover:bg-primary/90">{h.logIn}</Link>} />
      <main className="mx-auto max-w-[72rem] px-4 py-10 md:px-6">
        <BackBar trail={[h.tabs.home, h.docsTitle]} onBack={() => void navigate({ to: "/", replace: true })} />
        <h1 className="text-3xl font-extrabold">{h.docsTitle}</h1>
        <p className="mt-2 text-muted-foreground">{h.docsIntro}</p>
        <RequiredDocsWizard rules={data} lang={lang} />
        <details className="group mt-10 rounded-3xl border border-border bg-card p-6">
        <summary className="min-h-11 cursor-pointer text-lg font-bold">{h.wizard.full}</summary>
        <div className="mt-6 space-y-8">
          {groups.map((g) => (
            <section key={g.group} aria-labelledby={`g-${g.group}`}>
              <h2 id={`g-${g.group}`} className="text-lg font-bold">{h.groups[g.group]}</h2>
              <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
                {g.rules.map((r) => (
                  <li key={r.code} className="grid gap-1 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
                    <p className="min-w-0"><span className="me-2 rounded bg-tint px-1.5 py-0.5 text-[0.75rem] font-bold text-primary" dir="ltr">{r.code}</span><span className="font-semibold" dir="auto">{r.name}</span></p>
                    <dl className="min-w-0 text-sm text-muted-foreground">
                      <div><dt className="inline font-medium text-foreground">{h.colRule}: </dt><dd className="inline" dir="auto">{ruleText(r.validRule, lang)}</dd></div>
                      <div><dt className="inline font-medium text-foreground">{h.colIssued}: </dt><dd className="inline" dir="auto">{ruleText(r.issuedWithin, lang)}</dd></div>
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        </details>
        <p className="mt-8 text-[0.8125rem] text-muted-foreground">{h.docsSource}</p>
      </main>
      <PublicNabat />
    </div>
  );
}
