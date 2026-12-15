/** Demo build only: replaces @/integrations/supabase/client.server with the in-browser database. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { demoClient } from "../db";

export const supabaseAdmin = demoClient as unknown as SupabaseClient<Database>;
