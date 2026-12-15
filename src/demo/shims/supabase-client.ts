/** Demo build only: replaces @/integrations/supabase/client with the in-browser database. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { demoClient } from "../db";

export const supabase = demoClient as unknown as SupabaseClient<Database>;
