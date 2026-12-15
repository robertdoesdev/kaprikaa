// Profiles, settings, notifications and invitations.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { getState, transact } from '../core/store.js';
import { assert, uid, nowIso, required } from '../core/util.js';
import { actor, findUser, notify } from './common.js';

export const getUser = (id) => findUser(getState(), id);

// Balances, verification and roles are deliberately not editable here.
export function updateProfile(userId, data) {
  if (REMOTE) return ops.updateProfile(data);
  return transact((s) => {
    const user = actor(s, userId);
    const username = required(data.username, 'Username', 24).toLowerCase();
    assert(/^[a-z0-9_]{3,24}$/.test(username), 'Usernames use 3 to 24 letters, numbers or underscores.');
    assert(!s.users.some((u) => u.id !== userId && u.username === username), 'That username is taken.');
    user.name = required(data.name, 'Full name', 80);
    user.username = username;
    user.location = required(data.location, 'Location', 80);
    user.bio = String(data.bio || '').trim().slice(0, 240);
    if (data.photo !== undefined) user.photo = data.photo;
  });
}

export function updateContact(userId, phone) {
  if (REMOTE) return ops.updateContact(phone);
  return transact((s) => {
    const user = actor(s, userId);
    const value = String(phone || '').trim().slice(0, 20);
    if (value !== user.phone) user.verification.phone = 'none';
    user.phone = value;
  });
}

export function updatePrefs(userId, prefs) {
  if (REMOTE) return ops.updatePrefs(prefs);
  return transact((s) => { Object.assign(actor(s, userId).prefs, prefs); });
}

export function finishOnboarding(userId, { location, interests }) {
  if (REMOTE) return ops.finishOnboarding({ location, interests });
  return transact((s) => {
    const user = actor(s, userId);
    user.location = required(location, 'Location', 80);
    user.prefs.defaultLocation = user.location;
    user.interests = interests;
    user.onboarded = true;
  });
}

const groups = [
  ['claims', /claimed|reserved|collection|deal|meal/i],
  ['contributions', /support|contribut|Kap Bucks|funded/i],
  ['trades', /trade|exchange/i]
];

export function notificationsFor(userId) {
  const state = getState();
  const prefs = findUser(state, userId)?.prefs || {};
  return state.notifications
    .filter((n) => n.userId === userId && !groups.some(([key, pattern]) => prefs[key] === false && pattern.test(n.text)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const unreadCount = (userId) => notificationsFor(userId).filter((n) => !n.read).length;

export function markRead(userId, id) {
  if (REMOTE) return ops.markRead(id);
  transact((s) => s.notifications.filter((n) => n.userId === userId && (!id || n.id === id)).forEach((n) => { n.read = true; }));
}

export function sendInvite(userId, email) {
  if (REMOTE) return ops.sendInvite(email);
  return transact((s) => {
    actor(s, userId);
    const value = required(email, 'Email', 120).toLowerCase();
    assert(/^\S+@\S+\.\S+$/.test(value), 'Enter a valid email address.');
    assert(!s.referrals.some((r) => r.referrerId === userId && r.email === value), 'You already recorded an invite for this address.');
    s.referrals.push({ id: uid('rf'), referrerId: userId, email: value, userId: '', createdAt: nowIso() });
  });
}

export function ensureProfile(account, referralCode = '') {
  return transact((s) => {
    const email = account.email.toLowerCase();
    let user = s.users.find((u) => (account.id && u.authId === account.id) || u.email === email);
    if (user) {
      if (account.remote && !user.authId) {
        assert(!user.seeded, 'This email belongs to a sample account.');
        user.authId = account.id;
      }
      return user;
    }
    const base = (account.username || email.split('@')[0]).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'member';
    let username = base.padEnd(3, '1');
    for (let i = 2; s.users.some((u) => u.username === username); i += 1) username = `${base}${i}`;
    const referrer = s.users.find((u) => u.referralCode === referralCode);
    user = {
      id: uid('u'), authId: account.remote ? account.id : '', email, name: account.name || username, username, location: 'Yaba, Lagos', bio: '', phone: '', photo: '',
      joinedAt: nowIso(), passwordHash: account.passwordHash || '', salt: account.salt || '', isAdmin: false, onboarded: false,
      verification: { identity: 'none', phone: 'none' }, interests: [], blocked: [], referralCode: `${username.toUpperCase()}-KP`, referredBy: referrer?.id || '', unlocked: [],
      prefs: { emailUpdates: true, claims: true, contributions: true, trades: true, showLocation: true, showActivity: true, defaultLocation: 'Yaba, Lagos' }
    };
    s.users.push(user);
    notify(s, user.id, 'Welcome to KAPRIKA. Complete your profile to get started.', 'app/profile.html');
    if (referrer) {
      s.referrals.push({ id: uid('rf'), referrerId: referrer.id, userId: user.id, createdAt: nowIso() });
      notify(s, referrer.id, `${user.name} joined with your invitation.`, 'app/invite.html');
    }
    return user;
  });
}
