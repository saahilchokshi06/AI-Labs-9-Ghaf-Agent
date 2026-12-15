import { createFileRoute } from "@tanstack/react-router";
import { CustomerPage } from "@/components/ghaf/CustomerPage";

export const Route = createFileRoute("/_authenticated/_customer/vault")({
  head: () => ({
    meta: [
      { title: "My vault · Ghaf Bank Document Check" },
      { name: "description", content: "View documents Ghaf Bank holds for your business and add renewal dates to your calendar." },
      { property: "og:title", content: "My vault · Ghaf Bank Document Check" },
      { property: "og:description", content: "View documents Ghaf Bank holds for your business and add renewal dates to your calendar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <CustomerPage initialSection="vault" />,
});