import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { transact } from '../core/store.js';
import { assert, uid, nowIso, required } from '../core/util.js';
import { actor, findListing, assertCanInteract, notify } from './common.js';
import { isOpen } from './status.js';
import { refreshAchievements } from './impact.js';

export function propose(userId, listingId, data) {
  if (REMOTE) return ops.propose(listingId, data);
  return transact((s) => {
    const listing = findListing(s, listingId, 'barter');
    assertCanInteract(s, userId, listing);
    assert(isOpen(s, listing), 'This offer is no longer open to proposals.');
    assert(!s.proposals.some((p) => p.listingId === listingId && p.fromId === userId && p.status === 'pending'), 'You already have a pending proposal here.');
    const message = String(data.message || '').trim().slice(0, 400);
    const proposal = {
      id: uid('pr'), listingId, fromId: userId, offer: required(data.offer, 'What you are offering', 200), quantity: required(data.quantity, 'Quantity', 60),
      status: 'pending', confirmed: [], messages: message ? [{ userId, text: message, createdAt: nowIso() }] : [], createdAt: nowIso()
    };
    s.proposals.push(proposal);
    notify(s, listing.ownerId, `You received a trade offer from ${actor(s, userId).name}.`, 'app/trades.html');
    return proposal;
  });
}

function context(s, userId, proposalId) {
  actor(s, userId);
  const proposal = s.proposals.find((p) => p.id === proposalId);
  assert(proposal, 'Proposal not found.');
  const listing = findListing(s, proposal.listingId);
  assert([proposal.fromId, listing.ownerId].includes(userId), 'This trade is not yours.');
  const other = userId === proposal.fromId ? listing.ownerId : proposal.fromId;
  return { proposal, listing, other };
}

export function respond(userId, proposalId, accept) {
  if (REMOTE) return ops.respond(proposalId, accept);
  return transact((s) => {
    const { proposal, listing } = context(s, userId, proposalId);
    assert(listing.ownerId === userId, 'Only the person who posted the offer can respond.');
    assert(proposal.status === 'pending', 'This proposal has already been answered.');
    proposal.status = accept ? 'accepted' : 'rejected';
    notify(s, proposal.fromId, `Your trade for "${listing.title}" was ${proposal.status}.`, 'app/trades.html');
    if (!accept) return;
    for (const rival of s.proposals.filter((p) => p.listingId === listing.id && p.status === 'pending')) {
      rival.status = 'rejected';
      notify(s, rival.fromId, `"${listing.title}" went to another proposal.`, 'app/trades.html');
    }
  });
}

export function cancelProposal(userId, proposalId) {
  if (REMOTE) return ops.cancelProposal(proposalId);
  return transact((s) => {
    const { proposal, listing, other } = context(s, userId, proposalId);
    assert(['pending', 'accepted'].includes(proposal.status), 'This trade can no longer be cancelled.');
    proposal.status = 'cancelled';
    notify(s, other, `The trade for "${listing.title}" was cancelled.`, 'app/trades.html');
  });
}

export function sendMessage(userId, proposalId, text) {
  if (REMOTE) return ops.sendMessage(proposalId, text);
  return transact((s) => {
    const { proposal, listing, other } = context(s, userId, proposalId);
    assert(['pending', 'accepted'].includes(proposal.status), 'This conversation is closed.');
    proposal.messages.push({ userId, text: required(text, 'Message', 400), createdAt: nowIso() });
    notify(s, other, `New message about "${listing.title}".`, 'app/trades.html');
  });
}

// A trade completes only when both sides confirm the exchange happened.
export function confirmExchange(userId, proposalId) {
  if (REMOTE) return ops.confirmExchange(proposalId);
  return transact((s) => {
    const { proposal, listing, other } = context(s, userId, proposalId);
    assert(proposal.status === 'accepted', 'Only accepted trades can be confirmed.');
    assert(!proposal.confirmed.includes(userId), 'You already confirmed this exchange.');
    proposal.confirmed.push(userId);
    if (proposal.confirmed.length === 2) {
      proposal.status = 'completed';
      proposal.completedAt = nowIso();
      notify(s, other, `Your trade for "${listing.title}" is complete.`, 'app/trades.html');
      refreshAchievements(s, proposal.fromId, listing.ownerId);
    } else {
      notify(s, other, `Please confirm your exchange for "${listing.title}".`, 'app/trades.html');
    }
  });
}
