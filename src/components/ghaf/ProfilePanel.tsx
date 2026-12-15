import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, CheckCircle2 } from "lucide-react";
import { useAppState } from "./app-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { BUSINESS_TYPES, EMPLOYEE_BANDS, LICENCE_TYPES, REGULATORS, SECTIONS, SANCTIONED_LINK_KEYS, SECTOR_KEYS, sectionComplete, sectionSchemas, maskLast4, type Profile, type SectionKey } from "@/lib/checklist";
import { confirmProfile, getMyProfile, saveProfileSection } from "@/lib/profile.functions";
import { PROFILE_STRINGS, type ProfileStrings } from "@/lib/profile-i18n";

export const profileQueryKey = (customerId: string) => ["profile", customerId] as const;

export function useProfile() {
  const { customerId } = useAppState();
  const fetchProfile = useServerFn(getMyProfile);
  return useQuery({ queryKey: profileQueryKey(customerId), queryFn: () => fetchProfile({ data: { customerId } }), enabled: !!customerId, staleTime: 30_000 });
}

type Draft = Record<string, unknown>;
const empty = (p: Profile | null, keys: string[]): Draft => Object.fromEntries(keys.map((k) => [k, p ? (p as unknown as Record<string, unknown>)[k] ?? null : null]));
const KEYS: Record<SectionKey, string[]> = {
  A: ["full_name", "position", "work_email", "preferred_language", "mobile"],
  B: ["legal_name", "trading_name", "trade_licence_number", "country_incorporated", "business_type", "year_established", "employees_band", "owned_outside_uae", "owner_countries"],
  C: ["holds_financial_licence", "regulator", "licence_types", "licence_number"],
  D: ["sectors", "sanctioned_links"],
  E: ["holds_bank_account", "owners_25pct", "account_operators"],
};

