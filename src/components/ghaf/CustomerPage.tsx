import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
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
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { requestedDocumentCounts } from '@/lib/businesses';

import { NextStepsPanel } from "./NextStepsPanel";
import { HelpCentrePanel } from "./HelpCentrePanel";
import { ProfilePanel, useProfile } from "./ProfilePanel";
import { PROFILE_STRINGS } from "@/lib/profile-i18n";
import { Lock } from "lucide-react";
export type Section = "profile" | "overview" | "documents" | "vault" | "next" | "help";
const SECTIONS: Section[] = ["profile", "overview", "documents", "vault", "next", "help"];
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
  const [chatOpen, setChatOpen] = useState(false);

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
      if (window.matchMedia("(max-width: 1279px)").matches) setChatOpen(true);
    }).catch(() => {});
  };

  const label = (x: Section) => (x === "profile" ? pf.nav : t.nav[x]);
  const nav = SECTIONS.map((s) => {
    if (LOCKABLE.includes(s) && !unlocked) {
      return (
        <span key={s} aria-disabled="true" className="flex min-h-11 flex-col justify-center rounded-xl px-3 py-2 text-start text-sm text-muted-foreground/70">
          <span className="inline-flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />{label(s)}</span>
          <span className="text-[0.75rem]">{pf.locked}</span>
        </span>
      );
    }
    return s === "next" || s === "help" || s === "vault" || s === "profile" ? (
    <Button key={s} variant="ghost" asChild className={cn("min-h-11 justify-start rounded-xl px-3 py-2 text-start text-sm", section === s ? "bg-tint font-semibold text-primary" : "text-muted-foreground")}>
      <Link to={s === "next" ? "/next-steps" : s === "help" ? "/help-centre" : s === "profile" ? "/profile" : "/vault"} search={{business:customerId}} aria-current={section === s ? "page" : undefined}>{label(s)}</Link>
    </Button>
  ) : (
    <Button
      key={s}
      variant="ghost"
      type="button"
      onClick={() => { setSection(s); if (s === "documents") setSelectedDocument(null); void navigate({ to: "/review", search: { section: s, business:customerId } }); }}
      aria-current={section === s ? "page" : undefined}
      className={cn(
        "min-h-11 justify-start rounded-xl px-3 py-2 text-start text-sm font-medium transition-colors",
        section === s ? "bg-tint font-semibold text-primary" : "text-muted-foreground hover:bg-card hover:text-foreground",
      )}
    >
      {label(s)}
    </Button>
  );
  });


  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <div className="mx-auto grid max-w-[90rem] gap-6 px-4 py-6 md:grid-cols-[12.5rem_minmax(0,1fr)] md:px-6 xl:grid-cols-[12.5rem_minmax(0,1fr)_23.75rem]">
        <aside className="hidden md:block">
          <p className="mb-3 px-3 text-[0.8125rem] font-semibold text-muted-foreground">{t.yourAccount}</p>
          <nav className="flex flex-col gap-1">{nav}</nav>
        </aside>
        <nav className="flex flex-wrap gap-1 border-b border-border pb-3 md:hidden">{nav}</nav>

        <main className="min-w-0">
          {handoverError && <p role="alert" className="mb-4 text-sm text-destructive">{t.handoverError}</p>}
          {section === "profile" ? (
            <ProfilePanel />
          ) : (section !== "help" && section !== "vault") && referral ? (
            <div role="status" className="grid place-items-center rounded-3xl border border-border bg-card px-6 py-20 text-center text-lg font-semibold">{pf.referral}</div>
          ) : (section !== "help" && section !== "vault") && isPending ? (
            <div className="space-y-4" aria-busy="true" aria-label={t.loading}>
              <Skeleton className="h-28 w-full rounded-3xl" />
              <Skeleton className="h-44 w-full rounded-3xl" />
              <Skeleton className="h-36 w-full rounded-3xl" />
            </div>
          ) : (section !== "help" && section !== "vault") && isError ? (
            <div className="grid place-items-center rounded-3xl border border-border bg-card py-16 text-center text-destructive">
              {t.loadError}
            </div>
          ) : (section !== "help" && section !== "vault") && empty ? (
            <div className="grid place-items-center rounded-3xl border border-border bg-card py-24 text-center text-lg font-semibold">{t.noRows}</div>
          ) : section === "overview" ? (
            <>
            {messageCount > 0 && (
              <div role="status" className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl border border-warning/45 bg-warning/15 p-4" data-testid="message-notice">
                <p className="text-sm font-semibold">{DOCUMENTS_STRINGS[lang].messageNotice(messageCount)}</p>
                <Button type="button" variant="outline" className="min-h-11 rounded-full bg-background" onClick={() => {
                  setSelectedDocument(null); setSection("documents"); void navigate({ to: "/review", search: { section: "documents", business:customerId } });
                  const first = sendSlots.find((sl) => (messagesQuery.data ?? []).some((m) => m.documentCode === sl.documentCode));
                  if (first) setTimeout(() => document.getElementById(`doc-${first.documentCode}-${first.slot}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
                }}>{DOCUMENTS_STRINGS[lang].viewMessage}</Button>
              </div>
            )}
            <CustomerOverview total={total} sent={sent} step={step} toSend={toSend} heldDocs={heldRows} results={checkResults} slotOutcomes={slotOutcomes} inReview={inReview}
              onUpload={(doc) => { setSelectedDocument(doc); setSection("documents"); }} onPerson={onPerson} />
            </>
          ) : section === "documents" ? (
            <DocumentsPanel rows={toSend} selected={selectedDocument} onSelect={setSelectedDocument} onBack={() => setSection("overview")} onPerson={onPerson} />
          ) : section === "vault" ? (
            <VaultPanel />
          ) : section === "next" ? (
            <NextStepsPanel total={total} sent={sent} held={held} onPerson={onPerson} />
          ) : (
            <HelpCentrePanel total={total} sent={sent} held={held} onPerson={onPerson} />
          )}
        </main>

        <aside id="chat" className="hidden xl:sticky xl:top-24 xl:block xl:h-[calc(100vh-7.5rem)]">
          <ChatPanel toSend={total} sent={sent} held={held} empty={empty} locked={profileLocked} extraRequests={extraRequests} />
        </aside>
      </div>

      <Button
        type="button"
        onClick={() => setChatOpen(true)}
        aria-label={t.openChat}
        className="fixed bottom-5 end-5 z-40 grid size-14 place-items-center rounded-full bg-primary text-lime shadow-lg xl:hidden"
      >
        <MessageCircle className="size-6" />
      </Button>

      <Drawer open={chatOpen} onOpenChange={setChatOpen}>
        <DrawerContent className="h-[85vh] p-0">
          <DrawerHeader className="sr-only">
            <DrawerTitle>{t.assistant}</DrawerTitle>
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-hidden p-3">
            <ChatPanel toSend={total} sent={sent} held={held} empty={empty} locked={profileLocked} extraRequests={extraRequests} />
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
