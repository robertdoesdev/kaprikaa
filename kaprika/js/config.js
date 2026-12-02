// Copy .env.example values into your build tool, or set window.__ENV before main.js loads.
export const config = {
  supabaseUrl: window.__ENV?.SUPABASE_URL ?? '',
  supabaseAnonKey: window.__ENV?.SUPABASE_ANON_KEY ?? '',
};
export const isBackendConnected = () => Boolean(config.supabaseUrl && config.supabaseAnonKey);
