// Supabase data access for signed-in members: PostgREST tables, secured RPC functions and Storage.
// Only the public (publishable) key is ever used here. Row Level Security and the database
// functions decide what each member may read or change.
import { SUPABASE_URL, SUPABASE_KEY, AUTH_MODE } from './config.js';
import { read, write, remove } from './storage.js';
import { supabase } from './supabase-auth.js';

export const REMOTE = AUTH_MODE === 'supabase';
const SESSION = 'kaprika:session';
let refreshing = null;

export function sessionToken() {
  return read(SESSION)?.access_token || '';
}

// Sends the member back to sign in with a clear reason when the session can no longer be recovered.
export function expireSession(message = 'Your session ended. Please sign in again.') {
  remove(SESSION);
  try { sessionStorage.setItem('kaprika:flash', message); } catch { /* ignore */ }
  if (document.body.dataset.protected !== 'true' && !window.__kaprikaProtected) return;
  const here = window.location.pathname.split('/').slice(document.body.dataset.root ? -2 : -1).join('/') + window.location.search;
  const root = document.body.dataset.root ? '../' : '';
  if (!/login\.html|signup\.html/.test(window.location.pathname)) window.location.replace(`${root}login.html?next=${encodeURIComponent(here)}&expired=1`);
}

async function freshToken() {
  const session = read(SESSION);
  if (!session?.access_token) return '';
  if (session.expiresAt - Date.now() > 30000) return session.access_token;
  refreshing ||= supabase.refresh(session.refresh_token).then((data) => {
    write(SESSION, { ...session, access_token: data.access_token, refresh_token: data.refresh_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 });
    return data.access_token;
  }).finally(() => { refreshing = null; });
  try { return await refreshing; } catch (error) {
    if (error.status) { expireSession(); throw new Error('Your session ended. Please sign in again.'); }
    throw error;
  }
}

const FRIENDLY = {
  '23505': 'That value is already taken.',
  '42501': 'You do not have permission to do that.',
  PGRST301: 'Your session ended. Please sign in again.'
};

async function send(url, { method = 'GET', body, headers = {}, auth = true, raw = false } = {}) {
  const token = auth ? await freshToken() : '';
  let response;
  try {
    response = await fetch(`${SUPABASE_URL}${url}`, {
      method, keepalive: method === 'PATCH', body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token || SUPABASE_KEY}`, ...(raw ? {} : { 'Content-Type': 'application/json' }), ...headers }
    });
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.');
  }
  if (response.status === 401 && token) { expireSession(); throw new Error('Your session ended. Please sign in again.'); }
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(FRIENDLY[data?.code] && !data?.message?.includes('Kaprika') && data?.code !== '23505' ? FRIENDLY[data.code] : (data?.message || 'The request could not be completed.'));
    error.code = data?.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

export const select = (table, query = '') => send(`/rest/v1/${table}?${query || 'select=*'}`);
export const rpc = (name, args = {}) => send(`/rest/v1/rpc/${name}`, { method: 'POST', body: args });
export const patch = (table, match, values) => send(`/rest/v1/${table}?${match}`, { method: 'PATCH', body: values, headers: { Prefer: 'return=minimal' } });
export const insert = (table, values) => send(`/rest/v1/${table}`, { method: 'POST', body: values, headers: { Prefer: 'return=minimal' } });
export const del = (table, match) => send(`/rest/v1/${table}?${match}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });

// Storage: the path always starts with the member's profile folder; policies enforce it again server side.
export async function upload(bucket, path, file) {
  await send(`/storage/v1/object/${bucket}/${path}`, { method: 'POST', body: file, raw: true, headers: { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' } });
  return path;
}
export const publicUrl = (bucket, path) => `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
export async function signedUrl(bucket, path, seconds = 300) {
  const data = await send(`/storage/v1/object/sign/${bucket}/${path}`, { method: 'POST', body: { expiresIn: seconds } });
  return `${SUPABASE_URL}/storage/v1${data.signedURL}`;
}
