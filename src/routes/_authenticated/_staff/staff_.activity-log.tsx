import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ActivityLogPage } from "@/components/ghaf/ActivityLogPage";
import { activityQueryOptions } from "@/lib/activity-query";

export const Route = createFileRoute("/_authenticated/_staff/staff_/activity-log")({
  validateSearch: z.object({ from: z.string().optional(), to: z.string().optional(), user: z.string().optional(), role: z.string().optional(), action: z.string().optional() }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(activityQueryOptions(deps)),
  errorComponent: () => <p role="alert" className="p-6">Could not load the activity log. Please check the filters and try again.</p>,
  notFoundComponent: () => <p className="p-6">Page not found.</p>,
  head: () => ({ meta: [{ title: "Activity log · Staff desk · Ghaf Bank" }, { name: "robots", content: "noindex" }] }),
  component: ActivityRoute,
});

function ActivityRoute() {
  return <ActivityLogPage search={Route.useSearch()} />;
}
