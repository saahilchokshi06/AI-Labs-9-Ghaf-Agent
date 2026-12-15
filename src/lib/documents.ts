// Client-safe helpers for the Documents page (latest file per checklist document).
export const DOCUMENT_GROUPS = [
  { key: "company", codes: ["TL", "MOA", "SHR", "RES", "CGS"] },
  { key: "address", codes: ["ADR"] },
  { key: "people", codes: ["IDO", "IDS"] },
  { key: "bank", codes: ["BNK", "FIN", "SOF"] },
  { key: "licence", codes: ["LIC", "AML"] },
  { key: "fund", codes: ["FOD", "FML"] },
] as const;
export type DocumentGroupKey = (typeof DOCUMENT_GROUPS)[number]["key"];

export type ReviewStatus = "waiting" | "checked" | "decided" | "requested";
export type CheckOutcome = "passed" | "fix" | "person";

export interface DocumentSlot {
  documentCode: string;
  documentType: string;
  slot: number;
  slots: number;
  held: boolean;
  extraRequest?: import("./document-setup").ExtraRequest;
  latest: null | {
    id: string; fileName: string; mimeType: string; uploadedAt: string; pageCount: number | null;
    outcome: CheckOutcome | null; ruleFailed: string | null; cutoffDate: string | null; reviewStatus: ReviewStatus; canReplace: boolean;
  };
}

/** Ticket status → what the customer sees. Replace stays open until a service officer has taken the ticket. */
export function reviewStatusFor(ticketStatus: string | null): ReviewStatus {
  if (ticketStatus === "closed") return "decided";
  if (ticketStatus === "waiting_on_customer") return "requested";
  if (ticketStatus === "awaiting_compliance" || ticketStatus === "awaiting_senior") return "checked";
  return "waiting";
}
/** An officer's request remains open until registerUpload saves the replacement file. */
export function documentReviewStatus(ticketStatus: string|null, openMessage:boolean): ReviewStatus {
  return openMessage ? 'requested' : reviewStatusFor(ticketStatus);
}
export function canReplaceUpload(outcome: CheckOutcome | null, ticketStatus: string | null): boolean {
  if (outcome !== "passed") return true;
  return ticketStatus === null || ticketStatus === "new" || ticketStatus === "waiting_on_customer";
}

/** Newest upload per document and slot; earlier versions stay hidden from the customer. */
export function latestPerSlot<T extends { document_code: string; slot: number; uploaded_at: string }>(rows: T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of rows) {
    const key = `${r.document_code}:${r.slot}`;
    const cur = out.get(key);
    if (!cur || r.uploaded_at > cur.uploaded_at) out.set(key, r);
  }
  return out;
}

export function sniffFileType(bytes: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | "image/heic" | null {
  const s = (a: number, b: number) => String.fromCharCode(...bytes.slice(a, b));
  if (s(0, 4) === "%PDF") return "application/pdf";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && s(1, 4) === "PNG") return "image/png";
  if (s(0, 4) === "RIFF" && s(8, 12) === "WEBP") return "image/webp";
  if (s(4, 8) === "ftyp" && /^(heic|heix|mif1|msf1|heif)$/.test(s(8, 12))) return "image/heic";
  return null;
}
export function countPdfPages(bytes: Uint8Array): number | null {
  const text = new TextDecoder("latin1").decode(bytes);
  const n = (text.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  return n > 0 ? n : null;
}
export function safeFileName(name: string): string {
  return name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
}
