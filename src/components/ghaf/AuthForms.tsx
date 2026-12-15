import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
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

export function SignInForm({ tab, submitLabel }: { tab: Tab; submitLabel?: string }) {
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

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor={`${tab}-id`}>{a.userId}</Label>
        <Input id={`${tab}-id`} value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" required
          placeholder={tab === "staff" ? a.userIdHintStaff : a.userIdHintCustomer} className="min-h-11" dir="ltr" />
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
