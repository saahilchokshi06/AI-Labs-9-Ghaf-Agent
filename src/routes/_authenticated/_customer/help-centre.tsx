import { createFileRoute } from "@tanstack/react-router";
import { CustomerPage } from "@/components/ghaf/CustomerPage";

export const Route = createFileRoute("/_authenticated/_customer/help-centre")({
  head: () => ({ meta: [
    { title: "Help centre · Ghaf Bank Document Check" },
    { name: "description", content: "Answers about document reuse, readable scans, languages and who decides at your Ghaf Bank review." },
    { property: "og:title", content: "Help centre · Ghaf Bank Document Check" },
    { property: "og:description", content: "Answers about document reuse, readable scans, languages and who decides at your Ghaf Bank review." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <CustomerPage initialSection="help" />,
});