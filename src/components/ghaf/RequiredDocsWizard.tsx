import { useState } from "react";
import { BUSINESS_TYPES } from "@/lib/checklist";
import { businessTypeLabel } from "@/lib/businesses-i18n";
import { cutoffText } from "@/lib/cutoff";
import { docName } from "@/lib/documents-i18n";
import { HOME_STRINGS } from "@/lib/home-i18n";
import type { PublicRule } from "@/lib/required-docs";
import { cn } from "@/lib/utils";
import type { Lang } from "@/lib/i18n";

/** Industries marked "Higher risk" in eligibility_industries.csv (Doc07 s2.3). Refused industries are not listed: a person decides those. */
const AREAS: { en: string; ar: string }[] = [
  { en: "Licensed money exchange and remittance firms", ar: "شركات الصرافة والتحويلات المرخّصة" },
  { en: "Licensed payment and stored value firms", ar: "شركات الدفع والقيمة المخزنة المرخّصة" },
  { en: "Licensed virtual asset firms", ar: "شركات الأصول الافتراضية المرخّصة" },
  { en: "Licensed investment firms, brokers and asset managers", ar: "شركات الاستثمار والوساطة وإدارة الأصول المرخّصة" },
  { en: "Investment funds", ar: "صناديق الاستثمار" },
  { en: "Licensed crowdfunding and lending platforms", ar: "منصات التمويل الجماعي والإقراض المرخّصة" },
  { en: "Dealers in gold, precious metals and precious stones", ar: "تجار الذهب والمعادن والأحجار الكريمة" },
  { en: "Dealers in watches, jewelry and other luxury goods", ar: "تجار الساعات والمجوهرات والسلع الفاخرة" },
  { en: "Art, antiques and auction houses", ar: "الفنون والتحف ودور المزادات" },
  { en: "Real estate brokers and developers", ar: "وسطاء ومطورو العقارات" },
  { en: "Used vehicle dealers", ar: "تجار السيارات المستعملة" },
  { en: "Commodity traders, such as oil, metals and grain", ar: "تجار السلع مثل النفط والمعادن والحبوب" },
  { en: "Shipping companies and ship owners", ar: "شركات الشحن ومالكو السفن" },
  { en: "Tobacco and vaping products", ar: "منتجات التبغ والسجائر الإلكترونية" },
  { en: "Wholesale of medicines", ar: "تجارة الأدوية بالجملة" },
  { en: "Legal, accounting and company formation services", ar: "الخدمات القانونية والمحاسبية وتأسيس الشركات" },
  { en: "Licensed charities and non-profit organizations", ar: "الجمعيات الخيرية والمنظمات غير الربحية المرخّصة" },
  { en: "Businesses that receive most of their income in cash", ar: "الشركات التي تتلقى معظم دخلها نقداً" },
];

type Answers = { where: "uae" | "out"; type: string; area: string; bank: "yes" | "no" | "unsure" };

/** Doc07 s3 list for the answers given. Same groups as REQUIREMENT_GROUPS. */
function listFor(a: Answers, w: (typeof HOME_STRINGS)["en"]["wizard"]) {
  const list: { code: string; why?: string }[] = ["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS"].map((code) => ({ code }));
  const add = (code: string, why: string) => { if (!list.some((x) => x.code === code)) list.push({ code, why }); };
  if (a.bank !== "no") add("BNK", a.bank === "yes" ? w.why.bank : w.why.bankUnsure);
  if (a.where === "out") add("CGS", w.why.outside);
  if (a.type === BUSINESS_TYPES[2]) ["LIC", "AML", "FIN"].forEach((c) => add(c, w.why.licensed));
  if (a.type === BUSINESS_TYPES[3]) ["FIN", "FOD", "FML"].forEach((c) => add(c, w.why.fund));
  if (a.area) add("SOF", w.why.area);
  return list;
}

export function RequiredDocsWizard({ rules, lang }: { rules: PublicRule[]; lang: Lang }) {
  const w = HOME_STRINGS[lang].wizard;
  const [a, setA] = useState<Answers>({ where: "uae", type: BUSINESS_TYPES[0], area: "", bank: "yes" });
  const byCode = new Map(rules.map((r) => [r.code, r]));
  const list = listFor(a, w).filter((x) => byCode.has(x.code));
  const pill = (active: boolean) => cn("min-h-11 rounded-full border px-4 py-2 text-start text-sm font-semibold transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:bg-tint");
  const choice = <K extends keyof Answers,>(k: K, options: { value: Answers[K]; label: string }[]) => (
    <div role="radiogroup" className="flex flex-wrap gap-2">
      {options.map((o) => <button key={String(o.value)} type="button" role="radio" aria-checked={a[k] === o.value} className={pill(a[k] === o.value)} onClick={() => setA({ ...a, [k]: o.value })}>{o.label}</button>)}
    </div>
  );
  return (
    <section aria-labelledby="wizard-title" className="mt-8">
      <h2 id="wizard-title" className="text-2xl font-extrabold">{w.title}</h2>
      <p className="mt-1 text-muted-foreground">{w.intro}</p>
      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-6 self-start rounded-3xl border border-border bg-card p-6">
          <fieldset className="space-y-2"><legend className="mb-2 font-semibold">{w.where}</legend>
            {choice("where", [{ value: "uae", label: w.inUae }, { value: "out", label: w.outUae }])}</fieldset>
          <fieldset className="space-y-2"><legend className="mb-2 font-semibold">{w.type}</legend>
            {choice("type", BUSINESS_TYPES.map((t) => ({ value: t, label: businessTypeLabel(t, lang) })))}</fieldset>
          <div className="space-y-2">
            <label htmlFor="wizard-area" className="block font-semibold">{w.area}</label>
            <select id="wizard-area" value={a.area} onChange={(e) => setA({ ...a, area: e.target.value })} className="min-h-11 w-full rounded-2xl border border-input bg-background px-3 text-base">
              <option value="">{w.areaNone}</option>
              {AREAS.map((x) => <option key={x.en} value={x.en}>{x[lang]}</option>)}
            </select>
          </div>
          <fieldset className="space-y-2"><legend className="mb-2 font-semibold">{w.bank}</legend>
            {choice("bank", [{ value: "yes", label: w.yes }, { value: "no", label: w.no }, { value: "unsure", label: w.unsure }])}</fieldset>
        </div>
        <div className="rounded-3xl bg-primary p-6 text-primary-foreground" aria-live="polite">
          <p className="text-sm font-semibold text-primary-foreground/75">{w.listTitle}</p>
          <p className="mt-1 text-2xl font-extrabold">{w.count(list.length)}</p>
          <ul className="mt-4 space-y-2">
            {list.map(({ code, why }) => {
              const r = byCode.get(code)!;
              const cut = cutoffText({ valid_rule: r.validRule, issued_within: r.issuedWithin }, lang);
              return (
                <li key={code} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-2xl border border-primary-foreground/10 bg-primary-foreground/5 p-3">
                  <span className="row-span-2 grid h-8 min-w-11 place-items-center rounded-lg bg-lime px-1.5 text-[0.75rem] font-bold text-lime-foreground" dir="ltr">{code}</span>
                  <p className="font-semibold" dir="auto">{docName(code, r.name, lang)}</p>
                  <p className="text-sm text-primary-foreground/80" dir="auto">
                    <span className="font-semibold text-lime">{cut ?? w.noDate}</span> {why}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-[0.8125rem] text-primary-foreground/75">{w.note}</p>
        </div>
      </div>
    </section>
  );
}
