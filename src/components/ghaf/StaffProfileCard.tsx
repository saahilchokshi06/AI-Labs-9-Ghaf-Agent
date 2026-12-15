import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppState } from "./app-state";
import { getCustomerProfileForStaff } from "@/lib/profile.functions";
import { PROFILE_STRINGS } from "@/lib/profile-i18n";

/** Read-only profile for staff; licence numbers arrive already masked from the server. */
export function StaffProfileCard({ customerId }: { customerId: string }) {
  const { lang } = useAppState();
  const p = PROFILE_STRINGS[lang];
  const fetchProfile = useServerFn(getCustomerProfileForStaff);
  const { data, isPending } = useQuery({ queryKey: ["staff_profile", customerId], queryFn: () => fetchProfile({ data: { customerId } }) });
  if (isPending) return <Skeleton className="h-40 w-full rounded-3xl" />;
  const pr = data?.profile;
  if (!pr) return <section className="rounded-3xl border border-border bg-card p-5 text-sm text-muted-foreground">{p.staffNone}</section>;
  const cn = (c: string) => data?.countryNames[c] ?? c;
  const yn = (v: boolean | null) => (v === null ? "—" : v ? p.yes : p.no);
  const rows: [string, string][] = [
    [p.f.full_name, pr.full_name ?? "—"], [p.f.position, pr.position ?? "—"], [p.f.work_email, pr.work_email ?? "—"], [p.f.preferred_language, pr.preferred_language ? p.languages[pr.preferred_language as "en" | "ar"] : "—"],
    [p.f.legal_name, pr.legal_name ?? "—"], [p.f.trading_name, pr.trading_name ?? "—"], [p.f.trade_licence_number, pr.trade_licence_last4 || "—"],
    [p.f.country_incorporated, pr.country_incorporated ? cn(pr.country_incorporated) : "—"], [p.f.business_type, pr.business_type ? (p.businessTypes[pr.business_type] ?? pr.business_type) : "—"],
    [p.f.year_established, pr.year_established ? String(pr.year_established) : "—"], [p.f.employees_band, pr.employees_band ?? "—"],
    [p.f.owned_outside_uae, yn(pr.owned_outside_uae)], [p.f.owner_countries, pr.owner_countries.map(cn).join(", ") || "—"],
    [p.f.holds_financial_licence, yn(pr.holds_financial_licence)], [p.f.regulator, pr.regulator ?? "—"], [p.f.licence_number, pr.licence_last4 || "—"],
    [p.f.sanctioned_links, (pr.sanctioned_links ?? []).map((c) => p.sanctionedLabels[c] ?? c).join(", ") || "—"],
    [p.f.sectors, pr.sectors.map((s) => p.sectorLabels[s] ?? s).join(", ") || "—"],
    [p.f.holds_bank_account, yn(pr.holds_bank_account)], [p.f.owners_25pct, String(pr.owners_25pct ?? "—")], [p.f.account_operators, String(pr.account_operators ?? "—")],
  ];
  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-5" aria-label={p.staffTitle}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{p.staffTitle}</h3>
        <span className="rounded-full bg-tint px-3 py-1 text-[0.8125rem] font-semibold text-primary">{pr.confirmed_at ? p.status.unlocked : p.status.locked}</span>
      </div>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[0.8125rem] text-muted-foreground">{k}</dt>
            <dd className="text-sm font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
