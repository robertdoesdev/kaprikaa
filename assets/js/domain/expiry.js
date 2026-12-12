// Releases holds that have passed their deadline. Runs whenever data is loaded.
import { DAY, uid, nowIso } from '../core/util.js';

export function sweep(state) {
  const now = Date.now();
  for (const reservation of state.reservations) {
    if (reservation.status !== 'reserved') continue;
    const listing = state.listings.find((l) => l.id === reservation.listingId);
    if (!listing || new Date(listing.collectBy).getTime() > now) continue;
    reservation.status = 'expired';
    if (reservation.payment === 'kapbucks') {
      state.transactions.push({ id: uid('t'), userId: reservation.userId, amount: reservation.unitPrice * reservation.quantity, source: 'refund', description: `Refund for expired reservation: ${listing.title}`, refId: reservation.id, status: 'posted', createdAt: nowIso() });
    }
  }
  for (const proposal of state.proposals) {
    if (proposal.status === 'pending' && now - new Date(proposal.createdAt).getTime() > 14 * DAY) proposal.status = 'expired';
  }
}
