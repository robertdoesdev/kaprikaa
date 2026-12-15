// Minimal client for the Supabase Auth REST API. No SDK and no CDN needed.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

async function call(path, { method = 'POST', body, token } = {}) {
  let response;
  try {
    response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method,
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Authorization: `Bearer ${token || SUPABASE_KEY}` },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error('We could not reach the sign in service. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.msg || data.error_description || data.message || 'Sign in request failed.');
    error.status = response.status;
    throw error;
  }
  return data;
}

const redirect = (url) => `?redirect_to=${encodeURIComponent(url)}`;

export const supabase = {
  signUp: (email, password, name, returnTo, referral = '') => call(`signup${redirect(returnTo)}`, { body: { email, password, data: { full_name: name, referral } } }),
  signIn: (email, password) => call('token?grant_type=password', { body: { email, password } }),
  refresh: (refreshToken) => call('token?grant_type=refresh_token', { body: { refresh_token: refreshToken } }),
  signOut: (token) => call('logout', { token }),
  recover: (email, returnTo) => call(`recover${redirect(returnTo)}`, { body: { email } }),
  getUser: (token) => call('user', { method: 'GET', token }),
  updatePassword: (token, password) => call('user', { method: 'PUT', token, body: { password } })
};
