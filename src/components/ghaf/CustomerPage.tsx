import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Archive, ArrowRightCircle, ChevronUp, LayoutGrid, LifeBuoy, UserRound, X } from "lucide-react";
import { TopBar } from "@/components/ghaf/TopBar";
import { ChatPanel } from "@/components/ghaf/ChatPanel";
import { useAppState } from "@/components/ghaf/app-state";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getReviewRows } from "@/lib/review.functions";
import { splitReview } from "@/lib/review";
import { useMyDocuments, useMyMessages } from "@/components/ghaf/DocumentsLibrary";
import { DOCUMENTS_STRINGS } from "@/lib/documents-i18n";
import { DocumentsPanel } from "@/components/ghaf/DocumentsPanel";
import { CustomerOverview } from "@/components/ghaf/CustomerOverview";
import { VaultPanel } from "@/components/ghaf/VaultPanel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { requestedDocumentCounts } from '@/lib/businesses';
import { BusinessSwitcher } from "./BusinessSwitcher";
import { BackBar } from "./BackBar";
import { NabatLauncher } from "./NabatLauncher";

import { NextStepsPanel } from "./NextStepsPanel";
import { HelpCentrePanel } from "./HelpCentrePanel";
import { ProfilePanel, useProfile } from "./ProfilePanel";
import { PROFILE_STRINGS } from "@/lib/profile-i18n";
import { Lock } from "lucide-react";
export type Section = "profile" | "overview" | "documents" | "vault" | "next" | "help";
// Documents now live inside the Vault, so the menu has no separate Documents item.
const SECTIONS: Section[] = ["overview", "vault", "next", "help", "profile"];
const ICONS = { overview: LayoutGrid, vault: Archive, documents: Archive, next: ArrowRightCircle, help: LifeBuoy, profile: UserRound } as const;
const LOCKABLE: Section[] = ["overview", "documents", "vault", "next"];

export function CustomerPage({ initialSection = "overview" }: { initialSection?: Section }) {
  const { customerId } = useAppState();
  return <BusinessCustomerPage key={customerId} initialSection={initialSection} />;
}

