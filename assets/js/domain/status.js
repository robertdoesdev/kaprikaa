// Listing status is calculated from records, so it cannot drift out of step.
const past = (iso) => Boolean(iso) && new Date(iso).getTime() < Date.now();
const sum = (items) => items.reduce((total, item) => total + item.quantity, 0);

export function raised(state, listingId) {
  return state.contributions.filter((c) => c.listingId === listingId && c.status === 'completed').reduce((t, c) => t + c.amount, 0);
}

export function holds(state, listing) {
  if (listing.type === 'give') return state.claims.filter((c) => c.listingId === listing.id && c.status !== 'cancelled');
  if (listing.type === 'deal') return state.reservations.filter((r) => r.listingId === listing.id && ['reserved', 'collected'].includes(r.status));
  if (listing.type === 'meal') return state.mealClaims.filter((m) => m.listingId === listing.id && m.status !== 'cancelled').map((m) => ({ ...m, quantity: 1 }));
  return [];
}

export function remaining(state, listing) {
  return Math.max(0, listing.quantity - sum(holds(state, listing)));
}

export function statusOf(state, listing) {
  if (listing.hidden) return 'Removed';
  switch (listing.type) {
    case 'request': {
      if (listing.held) return 'Pending';
      if (listing.fulfilled) return 'Fulfilled';
      if (listing.closed) return 'Closed';
      return raised(state, listing.id) >= listing.target ? 'Funded' : 'Active';
    }
    case 'give': {
      if (listing.closed) return 'Closed';
      const taken = holds(state, listing);
      const left = remaining(state, listing);
      if (left === 0) return taken.every((c) => c.status === 'collected') ? 'Collected' : 'Claimed';
      if (past(listing.deadline)) return 'Expired';
      return left < listing.quantity ? 'Limited Quantity' : 'Available';
    }
    case 'barter': {
      const done = state.proposals.find((p) => p.listingId === listing.id && ['accepted', 'completed'].includes(p.status));
      if (done) return done.status === 'completed' ? 'Completed' : 'Accepted';
      if (listing.closed) return 'Cancelled';
      return past(listing.deadline) ? 'Expired' : 'Pending';
    }
    case 'deal': {
      const taken = holds(state, listing);
      const left = remaining(state, listing);
      if (left === 0) {
        if (taken.every((r) => r.status === 'collected')) return 'Collected';
        return listing.closed ? 'Sold Out' : 'Fully Claimed';
      }
      if (listing.closed) return 'Sold Out';
      if (past(listing.reserveBy)) return 'Expired';
      return left <= Math.ceil(listing.quantity / 3) ? 'Limited Quantity' : 'Available';
    }
    case 'meal': {
      if (listing.closed) return 'Cancelled';
      const taken = holds(state, listing);
      if (remaining(state, listing) === 0) return taken.every((m) => m.status === 'redeemed') ? 'Redeemed' : 'Claimed';
      return past(listing.deadline) ? 'Expired' : 'Available';
    }
    default: return 'Closed';
  }
}

export function isOpen(state, listing) {
  if (listing.hidden || listing.held || listing.closed) return false;
  const status = statusOf(state, listing);
  if (listing.type === 'request') return status === 'Active';
  if (listing.type === 'barter') return status === 'Pending';
  return status === 'Available' || status === 'Limited Quantity';
}
