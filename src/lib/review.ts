// Client-safe types and rules for the "Your review" card (review-prep, Doc07 s6).
export const REVIEW_CUSTOMER_IDS = ["CU-00442", "CU-00435", "CU-01441", "CU-00436"] as const;

/** Display columns only. industry_risk and the review reason are deliberately absent and never leave the server. */
export interface ReviewRow {
  document_code: string;
  document_type: string | null;
  ghaf_holds_document: string | null;
  held_still_valid_and_current_at_review: string | null;
  why_not_valid_or_current: string | null;
  /** From document_rules (Doc07 s3), joined on document_code. Null when no rule row exists. */
  rule: { valid_rule: string | null; issued_within: string | null } | null;
  /** How many copies: one per 25% owner (IDO) or per account operator (IDS). */
  slots?: number;
  extraRequest?: import("./document-setup").ExtraRequest;
  ruleTextEn?: string;
  ruleTextAr?: string;
}

/** Rule: held only when ghaf_holds_document AND held_still_valid_and_current_at_review are both exactly "Yes". Values used as given; no date maths. */
export function splitReview(rows: ReviewRow[]) {
  const isHeld = (r: ReviewRow) => r.ghaf_holds_document === "Yes" && r.held_still_valid_and_current_at_review === "Yes";
  return { held: rows.filter(isHeld), toSend: rows.filter((r) => !isHeld(r)) };
}

/**
 * Rule: a request for an exception or more time is handed to a person.
 * "later" and "deadline" count only with a wish to send later or to move the date: "What is the deadline?" is a question, not a request.
 */
export function isExceptionRequest(text: string) {
  const t = text.replace(/[\u064B-\u0652]/g, "");
  return /\b(exceptions?|exempt(ion)?|extensions?|extend(ed|ing)?|delay(ed|ing)?|postpone(d|ment)?)\b|\b(more|extra|additional) time\b/i.test(t)
    || /\b(send|submit|upload|provide|bring|deliver|finish|complete)\b[^.?!\n]{0,60}\b(later|(after|past) the deadline)\b/i.test(t)
    || /\b(move|change|push|miss(ed)?|new|later|longer|another|different)\b[^.?!\n]{0,30}\bdeadline\b/i.test(t)
    || /استثناء|(?<!ال)مهلة|وقت(ا)? [إا]ضافي|تمديد|ت[أا]جيل|(إرسال|ارسال|أرسل|ارسل|تقديم|أقدم|رفع|أرفع)[^.؟!\n]{0,60}لاحق/.test(t);
}
