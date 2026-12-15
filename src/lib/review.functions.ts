import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { splitReview } from "./review";
import { customerIdSchema } from "./accounts";
import type { CustomerReview } from "./review.server";

export const getReviewRows = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).parse(d))
  .handler(async ({ data, context }): Promise<CustomerReview> => {
    const { requireCustomer } = await import("./viewer.server");
    await requireCustomer(context, data.customerId);
    const { buildCustomerReview } = await import("./review.server");
    const review = await buildCustomerReview(data.customerId);
    if (!review.unlocked || review.referral) return review;
    const { held, toSend } = splitReview(review.rows);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Log is computed here, not sent by the browser, so it cannot be forged.
    const { error: lErr } = await supabaseAdmin.from("review_log").insert({
      customer_id: data.customerId,
      reused_codes: held.map((r) => r.document_code),
      asked_codes: toSend.map((r) => r.document_code),
    });
    if (lErr) console.error("review_log insert failed", lErr);
    return review;
  });
