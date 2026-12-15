import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getMyAccount } from "@/lib/auth.functions";

// Session lives in browser storage, so this gate runs client-side only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/login" });
    const viewer = await context.queryClient.fetchQuery({ queryKey: ["viewer"], queryFn: () => getMyAccount(), staleTime: Infinity });
    if (!viewer) {
      await supabase.auth.signOut();
      throw redirect({ to: "/login" });
    }
    return { viewer };
  },
  component: () => <Outlet />,
});
