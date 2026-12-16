/**
 * The pages opened in this browser tab, so the Back button can return to the one before.
 * The browser keeps the order but does not say what the page before was, so each page is noted here
 * under its place in the history (the router numbers them).
 */
import { useEffect, useState } from 'react';
import { useRouter } from '@tanstack/react-router';

const KEY = 'ghaf-trail';
export type Trail = Record<string, string>;

const PUBLIC = ['/', '/login', '/documents'];
const isPublic = (href: string) => PUBLIC.includes(href.split(/[?#]/)[0]!.replace(/(.)\/$/, '$1'));

/** The page before this one, or null when there is none to return to. Sign-in pages never count for a signed-in page. */
export function previousPage(trail: Trail, index: number, href: string): string | null {
  const before = index > 0 ? trail[index - 1] : undefined;
  if (!before || before === href || isPublic(before) !== isPublic(href)) return null;
  return before;
}

function readTrail(): Trail {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Trail; } catch { return {}; }
}
/** Signing out: the next person must not go back to these pages. */
export function clearTrail(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
}
type Here = { href: string; state: { __TSR_index?: number } };
const indexOf = (l: Here) => l.state.__TSR_index ?? 0;

/** Notes every page as it opens. Used once, at the root of the app. */
export function useRecordTrail(): void {
  const router = useRouter();
  useEffect(() => {
    const note = () => {
      const here = router.history.location as Here;
      try { sessionStorage.setItem(KEY, JSON.stringify({ ...readTrail(), [indexOf(here)]: here.href })); } catch { /* storage blocked: Back uses the page above */ }
    };
    note();
    return router.subscribe('onResolved', note);
  }, [router]);
}

/** Goes to the page before in the app. If there is none (a shared link, or just signed in), to the page above. */
export function useBack(toPageAbove?: () => void): { goBack: () => void; canGoBack: boolean } {
  const router = useRouter();
  const before = () => { const here = router.history.location as Here; return previousPage(readTrail(), indexOf(here), here.href); };
  const [hasBefore, setHasBefore] = useState(false);
  useEffect(() => setHasBefore(before() !== null));
  return {
    canGoBack: hasBefore || Boolean(toPageAbove),
    goBack: () => { if (before()) router.history.back(); else toPageAbove?.(); },
  };
}
