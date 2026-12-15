import { createFileRoute } from "@tanstack/react-router";
import { CustomerPage } from "@/components/ghaf/CustomerPage";

export const Route = createFileRoute("/_authenticated/_customer/review")({
  validateSearch: (search: Record<string, unknown>): { section?: "overview" | "documents" | "help" } => search["section"] === "documents" ? { section: "documents" } : search["section"] === "help" ? { section: "help" } : {},
  head: () => ({
    meta: [
      { title: "Your review · Ghaf Bank Document Check" },
      { name: "description", content: "See which documents Ghaf Bank needs for your periodic business review, and send them." },
      { property: "og:title", content: "Your review · Ghaf Bank Document Check" },
      { property: "og:description", content: "See which documents Ghaf Bank needs for your periodic business review, and send them." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { section } = Route.useSearch();
  return <CustomerPage initialSection={section ?? "overview"} />;
}
