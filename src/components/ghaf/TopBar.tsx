import { clearTrail } from "@/lib/back-trail";
import type React from "react";
import { Link } from "@tanstack/react-router";
import { Moon, Sun, Type } from "lucide-react";
import { TreeLogo } from "./TreeLogo";
import { useAppState } from "./app-state";
import { STRINGS } from "@/lib/i18n";
const STRINGS_SAMPLE = { en: STRINGS.en.sampleTag, ar: STRINGS.ar.sampleTag };
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { signOutState } from "@/lib/sign-out";
import { AUTH_STRINGS } from "@/lib/auth-i18n";
import { cn } from "@/lib/utils";

function Segmented({ items }: { items: { label: string; active: boolean; onClick?: () => void; to?: "/review" | "/staff" }[] }) {
  return (
    <div className="flex rounded-full border border-border bg-card p-0.5 text-[0.8125rem] font-semibold">
      {items.map((it) => {
        const cls = cn(
          "inline-flex min-h-11 items-center rounded-full px-3.5 py-2 transition-colors",
          it.active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
        );
        return it.to ? (
          <Link key={it.label} to={it.to} className={cls} aria-current={it.active ? "page" : undefined}>
            {it.label}
          </Link>
        ) : (
          <button key={it.label} type="button" onClick={it.onClick} className={cls} aria-pressed={it.active}>
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * nav: links shown beside the logo (the home page). The right side always ends with Sign out,
 * the last item (far right; far left in Arabic).
 */
export function TopBar({ action, below, nav }: { action?: React.ReactNode; below?: React.ReactNode; nav?: React.ReactNode } = {}) {
  const { t, lang, setLang, theme, toggleTheme, largerText, toggleLargerText } = useAppState();
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
        <Link to="/" className="flex min-h-11 items-center gap-2 font-bold text-primary">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-lime">
            <TreeLogo />
          </span>
          <span>{t.bank}</span>
        </Link>
        {nav ?? (
          <span className="text-[0.75rem] font-medium text-muted-foreground sm:order-last sm:w-full sm:text-center sm:text-[0.8125rem] lg:order-none lg:w-auto">
            {t.prototype}
          </span>
        )}
        {nav && <span className="hidden flex-1 lg:block" aria-hidden="true" />}
        <div className="flex flex-wrap items-center gap-2">
          <AccountChip />
          {action}
          <button
            type="button"
            onClick={toggleLargerText}
            aria-pressed={largerText}
            title={t.largerText}
            className={cn(
              "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-[0.8125rem] font-semibold transition-colors sm:px-3.5",
              largerText ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-tint",
            )}
          >
            <Type className="h-4 w-4 shrink-0" />
            {/* Icon only on a phone, so all controls fit on one row. */}
            <span className="sr-only sm:not-sr-only">{t.largerText}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t.lightMode : t.darkMode}
            title={theme === "dark" ? t.lightMode : t.darkMode}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border bg-card px-3 py-2 text-foreground transition-colors hover:bg-tint"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Segmented
            items={[
              { label: "English", active: lang === "en", onClick: () => setLang("en") },
              { label: "العربية", active: lang === "ar", onClick: () => setLang("ar") },
            ]}
          />
          <SignOutButton />
        </div>
      </div>
      {below}
    </header>
  );
}

function AccountChip() {
  const { lang, viewer, currentCustomer, customerId } = useAppState();
  const a = AUTH_STRINGS[lang];
  if (!viewer) return null;
  const label = viewer.role === "customer" && currentCustomer ? `${currentCustomer.business_name} · ${customerId}` : viewer.accountId;
  return (
    <span title={a.roles[viewer.role]} className="hidden min-h-11 max-w-[18rem] items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-[0.8125rem] font-semibold text-foreground sm:inline-flex">
      <UserRound className="h-4 w-4 shrink-0" />
      <span className="min-w-0 truncate text-start">{label}</span>
      {viewer.role === "customer" && currentCustomer?.is_sample && (
        <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-[0.75rem] font-medium text-muted-foreground">{STRINGS_SAMPLE[lang]}</span>
      )}
    </span>
  );
}

/** Always the last item in the top bar. */
function SignOutButton() {
  const { lang, viewer } = useAppState();
  const a = AUTH_STRINGS[lang];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  if (!viewer) return null;
  // One click: sign out and land on the home page, which says so once.
  // Go home before ending the session: signing out on a signed-in page made its guard send people to /login.
  const signOut = async () => {
    signOutState.active = true;
    try { sessionStorage.setItem("ghaf-signed-out", "1"); } catch { /* storage blocked */ }
    try {
      clearTrail();
      await navigate({ to: "/", replace: true });
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
    } finally {
      signOutState.active = false;
    }
  };
  return (
    <button type="button" onClick={() => { void signOut(); }} data-testid="sign-out" title={a.signOut} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-primary px-3 py-2 text-[0.8125rem] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:px-4">
      <LogOut className="h-4 w-4 shrink-0 rtl:-scale-x-100" /><span className="sr-only sm:not-sr-only">{a.signOut}</span>
    </button>
  );
}
