import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { isStaffRole } from "@/lib/accounts";

// The Staff desk needs a staff role (the server re-checks it on every request).
export const Route = createFileRoute("/_authenticated/_staff")({
  beforeLoad: ({ context }) => {
    if (!isStaffRole(context.viewer.role)) throw redirect({ to: "/review" });
  },
  component: () => <Outlet />,
});