function Pills<T extends string | boolean>({ label, value, options, onChange, multi }: { label: string; value: T | T[] | null; options: { value: T; label: string }[]; onChange: (v: T) => void; multi?: boolean }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2" role={multi ? "group" : "radiogroup"}>
        {options.map((o) => {
          const active = Array.isArray(value) ? value.includes(o.value) : value === o.value;
          return (
            <button key={String(o.value)} type="button" role={multi ? "checkbox" : "radio"} aria-checked={active} onClick={() => onChange(o.value)}
              className={cn("min-h-11 rounded-full border px-4 py-2 text-start text-sm font-semibold transition-colors",
                active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-tint")}>
              {active && multi && <Check className="me-1 inline h-4 w-4" />}{o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      {children}
      {hint && <p className="text-[0.8125rem] text-muted-foreground">{hint}</p>}
    </div>
  );
}

const selectCls = "min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground";

function SectionForm({ section, draft, set, p, countries }: { section: SectionKey; draft: Draft; set: (k: string, v: unknown) => void; p: ProfileStrings; countries: { code: string; name: string }[] }) {
  const str = (k: string) => (typeof draft[k] === "string" ? (draft[k] as string) : "");
  const num = (k: string) => (typeof draft[k] === "number" ? String(draft[k]) : "");
  const yesNo = (k: string, label: string) => (
    <Pills label={label} value={typeof draft[k] === "boolean" ? (draft[k] as boolean) : null}
      options={[{ value: true, label: p.yes }, { value: false, label: p.no }]} onChange={(v) => set(k, v)} />
  );
  const toggle = (k: string, v: string, exclusive?: string) => {
    const cur = Array.isArray(draft[k]) ? (draft[k] as string[]) : [];
    let next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
    if (exclusive) next = v === exclusive ? (next.includes(exclusive) ? [exclusive] : []) : next.filter((x) => x !== exclusive);
    set(k, next);
  };
  const text = (k: keyof ProfileStrings["f"], opts: { type?: string; optional?: boolean; ltr?: boolean } = {}) => (
    <Field id={`pf-${k}`} label={`${p.f[k]}${opts.optional ? ` (${p.optional})` : ""}`}>
      <Input id={`pf-${k}`} type={opts.type ?? "text"} value={str(k)} onChange={(e) => set(k, e.target.value)} className="min-h-11" {...(opts.ltr ? { dir: "ltr" } : {})} />
    </Field>
  );
  if (section === "A") return (<div className="space-y-4">
    {text("full_name")}{text("position")}{text("work_email", { type: "email", ltr: true })}
    <Pills label={p.f.preferred_language} value={str("preferred_language") || null} options={[{ value: "ar", label: p.languages.ar }, { value: "en", label: p.languages.en }]} onChange={(v) => set("preferred_language", v)} />
    {text("mobile", { type: "tel", optional: true, ltr: true })}
  </div>);
  if (section === "B") {
    const owners = Array.isArray(draft["owner_countries"]) ? (draft["owner_countries"] as string[]) : [];
    return (<div className="space-y-4">
      {text("legal_name")}{text("trading_name", { optional: true })}{text("trade_licence_number", { ltr: true })}
      <Field id="pf-country" label={p.f.country_incorporated} hint={p.f.countryHint}>
        <select id="pf-country" className={selectCls} value={str("country_incorporated")} onChange={(e) => set("country_incorporated", e.target.value)}>
          <option value="">{p.f.pick}</option>
          {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </Field>
      <Pills label={p.f.business_type} value={str("business_type") || null} options={BUSINESS_TYPES.map((b) => ({ value: b, label: p.businessTypes[b] ?? b }))} onChange={(v) => set("business_type", v)} />
      <Field id="pf-year" label={p.f.year_established}>
        <Input id="pf-year" inputMode="numeric" value={num("year_established")} onChange={(e) => set("year_established", e.target.value === "" ? null : Number(e.target.value.replace(/\D/g, "")))} className="min-h-11 max-w-[10rem]" dir="ltr" />
      </Field>
      <Pills label={p.f.employees_band} value={str("employees_band") || null} options={EMPLOYEE_BANDS.map((b) => ({ value: b, label: b }))} onChange={(v) => set("employees_band", v)} />
      {yesNo("owned_outside_uae", p.f.owned_outside_uae)}
      {draft["owned_outside_uae"] === true && (
        <Field id="pf-owner-country" label={p.f.owner_countries}>
          <div className="flex flex-wrap gap-2">
            {owners.map((c) => (
              <button key={c} type="button" onClick={() => set("owner_countries", owners.filter((x) => x !== c))} className="min-h-11 rounded-full border border-border bg-tint px-3 py-1.5 text-sm" aria-label={`${p.f.remove} ${countries.find((x) => x.code === c)?.name ?? c}`}>
                {countries.find((x) => x.code === c)?.name ?? c} ×
              </button>
            ))}
          </div>
          <select id="pf-owner-country" className={selectCls} value="" onChange={(e) => { if (e.target.value && !owners.includes(e.target.value)) set("owner_countries", [...owners, e.target.value]); }}>
            <option value="">{p.f.addCountry}</option>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </Field>
      )}
    </div>);
  }
  if (section === "C") return (<div className="space-y-4">
    {yesNo("holds_financial_licence", p.f.holds_financial_licence)}
    {draft["holds_financial_licence"] === true && (<>
      <Field id="pf-regulator" label={p.f.regulator}>
        <select id="pf-regulator" className={selectCls} value={str("regulator")} onChange={(e) => set("regulator", e.target.value)}>
          <option value="">{p.f.pick}</option>
          {REGULATORS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </Field>
      <Pills multi label={p.f.licence_types} value={(draft["licence_types"] as string[] | null) ?? []} options={LICENCE_TYPES.map((t) => ({ value: t, label: p.licenceTypes[t] ?? t }))} onChange={(v) => toggle("licence_types", v)} />
      {text("licence_number", { ltr: true })}
    </>)}
  </div>);
  if (section === "D") return (<div className="space-y-6">
    <Pills multi label={p.f.sanctioned_links} value={(draft["sanctioned_links"] as string[] | null) ?? []} options={SANCTIONED_LINK_KEYS.map((k) => ({ value: k, label: p.sanctionedLabels[k] ?? k }))} onChange={(v) => toggle("sanctioned_links", v, "none")} />
    <Pills multi label={p.f.sectors} value={(draft["sectors"] as string[] | null) ?? []} options={SECTOR_KEYS.map((k) => ({ value: k, label: p.sectorLabels[k] ?? k }))} onChange={(v) => toggle("sectors", v, "none")} />
  </div>);
  return (<div className="space-y-4">
    {yesNo("holds_bank_account", p.f.holds_bank_account)}
    {(["owners_25pct", "account_operators"] as const).map((k) => (
      <Field key={k} id={`pf-${k}`} label={p.f[k]}>
        <Input id={`pf-${k}`} inputMode="numeric" value={num(k)} onChange={(e) => set(k, e.target.value === "" ? null : Number(e.target.value.replace(/\D/g, "")))} className="min-h-11 max-w-[8rem]" dir="ltr" />
      </Field>
    ))}
  </div>);
}

function summary(section: SectionKey, pr: Profile, p: ProfileStrings, countries: { code: string; name: string }[]): string {
  const cn_ = (c: string | null) => countries.find((x) => x.code === c)?.name ?? c ?? "";
  switch (section) {
    case "A": return [pr.full_name, pr.position, pr.work_email].filter(Boolean).join(" · ");
    case "B": return [pr.legal_name, pr.trade_licence_number ? maskLast4(pr.trade_licence_number) : null, cn_(pr.country_incorporated), pr.business_type ? p.businessTypes[pr.business_type] : null].filter(Boolean).join(" · ");
    case "C": return pr.holds_financial_licence ? [pr.regulator, maskLast4(pr.licence_number)].filter(Boolean).join(" · ") : p.no;
    case "D": return [...(pr.sanctioned_links ?? []).filter((c) => c !== "none").map((c) => p.sanctionedLabels[c] ?? c), ...pr.sectors.map((s) => p.sectorLabels[s] ?? s)].join(", ");
    case "E": return `${p.f.holds_bank_account} ${pr.holds_bank_account ? p.yes : p.no} · ${pr.owners_25pct ?? 0} · ${pr.account_operators ?? 0}`;
  }
}

export function ProfilePanel() {
  const { lang, customerId } = useAppState();
  const p = PROFILE_STRINGS[lang];
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useProfile();
  const save = useServerFn(saveProfileSection);
  const confirm = useServerFn(confirmProfile);
  const [open, setOpen] = useState<SectionKey | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [error, setError] = useState<string | null>(null);
  const [justConfirmed, setJustConfirmed] = useState(false);
  const profile = data?.profile ?? null;
  const countries = data?.countries ?? [];

  const firstOpen = (pr: Profile | null) => SECTIONS.find((s) => !pr || !pr.sections_saved.includes(s) || !sectionComplete(pr, s)) ?? null;
  useEffect(() => {
    if (!data) return;
    const prefilledUnconfirmed = !!data.profile?.completed_at && !data.profile.confirmed_at && data.complete;
    const s = data.unlocked || prefilledUnconfirmed ? null : firstOpen(data.profile);
    setOpen(s);
    if (s) setDraft(empty(data.profile, KEYS[s]));
  }, [data]);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: profileQueryKey(customerId) });
    await queryClient.invalidateQueries({ queryKey: ["periodic_review", customerId] });
    await queryClient.invalidateQueries({ queryKey: ["documents", customerId] });
  };
  const saveMut = useMutation({
    mutationFn: async (section: SectionKey) => {
      const parsed = sectionSchemas[section].safeParse(draft);
      if (!parsed.success) throw new Error("invalid");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- section/values pairing is re-validated by the server schema
      return save({ data: { customerId, section, values: parsed.data } as any });
    },
    onSuccess: async () => { setError(null); await invalidate(); },
    onError: (e) => setError(e instanceof Error && e.message === "invalid" ? p.required : p.saveError),
  });
  const confirmMut = useMutation({
    mutationFn: () => confirm({ data: { customerId } }),
    onSuccess: async () => { setJustConfirmed(true); await invalidate(); },
    onError: () => setError(p.saveError),
  });

  if (isPending) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-28 w-full rounded-3xl" /><Skeleton className="h-64 w-full rounded-3xl" /></div>;
  if (isError || !data) return <div className="rounded-3xl border border-border bg-card p-6 text-destructive">{p.saveError}</div>;

  const savedCount = SECTIONS.filter((s) => profile?.sections_saved.includes(s) && sectionComplete(profile, s)).length;
  const position = open ? SECTIONS.indexOf(open) + 1 : Math.min(5, savedCount);
  const needsConfirm = !!profile && data.complete && !profile.confirmed_at;

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold">{p.heading}</h1>
        <p className="text-muted-foreground">{p.intro}</p>
        <p className="text-[0.8125rem] font-semibold text-primary" aria-live="polite">{p.progress(position)}</p>
        <div className="flex gap-1.5" aria-hidden>
          {SECTIONS.map((s) => <span key={s} className={cn("h-1.5 flex-1 rounded-full", profile?.sections_saved.includes(s) && sectionComplete(profile, s) ? "bg-primary" : "bg-border")} />)}
        </div>
      </header>

      {needsConfirm && (
        <section className="space-y-3 rounded-3xl border border-primary/30 bg-tint p-5">
          <h2 className="text-lg font-bold">{p.confirmTitle}</h2>
          <p className="text-sm">{p.confirmBody}</p>
          <Button type="button" disabled={confirmMut.isPending} onClick={() => confirmMut.mutate()} className="min-h-11 bg-gold text-gold-foreground hover:bg-gold/90">{p.confirm}</Button>
        </section>
      )}
      {justConfirmed && data.unlocked && <p role="status" className="flex items-center gap-2 rounded-2xl bg-tint p-3 text-sm font-semibold text-primary"><CheckCircle2 className="h-5 w-5 shrink-0" />{p.confirmed}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <ol className="space-y-3">
        {SECTIONS.map((s, i) => {
          const done = !!profile && profile.sections_saved.includes(s) && sectionComplete(profile, s);
          const isOpen = open === s;
          return (
            <li key={s} className="rounded-3xl border border-border bg-card p-5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">{s}. {p.sections[s]}</h2>
                  {!isOpen && profile && done && <p className="mt-1 text-sm text-muted-foreground">{summary(s, profile, p, countries)}</p>}
                </div>
                {!isOpen ? (
                  <div className="flex items-center gap-2">
                    {done && <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-success"><Check className="h-4 w-4" />{p.saved}</span>}
                    <Button type="button" variant="outline" className="min-h-11" onClick={() => { setOpen(s); setDraft(empty(profile, KEYS[s])); setError(null); }}>{p.edit}</Button>
                  </div>
                ) : null}
              </div>
              {isOpen && (
                <form className="mt-4 space-y-5" onSubmit={(e) => { e.preventDefault(); saveMut.mutate(s, { onSuccess: (res) => {
                  if (res.unlocked) { setOpen(null); return; }
                  const nxt = SECTIONS[i + 1] ?? null; setOpen(nxt); if (nxt) setDraft(empty(profile, KEYS[nxt]));
                } }); }}>
                  <SectionForm section={s} draft={draft} set={(k, v) => setDraft((d) => ({ ...d, [k]: v }))} p={p} countries={countries} />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={saveMut.isPending} className="min-h-11 bg-gold text-gold-foreground hover:bg-gold/90">{saveMut.isPending ? p.saving : p.save}</Button>
                    {done && <Button type="button" variant="ghost" className="min-h-11" onClick={() => setOpen(null)}>{p.back}</Button>}
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-[0.8125rem] text-muted-foreground">{p.source}</p>
    </div>
  );
}
