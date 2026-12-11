import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | undefined;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (typeof window === "undefined") {
    throw new Error("O cliente Supabase só pode ser usado no browser.");
  }

  if (browserClient) {
    return browserClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Define NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no frontend/.env.local.",
    );
  }

  const parsedSupabaseUrl = new URL(supabaseUrl);
  if (parsedSupabaseUrl.hostname.endsWith(".onrender.com")) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL está a apontar para a API Render. Usa a Project URL do Supabase.",
    );
  }

  const supabaseOrigin = parsedSupabaseUrl.origin;
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (apiBaseUrl && new URL(apiBaseUrl).origin === supabaseOrigin) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL está a apontar para a API FocusTrack. Usa a URL do projeto Supabase.",
    );
  }

  browserClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  });
  return browserClient;
}
