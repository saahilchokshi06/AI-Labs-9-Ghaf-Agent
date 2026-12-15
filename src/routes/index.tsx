import type React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock, FileText, MessageCircle, X } from "lucide-react";
import { TopBar } from "@/components/ghaf/TopBar";
import { HomeGlobe } from "@/components/ghaf/HomeGlobe";
import { PublicChat } from "@/components/ghaf/PublicChat";
import { SignInForm } from "@/components/ghaf/AuthForms";
import { useAppState } from "@/components/ghaf/app-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { signOutState } from "@/lib/sign-out";
import { getMyAccount } from "@/lib/auth.functions";
import { isStaffRole } from "@/lib/accounts";
import { HOME_STRINGS } from "@/lib/home-i18n";

const TITLE = "Ghaf Bank · Your bank. Your next step.";
const DESC = "Ghaf Bank prototype: sign in to your periodic review, check required documents and get help.";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { section?: "overview" | "documents" | "help"; business?: string } => ({
    ...(s["section"] === "documents" || s["section"] === "help" || s["section"] === "overview" ? { section: s["section"] } : {}),
    ...(typeof s["business"] === "string" ? { business: s["business"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: TITLE }, { name: "description", content: DESC },
      { property: "og:title", content: TITLE }, { property: "og:description", content: DESC },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const Arrow = () => <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />;

function Home() {
  const { lang } = useAppState();
  const h = HOME_STRINGS[lang];
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [chatOpen, setChatOpen] = useState(false);
  const [forgotShown, setForgotShown] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  // Sign-out lands here (TopBar sets the flag), so say so once.
  useEffect(() => { try { if (sessionStorage.getItem("ghaf-signed-out")) { sessionStorage.removeItem("ghaf-signed-out"); setSignedOut(true); } } catch { /* storage blocked */ } }, []);
  const cardRef = useRef<HTMLDivElement>(null);

  // Session lives in browser storage, so the signed-in redirect runs after load.
  useEffect(() => {
    let live = true;
    void (async () => {
      if (signOutState.active) return;
      const { data } = await supabase.auth.getUser();
      if (!data.user || !live || signOutState.active) return;
      const viewer = await getMyAccount().catch(() => null);
      if (!viewer || !live || signOutState.active) return;
      if (isStaffRole(viewer.role)) void navigate({ to: "/staff", replace: true });
      else void navigate({ to: "/review", search, replace: true });
    })();
    return () => { live = false; };
  }, [navigate, search]);

  const focusSignIn = () => { cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); cardRef.current?.querySelector("input")?.focus(); };

  const tabCls = "inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-medium";
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <TopBar
        action={<Link to="/login" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-[0.8125rem] font-semibold text-primary-foreground hover:bg-primary/90">{h.logIn}</Link>}
        below={
          <nav aria-label={h.tabs.home} className="border-t border-border">
            <div className="mx-auto flex max-w-[90rem] flex-wrap gap-6 px-4 md:px-6">
              <Link to="/" className={`${tabCls} border-primary text-foreground`} aria-current="page">{h.tabs.home}</Link>
              <Link to="/login" search={{ mode: "register" }} className={`${tabCls} border-transparent text-muted-foreground hover:text-foreground`}>{h.tabs.open}</Link>
              <a href="#help" className={`${tabCls} border-transparent text-muted-foreground hover:text-foreground`}>{h.tabs.help}</a>
            </div>
          </nav>
        }
      />
      <main className="flex-1">
        {signedOut && (
          <div role="status" className="mx-auto mt-4 flex max-w-[80rem] items-center gap-3 px-4 md:px-6">
            <p className="flex flex-1 items-center gap-2 rounded-2xl bg-tint px-4 py-3 text-sm font-semibold text-primary"><Check className="h-4 w-4 shrink-0" aria-hidden="true" />{h.signedOut}
              <button type="button" onClick={() => setSignedOut(false)} aria-label={h.dismiss} className="ms-auto grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-background/60"><X className="h-4 w-4" /></button></p>
          </div>
        )}
        <section className="bg-card">
          <div className="mx-auto grid max-w-[80rem] gap-10 px-4 py-12 md:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
            <div className="min-w-0">
              <p className="text-[0.75rem] font-semibold uppercase tracking-[0.25em] text-muted-foreground">{h.eyebrow}</p>
              <h1 className="mt-4 text-[clamp(2.5rem,7vw,4.75rem)] font-extrabold leading-[1.02] tracking-tight text-primary">
                <span className="block">{h.heading1}</span><span className="block">{h.heading2}</span>
              </h1>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link to="/login" search={{ mode: "register" }} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90">{h.openAccount}<Arrow /></Link>
                <Link to="/documents" className="inline-flex min-h-12 items-center gap-2 px-1 text-sm font-semibold text-primary hover:underline">{h.checkDocs}<Arrow /></Link>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem] text-muted-foreground">
                {h.ticks.map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />{t}</li>)}
              </ul>
              <HomeGlobe lang={lang} />
            </div>
            <div className="min-w-0 lg:justify-self-end lg:w-full lg:max-w-[26rem]">
              <div ref={cardRef} className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.25em] text-muted-foreground">{h.cardEyebrow}</p>
                <h2 className="mt-2 text-2xl font-bold">{h.welcome}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{h.cardLine}</p>
                <Tabs defaultValue="customer" className="mt-5">
                  <TabsList className="grid h-auto w-full grid-cols-2">
                    <TabsTrigger value="customer" className="min-h-11">{h.customer}</TabsTrigger>
                    <TabsTrigger value="staff" className="min-h-11">{h.staff}</TabsTrigger>
                  </TabsList>
                  <TabsContent value="customer" className="mt-4"><SignInForm tab="customer" submitLabel={`${h.logIn} ${lang === "ar" ? "←" : "→"}`} /></TabsContent>
                  <TabsContent value="staff" className="mt-4"><SignInForm tab="staff" submitLabel={`${h.logIn} ${lang === "ar" ? "←" : "→"}`} /></TabsContent>
                </Tabs>
                <button type="button" onClick={() => setForgotShown(true)} className="mt-4 min-h-11 text-sm font-semibold text-primary underline-offset-4 hover:underline">{h.forgot}</button>
                {forgotShown && <p role="status" className="text-sm text-muted-foreground">{h.forgotReply}</p>}
                <p className="mt-2 rounded-xl bg-muted p-3 text-[0.75rem] text-muted-foreground">{h.note}</p>
              </div>
              <p className="mt-4 text-center text-sm">
                {h.newCustomer}{" "}
                <Link to="/login" search={{ mode: "register" }} className="font-semibold text-primary underline underline-offset-4">{h.createAccount}</Link>
              </p>
            </div>
          </div>
        </section>
        <section id="help" className="mx-auto max-w-[80rem] scroll-mt-32 px-4 py-12 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">{h.helpTitle}</h2>
            <Link to="/documents" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline">{h.explore}<Arrow /></Link>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <HelpCard icon={<FileText className="h-5 w-5" />} title={h.cards[0]?.title ?? ""} body={h.cards[0]?.body ?? ""} link="/documents" />
            <HelpCard icon={<Clock className="h-5 w-5" />} title={h.cards[1]?.title ?? ""} body={h.cards[1]?.body ?? ""} onClick={focusSignIn} />
            <HelpCard icon={<MessageCircle className="h-5 w-5" />} title={h.cards[2]?.title ?? ""} body={h.cards[2]?.body ?? ""} onClick={() => setChatOpen(true)} />
          </div>
        </section>
      </main>
      <footer className="mx-auto w-full max-w-[80rem] border-t border-border px-4 py-6 md:px-6">
        <div className="flex flex-wrap justify-between gap-3 text-[0.75rem] text-muted-foreground">
          <p>{h.footer}</p><p>{h.footerRight}</p>
        </div>
      </footer>
      <PublicChat open={chatOpen} onOpenChange={setChatOpen} />
    </div>
  );
}

function HelpCard({ icon, title, body, link, onClick }: { icon: React.ReactNode; title: string; body: string; link?: "/documents"; onClick?: () => void }) {
  const inner = (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-tint text-primary">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm text-muted-foreground">{body}</span></span>
      <Arrow />
    </>
  );
  const cls = "flex h-full w-full items-start gap-4 rounded-xl border border-border bg-card p-5 text-start transition-colors hover:bg-tint";
  return link ? <Link to={link} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}
