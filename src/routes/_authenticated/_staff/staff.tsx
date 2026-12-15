import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { StaffPage } from "@/components/ghaf/StaffPage";
import { insightsQueryOptions } from "@/lib/insights-query";

export const Route = createFileRoute("/_authenticated/_staff/staff")({
  validateSearch: z.object({ customer: z.string().optional(), setup: z.string().optional(), setupKind: z.string().optional(), setupDoc: z.string().optional(), setupAuthor: z.string().optional(), setupFrom: z.string().optional(), setupTo: z.string().optional(), setupPage: z.number().optional(), insights: z.string().optional(), tab: z.string().optional(), md: z.string().optional(), insightsFrom: z.string().optional(), insightsTo: z.string().optional(), insightsDoc: z.string().optional(), insightsType: z.string().optional() }),
  loaderDeps: ({ search }) => ({ insights: search.insights, from: search.insightsFrom, to: search.insightsTo, document: search.insightsDoc, type: search.insightsType }),
  loader: async ({ context, deps }) => {
    if (deps.insights === 'yes') await context.queryClient.ensureQueryData(insightsQueryOptions({ ...(deps.from ? { from: deps.from } : {}), ...(deps.to ? { to: deps.to } : {}), document: deps.document ?? '', type: (['document_check','person_review','exception','callback'].includes(deps.type ?? '') ? deps.type : '') as 'document_check' | 'person_review' | 'exception' | 'callback' | '' }));
  },
  errorComponent: () => <p role="alert" className="p-6">Could not load Insights. Please check the filters and try again.</p>,
  notFoundComponent: () => <p className="p-6">Page not found.</p>,
  head: () => ({
    meta: [
      { title: "Staff screen · Ghaf Bank Document Check" },
      { name: "description", content: "Staff view of the Ghaf Bank periodic document review prototype." },
      { property: "og:title", content: "Staff screen · Ghaf Bank Document Check" },
      { property: "og:description", content: "Staff view of the Ghaf Bank periodic document review prototype." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StaffRoute,
});

function StaffRoute() {
  const { customer } = Route.useSearch();
  return <StaffPage {...(customer ? { initialCustomer: customer } : {})} />;
}
