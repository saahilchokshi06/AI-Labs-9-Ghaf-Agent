import { documentMessage, STRINGS, CHECK_STRINGS, type Lang } from "./i18n";
import type { CheckResult } from "./document-check";
import { isExceptionRequest } from "./review";
import { AUTH_STRINGS } from "./auth-i18n";

export type Intent = "what_to_send" | "status" | "person" | "free_text" | "document_result" | "extra_request";

export interface ReplyContext {
  lang: Lang;
  toSend: number;
  sent: number;
  held: number;
  result?: CheckResult;
  /** Signed-in customer's own ID and business name; anything else is another customer. */
  ownId?: string;
  ownBusiness?: string | null;
  /** Profile not finished: no counts, only the profile prompt (handovers still work). */
  profileLocked?: boolean;
  extraDocument?: { name: string; reason: string };
  /** Signed-out visitor on the public Home page: general fixed replies only. */
  audience?: "public";
}

/** Fixed replies for signed-out visitors (Doc07 s3). No review data is available here. */
function publicReply(intent: Intent, text: string, lang: Lang): string {
  const en = lang === "en";
  if (intent === "person" || isExceptionRequest(text) || /complain|شكو/i.test(text)) return STRINGS[lang].handoverReply;
  if (intent === "what_to_send" || /document|send|need|مستند|أرسل/i.test(text) && intent === "free_text") {
    return en
      ? "Every business sends TL, MOA, SHR, RES, ADR, IDO and IDS, and BNK if it holds a bank account. Outside the UAE: add CGS. Licensed financial firm: add LIC, AML and FIN. Investment fund: add FIN, FOD and FML. Higher-risk industry: add SOF. A person at Ghaf Bank decides on every document. Source: Doc07 s3."
      : "ترسل كل شركة TL وMOA وSHR وRES وADR وIDO وIDS، وBNK إذا كان لديها حساب مصرفي. خارج الإمارات: أضف CGS. شركة مالية مرخّصة: أضف LIC وAML وFIN. صندوق استثمار: أضف FIN وFOD وFML. قطاع عالي المخاطر: أضف SOF. يقرر شخص في بنك الغاف بشأن كل مستند. المصدر: Doc07 القسم 3.";
  }
  if (intent === "status" || /review|status|مراجع|حالة/i.test(text)) {
    return en ? "Please log in to see your review. I can't see any review on this page." : "يرجى تسجيل الدخول لرؤية مراجعتك. لا يمكنني رؤية أي مراجعة في هذه الصفحة.";
  }
  return en ? "That isn't in our files. You can ask for a person." : "هذا غير موجود في ملفاتنا. يمكنك طلب التحدث إلى شخص.";
}

/** Rule: Nabat only discusses the signed-in customer. Another customer ID, or a company name that is not theirs, is declined. */
export function mentionsOtherCustomer(text: string, ownId: string | undefined, ownBusiness?: string | null): boolean {
  const ids = text.toUpperCase().match(/CU-?\s?\d{5}/g) ?? [];
  if (ids.some((id) => id.replace(/[-\s]/g, "") !== (ownId ?? "").replace("-", ""))) return true;
  const company = /\b(L\.?L\.?C|FZE|FZCO|FZ-LLC|Ltd|Limited|Inc|PJSC)\b|شركة|ذ\.م\.م/i;
  if (company.test(text)) {
    const own = (ownBusiness ?? "").toLowerCase().replace(/\s+(llc|l\.l\.c)$/, "");
    return !own || !text.toLowerCase().includes(own);
  }
  return false;
}

/**
 * Single entry point for every assistant reply.
 * Fixed answers for now; a language model will be connected here later.
 */
export function getReply(intent: Intent, text: string, ctx: ReplyContext): string {
  if (ctx.audience === "public") return publicReply(intent, text, ctx.lang);
  const left = Math.max(0,ctx.toSend - ctx.sent);
  const en = ctx.lang === "en";
  const handover = STRINGS[ctx.lang].handoverReply;
  if (intent === "free_text" && mentionsOtherCustomer(text, ctx.ownId, ctx.ownBusiness)) return AUTH_STRINGS[ctx.lang].ownOnly;
  if (intent === "person" || (intent === "free_text" && isExceptionRequest(text))) return handover;
  if (ctx.profileLocked) return STRINGS[ctx.lang].profileFirst;
  if (intent === "document_result") {
    if (!ctx.result || ctx.result.outcome === "person") return handover;
    return `${documentMessage(ctx.result, ctx.lang)} ${CHECK_STRINGS[ctx.lang].officer} ${STRINGS[ctx.lang].srcRules}`;
  }
  if (intent === "extra_request") return ctx.extraDocument ? (en ? `We need one more document from you: ${ctx.extraDocument.name}. ${ctx.extraDocument.reason}` : `نحتاج إلى مستند آخر منك: ${ctx.extraDocument.name}. ${ctx.extraDocument.reason}`) : "";
  switch (intent) {
    case "what_to_send":
      return en
        ? `You have ${left} document${left === 1 ? "" : "s"} left to send. They are listed under "Please send", each with the reason we need it.`
        : `بقي عليك إرسال ${left} من المستندات. تجدها في قائمة "يرجى إرسال" مع سبب طلب كل منها.`;
    case "status":
      return ctx.toSend === 0 ? STRINGS[ctx.lang].statusNothing : STRINGS[ctx.lang].statusReply(ctx.sent, ctx.toSend);
    case "free_text":
      return en
        ? `Thanks. I can't answer "${text.slice(0, 80)}" yet in this prototype. Try one of the options below, or ask for a person.`
        : "شكراً. لا يمكنني الإجابة على هذا بعد في هذا النموذج. جرّب أحد الخيارات أدناه، أو اطلب التحدث إلى شخص.";
  }
}