function BusinessCustomerPage({ initialSection = 'overview' }: { initialSection?: Section }) {
  const navigate = useNavigate();
  const { t, lang, customerId, checkResults, requestPerson, handoverError } = useAppState();
  const pf = PROFILE_STRINGS[lang];
  const profileQuery = useProfile();
  const unlocked = profileQuery.data?.unlocked === true;
  const fetchRows = useServerFn(getReviewRows);
  const { data: review, isPending: reviewPending, isError } = useQuery({
    queryKey: ["periodic_review", customerId],
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    enabled: !!customerId && unlocked,
    queryFn: () => fetchRows({ data: { customerId: customerId } }),
  });
  const rows = review?.rows ?? [];
  const extraRequests = rows.flatMap(r => r.extraRequest ? [{...r.extraRequest, documentName: r.document_type ?? r.document_code}] : []);
  const referral = review?.referral === true;
  const docsQuery = useMyDocuments();
  const messagesQuery = useMyMessages();
  const isPending = profileQuery.isPending || (unlocked && (reviewPending || docsQuery.isPending));
  const inReview = review?.inReview === true;
  const { held: heldRows, toSend } = splitReview(rows);
  const [section, setSection] = useState<Section>(initialSection);
  const [selectedDocument, setSelectedDocument] = useState<string | null>(null);
  // The chat floats: closed (a button), open (a window) or minimised (a small bar).
  const [chat, setChat] = useState<"closed" | "open" | "min">("closed");

  useEffect(() => setSelectedDocument(null), [customerId]);
  // Browser tab title follows review vs new application.
  useEffect(() => {
    if (review) document.title = review.inReview ? "Your review · Ghaf Bank" : (lang === "ar" ? "طلبك · بنك غاف" : "Your application · Ghaf Bank");
  }, [review, lang]);
  useEffect(() => setSection(initialSection), [initialSection]);
  // A profile that is not finished or confirmed opens My profile; the server enforces the same lock.
  useEffect(() => {
    if (profileQuery.data && !profileQuery.data.unlocked && LOCKABLE.includes(section)) void navigate({ to: "/profile", search: {business:customerId} });
  }, [profileQuery.data, section, navigate]);

  // One count everywhere: each owner/operator copy is its own slot (Overview, Documents, chat).
  const slots = docsQuery.data?.slots ?? [];
  const sendSlots = slots.filter((s) => !s.held);
  const {total,sent,held} = requestedDocumentCounts(slots);
  const messageCount = new Set(sendSlots.filter((sl) => (messagesQuery.data ?? []).some((m) => m.documentCode === sl.documentCode)).map((sl) => sl.documentCode)).size;
  const slotOutcomes = Object.fromEntries(sendSlots.map((s) => [`${s.documentCode}:${s.slot}`, s.latest?.reviewStatus === 'requested' ? null : s.latest?.outcome ?? null]));
  const profileLocked = !profileQuery.isPending && !unlocked;
  const step = !isPending && sent === total ? 2 : 1;
  const empty = !isPending && !isError && unlocked && !referral && rows.length === 0;

  const onPerson = () => {
    const words = section === "help" ? t.helpCentre.ask : t.chips.person;
    void requestPerson({ text: words, source: 'page' }).then(() => {
      setChat("open");
    }).catch(() => {});
  };

  const label = (x: Section) => (x === "profile" ? pf.nav : t.nav[x]);
  // The page above, when there is no page to go back to.
  const goOverview = () => { setSection("overview"); setSelectedDocument(null); void navigate({ to: "/review", search: { section: "overview", business: customerId }, replace: true }); };
  // Documents opened from the Overview stay on the same address, so Back returns to the Overview here.
  const openedHere = section !== initialSection;
  const [fromOverview, setFromOverview] = useState(false);
  const selectDocument = (doc: string | null) => {
    if (doc === null && fromOverview) setSection(initialSection);
    setFromOverview(false);
    setSelectedDocument(doc);
  };
  const outstanding = Math.max(0, total - sent);
  const isActive = (s: Section) => section === s || (s === "vault" && section === "documents");
  const itemCls = (s: Section) => cn("flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-start text-sm font-semibold transition-colors",
    isActive(s) ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card hover:text-foreground");
  const nav = SECTIONS.map((s) => {
    const Icon = ICONS[s];
    const icon = <Icon className={cn("h-[1.125rem] w-[1.125rem] shrink-0", isActive(s) && "text-lime")} aria-hidden="true" />;
    if (LOCKABLE.includes(s) && !unlocked) {
      return (
        <span key={s} aria-disabled="true" className="flex min-h-11 flex-col justify-center rounded-xl px-3 py-2 text-start text-sm text-muted-foreground/70">
          <span className="inline-flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />{label(s)}</span>
          <span className="text-[0.75rem]">{pf.locked}</span>
        </span>
      );
    }
    if (s === "overview") return (
      <button key={s} type="button" onClick={() => { setSection(s); void navigate({ to: "/review", search: { section: s, business:customerId } }); }}
        aria-current={isActive(s) ? "page" : undefined} className={itemCls(s)}>{icon}{label(s)}</button>
    );
    return (
      <Link key={s} to={s === "next" ? "/next-steps" : s === "help" ? "/help-centre" : s === "profile" ? "/profile" : "/vault"} search={{business:customerId}}
        onClick={() => { if (s === "vault") { setSection("vault"); setSelectedDocument(null); } }}
        aria-current={isActive(s) ? "page" : undefined} className={itemCls(s)}>
        {icon}<span className="flex-1">{label(s)}</span>
        {s === "vault" && unlocked && outstanding > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-lime px-1.5 text-[0.75rem] font-extrabold text-lime-foreground" aria-label={t.toSendCount(outstanding)}>{outstanding}</span>}
      </Link>
    );
  });
  const guard = referral ? <div role="status" className="grid place-items-center rounded-3xl border border-border bg-card px-6 py-20 text-center text-lg font-semibold">{pf.referral}</div>
    : isPending ? <div className="space-y-4" aria-busy="true" aria-label={t.loading}><Skeleton className="h-28 w-full rounded-3xl" /><Skeleton className="h-44 w-full rounded-3xl" /><Skeleton className="h-36 w-full rounded-3xl" /></div>
    : isError ? <div className="grid place-items-center rounded-3xl border border-border bg-card py-16 text-center text-destructive">{t.loadError}</div>
    : empty ? <div className="grid place-items-center rounded-3xl border border-border bg-card py-24 text-center text-lg font-semibold">{t.noRows}</div>
    : null;
  const chatProps = { toSend: total, sent, held, empty, locked: profileLocked, extraRequests, officerMessages: (messagesQuery.data ?? []).map((m) => { const name = slots.find((s) => s.documentCode === m.documentCode)?.documentType; return { ...m, ...(name ? { documentName: name } : {}) }; }) };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <div className="mx-auto grid max-w-[80rem] gap-6 px-4 py-6 md:grid-cols-[15rem_minmax(0,1fr)] md:px-6">
        <aside className="hidden md:block">
          <div className="sticky top-24 flex flex-col gap-5">
            <BusinessSwitcher />
            <nav className="flex flex-col gap-1" aria-label={t.yourAccount}>{nav}</nav>
            <div className="rounded-2xl bg-primary p-4 text-primary-foreground">
              <p className="font-bold">{t.needHand}</p>
              <p className="mt-1 text-[0.8125rem] text-primary-foreground/80">{t.needHandBody}</p>
              <Button type="button" onClick={() => setChat("open")} className="mt-3 min-h-11 rounded-full bg-lime font-semibold text-lime-foreground hover:bg-lime/90">{t.askAssistant}</Button>
            </div>
          </div>
        </aside>
        <div className="space-y-3 md:hidden">
          <BusinessSwitcher />
          {/* One row that scrolls sideways; items keep their width so words never break letter by letter. */}
          <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&>*]:shrink-0 [&>*]:whitespace-nowrap [&_*]:[overflow-wrap:normal]" aria-label={t.yourAccount}>{nav}</nav>
        </div>

        <main className="min-w-0 pb-24">
          {section !== "overview" && !selectedDocument && (
            <BackBar trail={[t.nav.overview, label(section === "documents" ? "vault" : section)]} inPage={openedHere} onBack={openedHere ? () => setSection(initialSection) : goOverview} />
          )}
          {handoverError && <p role="alert" className="mb-4 text-sm text-destructive">{t.handoverError}</p>}
          {section === "profile" ? (
            <ProfilePanel />
          ) : section === "help" ? (
            <HelpCentrePanel total={total} sent={sent} held={held} onPerson={onPerson} />
          ) : section === "vault" || section === "documents" ? (
            <div className="space-y-6">
              {!selectedDocument && <header>
                <h1 className="text-3xl font-extrabold md:text-4xl">{t.vault.heading}</h1>
                <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t.vault.sub}</p>
              </header>}
              {guard ?? <DocumentsPanel embedded rows={toSend} selected={selectedDocument} onSelect={selectDocument} onBack={() => setSection("overview")} onPerson={onPerson} />}
              {!selectedDocument && <VaultPanel embedded />}
            </div>
          ) : guard ? guard : section === "overview" ? (
            <>
            {messageCount > 0 && (
              <div role="status" className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl border border-warning/45 bg-warning/15 p-4" data-testid="message-notice">
                <p className="text-sm font-semibold">{DOCUMENTS_STRINGS[lang].messageNotice(messageCount)}</p>
                <Button type="button" variant="outline" className="min-h-11 rounded-full bg-background" onClick={() => {
                  setSelectedDocument(null); setSection("documents");
                  const first = sendSlots.find((sl) => (messagesQuery.data ?? []).some((m) => m.documentCode === sl.documentCode));
                  if (first) setTimeout(() => document.getElementById(`doc-${first.documentCode}-${first.slot}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
                }}>{DOCUMENTS_STRINGS[lang].viewMessage}</Button>
              </div>
            )}
            <CustomerOverview total={total} sent={sent} step={step} toSend={toSend} heldDocs={heldRows} results={checkResults} slotOutcomes={slotOutcomes} inReview={inReview}
              onUpload={(doc) => { setFromOverview(true); setSelectedDocument(doc); setSection("documents"); window.scrollTo({ top: 0 }); }} onOpenVault={() => setSection("documents")} onPerson={onPerson} />
            </>
          ) : (
            <NextStepsPanel total={total} sent={sent} held={held} />
          )}
        </main>
      </div>

      {chat === "closed" && <NabatLauncher onOpen={() => setChat("open")} messages={messagesQuery.data?.length ?? 0} />}
      {chat === "min" && (
        <div className="fixed bottom-5 end-5 z-40 flex w-[min(20rem,calc(100vw-2.5rem))] items-center gap-1 rounded-2xl bg-primary py-1.5 ps-4 pe-1.5 text-primary-foreground shadow-lg">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.assistant} · {t.aiAssistant}</span>
          <button type="button" onClick={() => setChat("open")} aria-label={t.openChat} className="grid size-11 place-items-center rounded-xl hover:bg-primary-foreground/10"><ChevronUp className="size-5" /></button>
          <button type="button" onClick={() => setChat("closed")} aria-label={t.closeChat} className="grid size-11 place-items-center rounded-xl hover:bg-primary-foreground/10"><X className="size-5" /></button>
        </div>
      )}
      {/* Kept mounted while minimised so the conversation survives. */}
      <section aria-label={t.assistant} hidden={chat !== "open"}
        className="fixed inset-x-3 bottom-3 z-40 h-[min(85dvh,40rem)] sm:inset-x-auto sm:end-5 sm:bottom-5 sm:w-[24rem]">
        {chat !== "closed" && <ChatPanel {...chatProps} onMinimise={() => setChat("min")} onClose={() => setChat("closed")} />}
      </section>
    </div>
  );
}
