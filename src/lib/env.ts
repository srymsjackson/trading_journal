const importMetaEnv = (import.meta as { env?: Record<string, string | undefined> }).env

export const env = {
  supabaseUrl: importMetaEnv?.VITE_SUPABASE_URL?.trim() ?? '',
  supabaseAnonKey: importMetaEnv?.VITE_SUPABASE_ANON_KEY?.trim() ?? '',
}

export const isSupabaseConfigured =
  env.supabaseUrl.length > 0 && env.supabaseAnonKey.length > 0