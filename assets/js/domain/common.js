import { assert, uid, nowIso } from '../core/util.js';

export function findUser(state, id) {
  return state.users.find((u) => u.id === id);
}

export function actor(state, userId) {
  const user = findUser(state, userId);
  assert(user, 'Please sign in to continue.');
  assert(!user.suspended, 'This account is suspended. Contact support for help.');
  return user;
}

export function findListing(state, id, type) {
  const listing = state.listings.find((l) => l.id === id && (!type || l.type === type));
  assert(listing, 'This listing is no longer available.');
  return listing;
}

export function blockedBetween(state, a, b) {
  return Boolean(findUser(state, a)?.blocked.includes(b) || findUser(state, b)?.blocked.includes(a));
}

export function assertCanInteract(state, userId, listing) {
  actor(state, userId);
  assert(!listing.hidden, 'This listing has been removed by a moderator.');
  assert(!listing.held, 'This listing is paused for review.');
  assert(!listing.closed, 'This listing is closed.');
  assert(listing.ownerId !== userId, 'This is your own listing.');
  assert(!blockedBetween(state, userId, listing.ownerId), 'You cannot interact with this member.');
}

export function notify(state, userId, text, link) {
  if (!findUser(state, userId)) return;
  state.notifications.unshift({ id: uid('n'), userId, text, link, read: false, createdAt: nowIso() });
}
