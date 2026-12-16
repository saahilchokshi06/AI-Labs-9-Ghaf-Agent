import { createFileRoute } from "@tanstack/react-router";
import { StaffTicketPage } from "@/components/ghaf/StaffTicketPage";

export const Route = createFileRoute("/_authenticated/_staff/staff_/tickets/$ticketId")({
  head: ({ params }) => ({ meta: [{ title: `${params.ticketId} · Staff desk · Ghaf Bank` }, { name: "robots", content: "noindex" }] }),
  component: TicketRoute,
});

function TicketRoute() {
  const { ticketId } = Route.useParams();
  return <StaffTicketPage key={ticketId} ticketCode={ticketId} />;
}
