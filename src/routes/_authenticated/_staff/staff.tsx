import { createFileRoute } from "@tanstack/react-router";
import { StaffPage } from "@/components/ghaf/StaffPage";
import { insightsQueryOptions } from "@/lib/insights-query";
import { insightsFromSearch } from "@/lib/insights";
import { parseStaffSearch } from "@/lib/staff-search";
import { StaffError } from "@/components/ghaf/StaffError";

export const Route = createFileRoute("/_authenticated/_staff/staff")({
  validateSearch: parseStaffSearch,
  loaderDeps: ({ search }) => ({ insights: search.insights, insightsFrom: search.insightsFrom, insightsTo: search.insightsTo, insightsDoc: search.insightsDoc, insightsType: search.insightsType }),
  // Starts the Insights figures early. A failure shows inside the page, never instead of it.
  loader: ({ context, deps }) => {
    if (deps.insights === 'yes') void context.queryClient.prefetchQuery(insightsQueryOptions(insightsFromSearch(deps, new Date().toISOString()).filters));
  },
  errorComponent: StaffError,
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
