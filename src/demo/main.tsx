/**
 * Demo build entry (GitHub Pages preview). Runs the real routes and components in the browser
 * against the in-browser database in ./db.ts. Hash URLs (#/vault), so any static host works.
 */
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createHashHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { Route as rootRoute } from "@/routes/__root";
import { resetDemo } from "./db";
import "@/styles.css";

// The root route's shell renders <html> and <body> for server rendering; a browser-only build mounts into #root instead.
(rootRoute.options as { shellComponent?: unknown }).shellComponent = undefined;

const queryClient = new QueryClient();
const router = createRouter({
  routeTree,
  context: { queryClient },
  history: createHashHistory(),
  scrollRestoration: true,
  defaultPreloadStaleTime: 0,
});

function DemoBadge() {
  const [open, setOpen] = useState(false);
  return (
    <div className="fixed bottom-4 start-4 z-[60] max-w-[calc(100vw-2rem)] text-sm">
      {open ? (
        <div role="dialog" aria-label="About this demo" className="w-80 max-w-full rounded-2xl border border-border bg-card p-4 shadow-xl">
          <p className="font-semibold">Demo preview</p>
          <p className="mt-1 text-muted-foreground">
            The real app screens with sample data, running only in this browser. Nothing reaches Ghaf Bank or Lovable, and the AI gives a fixed answer.
          </p>
          <p className="mt-2 text-muted-foreground">
            Sign in with a demo ID, such as CU-00436 for a customer or SO-01, CO-01 or SCO-01 for staff. Any password works.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="min-h-10 rounded-full bg-primary px-4 font-semibold text-primary-foreground"
              onClick={() => { resetDemo(); window.location.hash = "#/"; window.location.reload(); }}>
              Reset demo data
            </button>
            <button type="button" className="min-h-10 rounded-full border border-border px-4 font-semibold" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-4 font-semibold shadow-md">
          <span className="h-2 w-2 rounded-full bg-gold" aria-hidden="true" />
          Demo preview
        </button>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
    <DemoBadge />
  </StrictMode>,
);
