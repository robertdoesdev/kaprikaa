import { ENV } from './env.js';

// Reject secret keys so a service-role key can never be used from the browser.
function isPublicKey(key) {
  if (!key || key.startsWith('sb_secret_')) return false;
  const parts = key.split('.');
  if (parts.length !== 3) return true;
  try {
    return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))).role !== 'service_role';
  } catch {
    return false;
  }
}

export const SUPABASE_URL = (ENV.SUPABASE_URL || '').replace(/\/+$/, '');
export const SUPABASE_KEY = isPublicKey(ENV.SUPABASE_ANON_KEY) ? ENV.SUPABASE_ANON_KEY : '';
export const AUTH_MODE = SUPABASE_URL && SUPABASE_KEY ? 'supabase' : 'local';
export const ADMIN_EMAILS = (ENV.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
