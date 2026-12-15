// Creating, editing, closing and searching every listing type.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { getState, transact } from '../core/store.js';
import { assert, uid, nowIso, naira, positiveInt, required, DAY, plural } from '../core/util.js';
import { actor, findListing, notify, findUser, blockedBetween } from './common.js';
import { statusOf, isOpen, raised, remaining } from './status.js';
import { record } from './wallet.js';
import { refreshAchievements } from './impact.js';

export const TYPES = {
  request: { name: 'GiveAMeal', singular: 'food support request', action: 'Support this request' },
  give: { name: 'FoodGive', singular: 'free food listing', action: 'Claim food' },
  barter: { name: 'FoodBarter', singular: 'trade offer', action: 'Offer a Trade' },
  deal: { name: 'FreshFinds', singular: 'surplus deal', action: 'Reserve Deal' },
  meal: { name: 'MealOnMe', singular: 'sponsored meal', action: 'Claim this meal' }
};

function futureDate(value, label) {
  const date = new Date(value);
  assert(value && !Number.isNaN(date.getTime()), `${label} is required.`);
  assert(date.getTime() > Date.now(), `${label} must be in the future.`);
  return date.toISOString();
}

function shared(data) {
  return {
    title: required(data.title, 'Title', 90),
    description: required(data.description, 'Description', 1500),
    category: required(data.category, 'Category', 40),
    location: required(data.location, 'Location', 80),
    images: (data.images || []).filter(Boolean).slice(0, 3),
    allergens: String(data.allergens || '').trim().slice(0, 200),
    storage: String(data.storage || '').trim().slice(0, 200),
    condition: String(data.condition || '').trim().slice(0, 200),
    preparedAt: data.preparedAt || '',
    useBy: data.useBy || ''
  };
}

const builders = {
  request: (data) => ({ target: positiveInt(data.target, 'Funding target', 5000000), details: String(data.details || '').trim() }),
  give: (data) => ({ quantity: positiveInt(data.quantity, 'Quantity', 500), unit: data.unit || 'portion', deadline: futureDate(data.deadline, 'Collection deadline'), pickup: required(data.pickup, 'Pickup instructions', 300) }),
  barter: (data) => ({ quantity: required(data.quantity, 'Quantity', 60), wants: required(data.wants, 'What you want in exchange', 200), details: String(data.details || '').trim(), deadline: new Date(Date.now() + 30 * DAY).toISOString() }),
  deal: (data) => {
    const originalPrice = positiveInt(data.originalPrice, 'Original price');
    const price = positiveInt(data.price, 'Discounted price');
    assert(price < originalPrice, 'The discounted price must be lower than the original price.');
    const reserveBy = futureDate(data.reserveBy, 'Reservation deadline');
    const collectBy = futureDate(data.collectBy, 'Collection deadline');
    assert(collectBy >= reserveBy, 'The collection deadline cannot be earlier than the reservation deadline.');
    return { originalPrice, price, reserveBy, collectBy, quantity: positiveInt(data.quantity, 'Quantity', 500), unit: 'pack', pickup: required(data.pickup, 'Collection address', 300) };
  }
};

export function createListing(userId, type, data, asDraft = false) {
  if (REMOTE) return ops.createListing(type, data, asDraft);
  return transact((s) => {
    const user = actor(s, userId);
    assert(builders[type], 'Unknown listing type.');
    const listing = {
      id: uid('l'), type, ownerId: userId, createdAt: nowIso(), hidden: false, held: asDraft, closed: false, sample: false,
      ...shared(data), ...builders[type](data)
    };
    if (type === 'deal') listing.partnerId = s.partners.find((p) => p.ownerId === userId)?.id || '';
    s.listings.unshift(listing);
    notify(s, userId, asDraft ? `"${listing.title}" is saved and pending.` : `Your ${TYPES[type].singular} "${listing.title}" is published.`, `listing.html?id=${listing.id}`);
    refreshAchievements(s, user.id);
    return listing;
  });
}

const owned = (s, userId, id) => {
  const listing = findListing(s, id);
  assert(listing.ownerId === userId, 'Only the owner can change this listing.');
  return listing;
};

export function updateListing(userId, id, data) {
  if (REMOTE) return ops.updateListing(id, data);
  return transact((s) => {
    const listing = owned(s, userId, id);
    assert(!['Fulfilled', 'Closed', 'Removed'].includes(statusOf(s, listing)), 'This listing can no longer be edited.');
    listing.title = required(data.title, 'Title', 90);
    listing.description = required(data.description, 'Description', 1500);
    if (listing.type === 'request') {
      const target = positiveInt(data.target, 'Funding target', 5000000);
      assert(target >= raised(s, id), 'The target cannot be lower than the amount already raised.');
      listing.target = target;
    }
  });
}

