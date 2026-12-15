import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getDemoCustomers, type DemoCustomer } from "@/lib/customer-extras.functions";
import { saveHandover } from "@/lib/handover.functions";
import type { HandoverInput } from "@/lib/handover";
import { STRINGS, type Lang, type Strings } from "@/lib/i18n";
import { getMyAccount, setMyLanguage } from "@/lib/auth.functions";
import { supabase } from "@/integrations/supabase/client";
import type { Viewer } from "@/lib/accounts";
import type { CheckResult } from "@/lib/document-check";
import { useRouterState } from '@tanstack/react-router';

interface AppState {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  largerText: boolean;
  toggleLargerText: () => void;
  t: Strings;
  /** Signed-in customer ID; empty for staff or signed-out visitors. */
  customerId: string;
  viewer: Viewer | null;
  demoCustomers: DemoCustomer[];
  currentCustomer: DemoCustomer | null;
  checkResults: Record<string, CheckResult>;
  checkEvents: CheckResult[];
  personRequests: number;
  handoverError: boolean;
  handoverBusy: boolean;
  requestPerson: (request?: { text?: string; source?: "chat" | "page"; publish?: boolean }) => Promise<string>;
  recordCheck: (customer: string, result: CheckResult) => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const saveLang = useServerFn(setMyLanguage);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [largerText, setLargerText] = useState(false);
  const fetchViewer = useServerFn(getMyAccount);
  const { data: viewer = null } = useQuery({
    queryKey: ["viewer"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      return data.session ? fetchViewer() : null;
    },
    staleTime: Infinity,
    retry: false,
  });
  // The account's saved language wins once signed in; the browser copy covers the sign-in screen.
  useEffect(() => {
    if (viewer?.uiLanguage) setLangState(viewer.uiLanguage);
  }, [viewer?.uiLanguage]);
  useEffect(() => {
    try { const saved = localStorage.getItem("ghaf_lang"); if (saved === "en" || saved === "ar") setLangState(saved); } catch { /* ignore */ }
  }, []);
  const setLang = (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("ghaf_lang", l); } catch { /* ignore */ }
    if (viewer) void saveLang({ data: { lang: l } }).catch(() => {});
  };
  const searchStr = useRouterState({ select: state => state.location.searchStr });
  const selectedBusiness = new URLSearchParams(searchStr).get('business');
  const customerId = viewer?.role === 'customer' ? (selectedBusiness ? (viewer.businessIds?.includes(selectedBusiness) ? selectedBusiness : '') : (viewer.businessIds?.includes(viewer.accountId) ? viewer.accountId : viewer.businessIds?.[0] ?? '')) : '';
  const fetchDemos = useServerFn(getDemoCustomers);
  const { data: demoCustomers = [] } = useQuery({
    queryKey: ["demo_customers", viewer?.accountId ?? ""],
    queryFn: () => fetchDemos(),
    enabled: viewer !== null,
    staleTime: 60 * 60_000,
  });
  const currentCustomer = demoCustomers.find((c) => c.customer_id === customerId) ?? null;
  const [checkResults, setCheckResults] = useState<Record<string, CheckResult>>({});
  const [resultCustomer, setResultCustomer] = useState(customerId);
  const [checkEvents, setCheckEvents] = useState<CheckResult[]>([]);
  const [personRequests, setPersonRequests] = useState(0);
  const [handoverCustomer, setHandoverCustomer] = useState(customerId);
  const sendHandover = useServerFn(saveHandover);
  const [handoverError, setHandoverError] = useState(false);
  const [handoverBusy, setHandoverBusy] = useState(false);
  const pendingRequest = useRef<HandoverInput | null>(null);
  const sending = useRef(false);
  const requestPerson: AppState['requestPerson'] = async (request = {}) => {
    if (sending.current) throw new Error('Request in progress.');
    const text = request.text ?? STRINGS[lang].chips.person;
    const source = request.source ?? 'page';
    if (!customerId) throw new Error('Not signed in as a customer.');
    setHandoverCustomer(customerId);
    const previous = pendingRequest.current;
    const input: HandoverInput = previous && previous.customerId === customerId && previous.text === text && previous.source === source && previous.lang === lang
      ? previous : { customerId: customerId as HandoverInput['customerId'], text, source, lang, eventKey: crypto.randomUUID() };
    pendingRequest.current = input;
    sending.current = true; setHandoverBusy(true); setHandoverError(false);
    try {
      const response = await sendHandover({ data: input });
      pendingRequest.current = null;
      if (input.customerId === currentCustomerRef.current && request.publish !== false) setPersonRequests((n) => n + 1);
      return response.reply;
    } catch (error) {
      if (input.customerId === currentCustomerRef.current) setHandoverError(true);
      throw error;
    } finally { sending.current = false; setHandoverBusy(false); }
  };
  const currentCustomerRef = useRef(customerId);
  currentCustomerRef.current = customerId;
  // A different signed-in account starts from a clean slate.
  useEffect(() => {
    setCheckResults({});
    setCheckEvents([]);
    setPersonRequests(0);
    setHandoverError(false);
    pendingRequest.current = null;
  }, [customerId]);
  const recordCheck = (customer: string, result: CheckResult) => {
    if (customer !== currentCustomerRef.current) return;
    setResultCustomer(customer);
    setCheckResults((previous) => ({ ...previous, [result.documentCode]: result }));
    setCheckEvents((previous) => previous.some((r) => r.submissionKey === result.submissionKey) ? previous : [...previous, result]);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("ghaf_theme");
      if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
      const savedText = localStorage.getItem("ghaf_larger_text");
      if (savedText === "1") setLargerText(true);
    } catch { /* ignore storage errors */ }
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try { localStorage.setItem("ghaf_theme", theme); } catch { /* ignore */ }
  }, [theme]);
  useEffect(() => {
    document.documentElement.classList.toggle("larger-text", largerText);
    try { localStorage.setItem("ghaf_larger_text", largerText ? "1" : "0"); } catch { /* ignore */ }
  }, [largerText]);
  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  const toggleLargerText = () => setLargerText((prev) => !prev);
  return (
    <Ctx.Provider value={{
      lang, setLang, theme, toggleTheme, largerText, toggleLargerText, t: STRINGS[lang],
      customerId, viewer, demoCustomers, currentCustomer,
      checkResults: resultCustomer === customerId ? checkResults : {}, checkEvents: resultCustomer === customerId ? checkEvents : [], recordCheck, personRequests: handoverCustomer === customerId ? personRequests : 0, requestPerson, handoverError: handoverCustomer === customerId && handoverError, handoverBusy: handoverCustomer === customerId && handoverBusy,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAppState() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppState outside provider");
  return v;
}
