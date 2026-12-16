import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { LockKeyhole, UserRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAppState } from "./app-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { accountEmail, isStaffId, isStaffRole, normalizeAccountId } from "@/lib/accounts";
import { AUTH_STRINGS } from "@/lib/auth-i18n";
import { ensureDemoAccount, getMyAccount, registerCustomer } from "@/lib/auth.functions";

export type Tab = "customer" | "staff";

/** compact: the home-page card style (icons in the fields, labels read by screen readers only). */
export function SignInForm({ tab, submitLabel, compact = false, idPlaceholder }: { tab: Tab; submitLabel?: string; compact?: boolean; idPlaceholder?: string }) {
  const { lang } = useAppState();
  const a = AUTH_STRINGS[lang];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const ensureDemo = useServerFn(ensureDemoAccount);
  const fetchViewer = useServerFn(getMyAccount);
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const accountId = normalizeAccountId(id);
    if ((tab === "staff") !== isStaffId(accountId)) {
      setError(a.wrongTab(tab === "staff" ? a.staffTab : a.customerTab));
      return;
    }
    setBusy(true); setError(null);
    try {
      await ensureDemo({ data: { id: accountId } });
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: accountEmail(accountId), password });
      if (signInError) throw signInError;
      const viewer = await fetchViewer();
      if (!viewer) throw new Error("No account link");
      queryClient.setQueryData(["viewer"], viewer);
      void navigate({ to: isStaffRole(viewer.role) ? "/staff" : (viewer.businessIds?.length ?? 0) > 1 ? '/businesses' : "/review", replace: true });
    } catch {
      setError(a.failed);
      setBusy(false);
    }
  };

  const idHint = idPlaceholder ?? (tab === "staff" ? a.userIdHintStaff : a.userIdHintCustomer);
  if (compact) {
    const box = "flex min-h-11 items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-muted-foreground focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30";
    const field = "h-11 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0";
    return (
      <form onSubmit={submit} className="space-y-3" noValidate>
        <div className={box}>
          <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
          <Label htmlFor={`${tab}-id`} className="sr-only">{a.userId}</Label>
          <Input id={`${tab}-id`} value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" required placeholder={idHint} className={field} dir="ltr" />
        </div>
        <div className={box}>
          <LockKeyhole className="h-4 w-4 shrink-0" aria-hidden="true" />
          <Label htmlFor={`${tab}-password`} className="sr-only">{a.password}</Label>
          <Input id={`${tab}-password`} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required placeholder={a.password} className={field} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy || !id || !password} className="min-h-11 w-full rounded-lg text-[0.9375rem] font-semibold">{busy ? a.signingIn : (submitLabel ?? a.signIn)}</Button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor={`${tab}-id`}>{a.userId}</Label>
        <Input id={`${tab}-id`} value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" required
          placeholder={idHint} className="min-h-11" dir="ltr" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${tab}-password`}>{a.password}</Label>
        <Input id={`${tab}-password`} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required className="min-h-11" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy || !id || !password} className="min-h-11 w-full bg-gold text-gold-foreground hover:bg-gold/90">{busy ? a.signingIn : (submitLabel ?? a.signIn)}</Button>
    </form>
  );
}

export function RegisterForm({ onDone }: { onDone: () => void }) {
  const { lang } = useAppState();
  const a = AUTH_STRINGS[lang];
  const register = useServerFn(registerCustomer);
  const [fullName, setFullName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await register({ data: { fullName, workEmail, password } });
      setIssued(res.customerId);
    } catch {
      setError(a.createFailed);
    } finally { setBusy(false); }
  };

  if (issued) {
    return (
      <div className="space-y-4 rounded-2xl border border-border bg-tint p-4" role="status">
        <p className="text-lg font-semibold">{a.yourId(issued)}</p>
        <div className="space-y-2 text-sm" data-testid="after-registration">
          <p className="font-bold">{a.nextTitle}</p>
          <ol className="list-decimal space-y-1.5 ps-5">{a.nextSteps.map((line) => <li key={line}>{line}</li>)}</ol>
        </div>
        <Button type="button" onClick={onDone} className="min-h-11 w-full">{a.goSignIn}</Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="reg-name">{a.fullName}</Label>
        <Input id="reg-name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required className="min-h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="reg-email">{a.workEmail}</Label>
        <Input id="reg-email" type="email" value={workEmail} onChange={(e) => setWorkEmail(e.target.value)} autoComplete="email" required className="min-h-11" dir="ltr" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="reg-password">{a.newPassword}</Label>
        <Input id="reg-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} className="min-h-11" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy || fullName.trim().length < 2 || !workEmail || password.length < 8} className="min-h-11 w-full bg-gold text-gold-foreground hover:bg-gold/90">{busy ? a.creating : a.create}</Button>
      <button type="button" onClick={onDone} className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4">{a.back}</button>
    </form>
  );
}