export function publishDraft(userId, id) {
  if (REMOTE) return ops.publishDraft(id);
  return transact((s) => {
    const listing = owned(s, userId, id);
    assert(!listing.moderated, 'A moderator paused this listing. Contact support.');
    listing.held = false;
    notify(s, userId, `"${listing.title}" is now live.`, `listing.html?id=${id}`);
  });
}

export function releaseCredits(s, listing) {
  const ids = new Set(s.contributions.filter((c) => c.listingId === listing.id).map((c) => c.id));
  let released = 0;
  for (const entry of s.transactions) {
    if (entry.status === 'pending' && ids.has(entry.refId)) { entry.status = 'posted'; released += entry.amount; }
  }
  if (released) notify(s, listing.ownerId, `You received ${naira(released)} Kap Bucks.`, 'app/wallet.html');
}

export function closeListing(userId, id) {
  if (REMOTE) return ops.closeListing(id);
  return transact((s) => {
    const listing = owned(s, userId, id);
    assert(!listing.closed, 'This listing is already closed.');
    if (listing.type === 'request') releaseCredits(s, listing);
    if (listing.type === 'meal') {
      const unclaimed = remaining(s, listing);
      assert(unclaimed > 0, 'Every meal has been claimed, so this cannot be cancelled.');
      record(s, userId, unclaimed * listing.price, 'refund', `Refund for ${plural(unclaimed, 'unclaimed meal')}: ${listing.title}`, listing.id);
      notify(s, userId, `Unclaimed meals were refunded as ${naira(unclaimed * listing.price)} Kap Bucks.`, 'app/wallet.html');
    }
    if (listing.type === 'barter') {
      for (const p of s.proposals.filter((x) => x.listingId === id && x.status === 'pending')) {
        p.status = 'cancelled';
        notify(s, p.fromId, `The offer "${listing.title}" was closed.`, 'app/trades.html');
      }
    }
    listing.closed = true;
  });
}

export function markFulfilled(userId, id) {
  if (REMOTE) return ops.markFulfilled(id);
  return transact((s) => {
    const listing = owned(s, userId, id);
    assert(listing.type === 'request' && raised(s, id) > 0, 'A request needs support before it can be fulfilled.');
    releaseCredits(s, listing);
    listing.fulfilled = true;
    listing.closed = true;
  });
}

export function getListing(id) {
  return getState().listings.find((l) => l.id === id);
}

export function search(filters = {}) {
  const s = getState();
  const { type, q = '', category = '', location = '', sort = 'recent', availability = 'open', viewerId = '' } = filters;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const price = (l) => (l.type === 'request' ? l.target : l.price ?? 0);
  const results = s.listings.filter((l) => {
    if (l.hidden || l.held) return false;
    if (type && l.type !== type) return false;
    if (category && l.category !== category) return false;
    if (location && l.location !== location) return false;
    if (availability === 'open' && !isOpen(s, l)) return false;
    if (viewerId && blockedBetween(s, viewerId, l.ownerId)) return false;
    if (findUser(s, l.ownerId)?.suspended) return false;
    const haystack = `${l.title} ${l.description} ${l.category} ${l.location} ${l.wants || ''} ${TYPES[l.type].name}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
  // Relevance rewards title matches first, then how close a listing is to needing action.
  const score = (l) => words.filter((w) => l.title.toLowerCase().includes(w)).length * 10
    + (l.type === 'request' ? Math.min(1, raised(s, l.id) / l.target) : l.quantity && typeof l.quantity === 'number' ? Math.min(1, remaining(s, l) / l.quantity) : 0.5);
  const orders = {
    recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
    relevant: (a, b) => score(b) - score(a) || b.createdAt.localeCompare(a.createdAt),
    'price-low': (a, b) => price(a) - price(b),
    'price-high': (a, b) => price(b) - price(a),
    available: (a, b) => (typeof b.quantity === 'number' ? remaining(s, b) : 0) - (typeof a.quantity === 'number' ? remaining(s, a) : 0),
    ending: (a, b) => String(a.reserveBy || a.deadline || '9').localeCompare(String(b.reserveBy || b.deadline || '9'))
  };
  return results.sort(orders[sort] || orders.recent);
}
