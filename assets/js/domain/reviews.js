// Reviews exist only for completed interactions, one per person per interaction.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { getState, transact } from '../core/store.js';
import { assert, uid, nowIso, positiveInt } from '../core/util.js';
import { actor, notify } from './common.js';
import { refreshAchievements } from './impact.js';

export function completedInteractions(state, userId) {
  const listing = (id) => state.listings.find((l) => l.id === id);
  const items = [];
  const add = (refId, item, buyerId, label, at) => {
    if (![buyerId, item.ownerId].includes(userId)) return;
    items.push({ refId, listingId: item.id, title: item.title, label, at, otherId: userId === buyerId ? item.ownerId : buyerId });
  };
  state.claims.filter((c) => c.status === 'collected').forEach((c) => add(c.id, listing(c.listingId), c.userId, 'FoodGive', c.completedAt));
  state.reservations.filter((r) => r.status === 'collected').forEach((r) => add(r.id, listing(r.listingId), r.userId, 'FreshFinds', r.completedAt));
  state.proposals.filter((p) => p.status === 'completed').forEach((p) => add(p.id, listing(p.listingId), p.fromId, 'FoodBarter', p.completedAt));
  state.mealClaims.filter((m) => m.status === 'redeemed').forEach((m) => add(m.id, listing(m.listingId), m.userId, 'MealOnMe', m.completedAt));
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

export function leaveReview(userId, refId, rating, text) {
  if (REMOTE) return ops.leaveReview(refId, rating, text);
  return transact((s) => {
    actor(s, userId);
    const interaction = completedInteractions(s, userId).find((i) => i.refId === refId);
    assert(interaction, 'You can only review completed interactions.');
    assert(!s.reviews.some((r) => r.refId === refId && r.byId === userId), 'You have already reviewed this.');
    const stars = positiveInt(rating, 'Rating', 5);
    s.reviews.push({ id: uid('rv'), byId: userId, aboutId: interaction.otherId, refId, rating: stars, text: String(text || '').trim().slice(0, 400), createdAt: nowIso() });
    notify(s, interaction.otherId, `You received a ${stars} star review.`, 'app/profile.html#reviews');
    refreshAchievements(s, userId);
  });
}

export function ratingFor(userId, state = getState()) {
  const list = state.reviews.filter((r) => r.aboutId === userId);
  return { count: list.length, average: list.length ? list.reduce((t, r) => t + r.rating, 0) / list.length : 0, list };
}
