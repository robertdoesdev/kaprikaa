// GiveAMeal contributions.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { transact } from '../core/store.js';
import { assert, uid, nowIso, naira, positiveInt } from '../core/util.js';
import { actor, findListing, assertCanInteract, notify } from './common.js';
import { raised, statusOf } from './status.js';
import { record } from './wallet.js';
import { releaseCredits } from './listings.js';
import { refreshAchievements } from './impact.js';

export function contribute(userId, listingId, { amount, method, message = '', anonymous = false }) {
  if (REMOTE) return ops.contribute(listingId, { amount, method, message, anonymous });
  return transact((s) => {
    const listing = findListing(s, listingId, 'request');
    assertCanInteract(s, userId, listing);
    assert(statusOf(s, listing) === 'Active', 'This request is not accepting contributions.');
    const value = positiveInt(amount, 'Amount', 500000);
    assert(value >= 500, 'The smallest contribution is ₦500.');
    const left = listing.target - raised(s, listingId);
    assert(value <= left, `This request only needs ${naira(left)} more.`);
    const entry = { id: uid('c'), listingId, userId, amount: value, method, message: String(message).trim().slice(0, 200), anonymous: Boolean(anonymous), status: 'completed', createdAt: nowIso() };
    if (method === 'kapbucks') record(s, userId, -value, 'contribution', `Supported "${listing.title}"`, entry.id);
    s.contributions.push(entry);
    record(s, listing.ownerId, value, 'contribution', `Support for "${listing.title}"`, entry.id, 'pending');
    const who = entry.anonymous ? 'Someone' : actor(s, userId).name;
    notify(s, listing.ownerId, `${who} supported your request with ${naira(value)}.`, `app/campaign.html?id=${listingId}`);
    if (raised(s, listingId) >= listing.target) {
      notify(s, listing.ownerId, `Your request "${listing.title}" has been funded.`, `app/campaign.html?id=${listingId}`);
      releaseCredits(s, listing);
    }
    refreshAchievements(s, userId);
    return entry;
  });
}
