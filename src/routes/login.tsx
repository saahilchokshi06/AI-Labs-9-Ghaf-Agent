import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BackBar } from "@/components/ghaf/BackBar";
import { PublicNabat } from "@/components/ghaf/PublicChat";
import { HOME_STRINGS } from "@/lib/home-i18n";
import { useState } from "react";
import { TopBar } from "@/components/ghaf/TopBar";
import { useAppState } from "@/components/ghaf/app-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AUTH_STRINGS } from "@/lib/auth-i18n";
import { RegisterForm, SignInForm, type Tab } from "@/components/ghaf/AuthForms";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in · Ghaf Bank Document Check" },
      { name: "description", content: "Sign in to your Ghaf Bank periodic review as a customer or staff member." },
      { property: "og:title", content: "Sign in · Ghaf Bank Document Check" },
      { property: "og:description", content: "Sign in to your Ghaf Bank periodic review as a customer or staff member." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { mode?: "register" } => (search["mode"] === "register" ? { mode: "register" } : {}),
  component: LoginPage,
});


function LoginPage() {
  const { lang } = useAppState();
  const a = AUTH_STRINGS[lang];
  const [tab, setTab] = useState<Tab>("customer");
  const initial = Route.useSearch().mode;
  const [mode, setMode] = useState<"signin" | "register">(initial === "register" ? "register" : "signin");
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="mx-auto w-full max-w-[28rem] px-4 py-10">
        <BackBar trail={[HOME_STRINGS[lang].tabs.home, a.title]} onBack={() => void navigate({ to: "/", replace: true })} />
        <h1 className="text-3xl font-extrabold">{a.title}</h1>
        <p className="mt-2 text-muted-foreground">{a.subtitle}</p>
        <Tabs value={tab} onValueChange={(v) => { setTab(v === "staff" ? "staff" : "customer"); setMode("signin"); }} className="mt-6">
          <TabsList className="grid h-auto w-full grid-cols-2">
            <TabsTrigger value="customer" className="min-h-11">{a.customerTab}</TabsTrigger>
            <TabsTrigger value="staff" className="min-h-11">{a.staffTab}</TabsTrigger>
          </TabsList>
          <TabsContent value="customer" className="mt-4">
            {mode === "signin" ? (
              <>
                <SignInForm tab="customer" />
                <p className="mt-5 text-sm">
                  {a.newCustomer}{" "}
                  <button type="button" className="min-h-11 font-semibold text-primary underline underline-offset-4" onClick={() => setMode("register")}>{a.createAccount}</button>
                </p>
              </>
            ) : (
              <RegisterForm onDone={() => setMode("signin")} />
            )}
          </TabsContent>
          <TabsContent value="staff" className="mt-4">
            <SignInForm tab="staff" />
          </TabsContent>
        </Tabs>
        <section className="mt-8 rounded-2xl border border-border bg-card p-4 text-[0.8125rem] text-muted-foreground">
          <h2 className="font-semibold text-foreground">{a.demoTitle}</h2>
          <p className="mt-1">{a.demoCustomers}</p>
          <p>{a.demoStaff}</p>
          <p className="mt-2">{a.noReset}</p>
        </section>
      </main>
      <PublicNabat />
    </div>
  );
}

