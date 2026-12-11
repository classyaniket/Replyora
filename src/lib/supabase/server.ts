import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env, isSupabaseConfigured } from "@/lib/env";

/**
 * Server-side Supabase client using the anon key.
 * Suitable for owner-scoped reads when paired with RLS policies.
 * For this single-owner app, most server mutations use the admin client
 * in controlled server routes; this client is provided for completeness.
 */

let _server: SupabaseClient | null = null;

export function getSupabaseServer(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (_server) return _server;
  _server = createClient(env.public.supabaseUrl, env.public.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return _server;
}
