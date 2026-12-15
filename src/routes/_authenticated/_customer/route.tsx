import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { businessSearch } from '@/lib/businesses';

// Customer pages need the customer role (the server re-checks it on every request).
export const Route = createFileRoute("/_authenticated/_customer")({
  validateSearch: businessSearch,
  beforeLoad: ({ context, search, location }) => {
    if (context.viewer.role !== "customer") throw redirect({ to: "/staff" });
    const ids = context.viewer.businessIds ?? [];
    if (search.business && !ids.includes(search.business)) throw new Error('Business unavailable.');
    if (!search.business && ids.length > 1 && location.pathname === '/review') throw redirect({to:'/businesses'});
  },
  component: () => <Outlet />,
});
