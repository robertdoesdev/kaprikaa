// One interface for both account layers: Supabase Auth, or local accounts for development.
import { AUTH_MODE } from './config.js';
import { supabase } from './supabase-auth.js';
import { read, write, remove } from './storage.js';
import { getState, transact, hydrate } from './store.js';
import { expireSession } from './remote.js';
import { SAMPLE_PASSWORD } from './seed.js';
import { assert, uid } from './util.js';
import { ensureProfile } from '../domain/users.js';

const SESSION = 'kaprika:session';
export const mode = AUTH_MODE;

const normal = (email) => String(email || '').trim().toLowerCase();

function checkPassword(password) {
  assert(password && password.length >= 8, 'Use at least 8 characters.');
  assert(/[a-z]/i.test(password) && /\d/.test(password), 'Include at least one letter and one number.');
}

async function hash(password, salt) {
  assert(window.crypto?.subtle, 'Open the site on http://localhost or https so passwords can be protected.');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: encoder.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function matches(user, password) {
  if (user.seeded && !user.passwordHash) return password === SAMPLE_PASSWORD;
  return Boolean(user.passwordHash) && user.passwordHash === await hash(password, user.salt);
}

export function currentUser() {
  const session = read(SESSION);
  if (!session || session.mode !== mode) return null;
  // Remote identity comes from the database profile linked to the verified Supabase session.
  const id = mode === 'supabase' ? getState().me : session.userId;
  return getState().users.find((u) => u.id === id && !u.suspended) || null;
}

// The profile row is created by a database trigger when the Supabase account is created.
async function startRemote(data) {
  write(SESSION, { mode, authId: data.user.id, access_token: data.access_token, refresh_token: data.refresh_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 });
  await hydrate();
}

// Runs before any protected page renders.
export async function restoreSession() {
  const session = read(SESSION);
  if (mode === 'supabase' && (!session || session.mode !== mode)) { await hydrate().catch(() => {}); return null; }
  if (!session || session.mode !== mode) return null;
  if (mode === 'supabase') {
    if (session.expiresAt - Date.now() < 60000) {
      try {
        const data = await supabase.refresh(session.refresh_token);
        write(SESSION, { ...session, access_token: data.access_token, refresh_token: data.refresh_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 });
      } catch (error) {
        if (error.status) { expireSession(); await hydrate().catch(() => {}); return null; }
      }
    }
    try { await hydrate(); } catch (error) { if (error.status === 401) return null; throw error; }
  }
  return currentUser();
}

export async function signUp({ name, email, password }, referral, verifyUrl) {
  const address = normal(email);
  checkPassword(password);
  if (mode === 'supabase') {
    const data = await supabase.signUp(address, password, name, verifyUrl, referral);
    if (data.access_token) { await startRemote(data); return { needsVerification: false }; }
    return { needsVerification: true };
  }
  assert(!getState().users.some((u) => u.email === address), 'An account with this email already exists. Sign in instead.');
  const salt = uid('salt');
  const user = ensureProfile({ email: address, name: name.trim(), salt, passwordHash: await hash(password, salt) }, referral);
  write(SESSION, { mode, userId: user.id });
  return { needsVerification: false };
}

export async function signIn(email, password) {
  const address = normal(email);
  if (mode === 'supabase') {
    await startRemote(await supabase.signIn(address, password));
    assert(currentUser(), 'This account is suspended. Contact support for help.');
    return currentUser();
  }
  const user = getState().users.find((u) => u.email === address);
  assert(user && await matches(user, password), 'That email and password do not match.');
  assert(!user.suspended, 'This account is suspended. Contact support for help.');
  write(SESSION, { mode, userId: user.id });
  return user;
}

export async function signOut() {
  const session = read(SESSION);
  remove(SESSION);
  if (mode === 'supabase' && session?.access_token) await supabase.signOut(session.access_token).catch(() => {});
}

// Local mode has no email, so the reset code is handed back to show on screen.
export async function requestReset(email, resetUrl) {
  const address = normal(email);
  if (mode === 'supabase') { await supabase.recover(address, resetUrl); return {}; }
  const resetCode = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
  const found = transact((s) => {
    const user = s.users.find((u) => u.email === address);
    if (user) user.reset = { code: resetCode, expiresAt: Date.now() + 900000 };
    return Boolean(user);
  });
  assert(found, 'No local account uses that email.');
  return { code: resetCode };
}

export async function resetPassword({ email, code, password, token }) {
  checkPassword(password);
  if (mode === 'supabase') {
    assert(token, 'Open this page from the link in your reset email.');
    await supabase.updatePassword(token, password);
    return;
  }
  const address = normal(email);
  const salt = uid('salt');
  const passwordHash = await hash(password, salt);
  transact((s) => {
    const user = s.users.find((u) => u.email === address);
    assert(user?.reset && user.reset.code === String(code).trim() && user.reset.expiresAt > Date.now(), 'That reset code is wrong or has expired.');
    Object.assign(user, { salt, passwordHash, reset: null });
  });
}

export async function changePassword(current, next) {
  const user = currentUser();
  assert(user, 'Please sign in to continue.');
  checkPassword(next);
  if (mode === 'supabase') {
    await supabase.signIn(user.email, current).catch(() => { throw new Error('Your current password is not correct.'); });
    await restoreSession();
    await supabase.updatePassword(read(SESSION).access_token, next);
    return;
  }
  assert(await matches(user, current), 'Your current password is not correct.');
  const salt = uid('salt');
  const passwordHash = await hash(next, salt);
  transact((s) => Object.assign(s.users.find((u) => u.id === user.id), { salt, passwordHash }));
}

// Handles the #access_token fragment Supabase adds to verification and recovery links.
export async function readAuthRedirect() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('access_token');
  const failure = params.get('error_description');
  if (failure) return { error: failure };
  if (!token || mode !== 'supabase') return {};
  window.history.replaceState(null, '', window.location.pathname);
  if (params.get('type') === 'recovery') return { recoveryToken: token };
  const user = await supabase.getUser(token);
  await startRemote({ user, access_token: token, refresh_token: params.get('refresh_token'), expires_in: Number(params.get('expires_in')) });
  return { verified: true };
}
