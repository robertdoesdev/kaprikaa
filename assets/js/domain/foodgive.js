import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { transact } from '../core/store.js';
import { assert, uid, nowIso, code, positiveInt, plural } from '../core/util.js';
import { actor, findListing, assertCanInteract, notify } from './common.js';
import { remaining, isOpen } from './status.js';
import { refreshAchievements } from './impact.js';

export function claimFood(userId, listingId, quantity) {
  if (REMOTE) return ops.claimFood(listingId, quantity);
  return transact((s) => {
    const listing = findListing(s, listingId, 'give');
    assertCanInteract(s, userId, listing);
    assert(isOpen(s, listing), 'This food is no longer available.');
    const value = positiveInt(quantity, 'Quantity');
    assert(value <= remaining(s, listing), `Only ${remaining(s, listing)} left.`);
    assert(!s.claims.some((c) => c.listingId === listingId && c.userId === userId && c.status === 'claimed'), 'You already have a claim waiting for collection.');
    const claim = { id: uid('cl'), listingId, userId, quantity: value, status: 'claimed', code: code(), createdAt: nowIso() };
    s.claims.push(claim);
    notify(s, listing.ownerId, `${actor(s, userId).name} claimed ${plural(value, listing.unit)} of "${listing.title}".`, `listing.html?id=${listingId}`);
    notify(s, userId, `Claim confirmed. Your collection code is ${claim.code}.`, 'app/claims.html');
    return claim;
  });
}

export function confirmClaim(userId, claimId) {
  if (REMOTE) return ops.confirmClaim(claimId);
  return transact((s) => {
    const claim = s.claims.find((c) => c.id === claimId);
    assert(claim && claim.status === 'claimed', 'This claim cannot be updated.');
    const listing = findListing(s, claim.listingId);
    assert([claim.userId, listing.ownerId].includes(userId), 'You cannot confirm this collection.');
    claim.status = 'collected';
    claim.completedAt = nowIso();
    const other = userId === claim.userId ? listing.ownerId : claim.userId;
    notify(s, other, `Collection of "${listing.title}" was confirmed.`, 'app/claims.html');
    refreshAchievements(s, claim.userId, listing.ownerId);
  });
}

export function cancelClaim(userId, claimId) {
  if (REMOTE) return ops.cancelClaim(claimId);
  return transact((s) => {
    const claim = s.claims.find((c) => c.id === claimId && c.userId === userId);
    assert(claim && claim.status === 'claimed', 'This claim cannot be cancelled.');
    claim.status = 'cancelled';
    const listing = findListing(s, claim.listingId);
    notify(s, listing.ownerId, `A claim on "${listing.title}" was cancelled.`, `listing.html?id=${listing.id}`);
  });
}
