import { createFileRoute } from "@tanstack/react-router";
import { CustomerPage } from "@/components/ghaf/CustomerPage";

export const Route = createFileRoute("/_authenticated/_customer/profile")({
  head: () => ({ meta: [
    { title: "My profile · Ghaf Bank Document Check" },
    { name: "description", content: "Tell Ghaf Bank about your business so we know which documents you need to send." },
    { property: "og:title", content: "My profile · Ghaf Bank Document Check" },
    { property: "og:description", content: "Tell Ghaf Bank about your business so we know which documents you need to send." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <CustomerPage initialSection="profile" />,
});
