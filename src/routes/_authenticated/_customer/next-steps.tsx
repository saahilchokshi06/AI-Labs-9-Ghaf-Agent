import { createFileRoute } from "@tanstack/react-router";
import { CustomerPage } from "@/components/ghaf/CustomerPage";

export const Route = createFileRoute("/_authenticated/_customer/next-steps")({
  head: () => ({ meta: [
    { title: "Next steps · Ghaf Bank Document Check" },
    { name: "description", content: "Your document review steps, who acts next, and how to ask for a person at Ghaf Bank." },
    { property: "og:title", content: "Next steps · Ghaf Bank Document Check" },
    { property: "og:description", content: "Your document review steps, who acts next, and how to ask for a person at Ghaf Bank." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <CustomerPage initialSection="next" />,
});
