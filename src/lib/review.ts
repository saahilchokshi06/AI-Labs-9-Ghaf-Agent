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

/** Rule: a request for an exception or more time is handed to a person. */
export function isExceptionRequest(text: string) {
  return /exception|more time|extension|extend|delay|postpone|deadline|later|استثناء|مهلة|وقت إضافي|تمديد|تأجيل/i.test(text);
}
