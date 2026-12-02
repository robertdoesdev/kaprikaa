// INTEGRATION POINT: create the Supabase client here, e.g.
//   import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
//   export const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey);
import { isBackendConnected } from '../config.js';
export class NotConnectedError extends Error {
  constructor(op) { super(`Backend not connected: ${op}`); this.name = 'NotConnectedError'; }
}
export const supabase = null;
export function requireBackend(op) { if (!isBackendConnected() || !supabase) throw new NotConnectedError(op); }
