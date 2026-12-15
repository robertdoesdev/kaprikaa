import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { transact } from '../core/store.js';
import { assert, uid, nowIso, code, positiveInt, naira, plural } from '../core/util.js';
import { actor, findListing, assertCanInteract, notify } from './common.js';
import { remaining, isOpen } from './status.js';
import { record } from './wallet.js';
import { refreshAchievements } from './impact.js';

export function reserve(userId, listingId, quantity, payment) {
  if (REMOTE) return ops.reserve(listingId, quantity, payment);
  return transact((s) => {
    const listing = findListing(s, listingId, 'deal');
    assertCanInteract(s, userId, listing);
    assert(isOpen(s, listing), 'This deal can no longer be reserved.');
    const value = positiveInt(quantity, 'Quantity');
    assert(value <= remaining(s, listing), `Only ${remaining(s, listing)} left.`);
    const reservation = { id: uid('rs'), listingId, userId, quantity: value, unitPrice: listing.price, payment, status: 'reserved', ready: false, code: code(), createdAt: nowIso() };
    if (payment === 'kapbucks') record(s, userId, -(value * listing.price), 'redemption', `FreshFinds: ${listing.title}`, reservation.id);
    s.reservations.push(reservation);
    notify(s, listing.ownerId, `Your deal has been reserved: ${plural(value, 'pack')} of "${listing.title}".`, 'partner/reservations.html');
    notify(s, userId, `Reserved for ${naira(value * listing.price)}. Collection code ${reservation.code}.`, 'app/reservations.html');
    return reservation;
  });
}

function context(s, userId, id) {
  actor(s, userId);
  const reservation = s.reservations.find((r) => r.id === id);
  assert(reservation && reservation.status === 'reserved', 'This reservation cannot be updated.');
  const listing = findListing(s, reservation.listingId);
  assert([reservation.userId, listing.ownerId].includes(userId), 'This reservation is not yours.');
  return { reservation, listing };
}

export function markReady(userId, id) {
  if (REMOTE) return ops.markReady(id);
  return transact((s) => {
    const { reservation, listing } = context(s, userId, id);
    assert(listing.ownerId === userId, 'Only the seller can do this.');
    reservation.ready = true;
    notify(s, reservation.userId, `Your deal is ready for collection: ${listing.title}.`, 'app/reservations.html');
  });
}

export function confirmCollection(userId, id) {
  if (REMOTE) return ops.confirmCollection(id);
  return transact((s) => {
    const { reservation, listing } = context(s, userId, id);
    reservation.status = 'collected';
    reservation.completedAt = nowIso();
    const other = userId === reservation.userId ? listing.ownerId : reservation.userId;
    notify(s, other, `Your collection was confirmed: ${listing.title}.`, userId === listing.ownerId ? 'app/reservations.html' : 'partner/reservations.html');
    refreshAchievements(s, reservation.userId);
  });
}

export function cancelReservation(userId, id) {
  if (REMOTE) return ops.cancelReservation(id);
  return transact((s) => {
    const { reservation, listing } = context(s, userId, id);
    reservation.status = 'cancelled';
    if (reservation.payment === 'kapbucks') {
      record(s, reservation.userId, reservation.quantity * reservation.unitPrice, 'refund', `Refund: ${listing.title}`, reservation.id);
    }
    const other = userId === reservation.userId ? listing.ownerId : reservation.userId;
    notify(s, other, `A reservation for "${listing.title}" was cancelled.`, userId === listing.ownerId ? 'app/reservations.html' : 'partner/reservations.html');
  });
}
