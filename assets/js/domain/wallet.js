// Kap Bucks. The balance is always derived from the transaction history.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { transact } from '../core/store.js';
import { assert, uid, nowIso, naira, positiveInt, code } from '../core/util.js';
import { actor, notify } from './common.js';

export function balance(state, userId) {
  return state.transactions.filter((t) => t.userId === userId && t.status === 'posted').reduce((sum, t) => sum + t.amount, 0);
}

export function pendingCredits(state, userId) {
  return state.transactions.filter((t) => t.userId === userId && t.status === 'pending').reduce((sum, t) => sum + t.amount, 0);
}

export const history = (state, userId) =>
  state.transactions.filter((t) => t.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export function record(state, userId, amount, source, description, refId = '', status = 'posted') {
  assert(Number.isInteger(amount) && amount !== 0, 'Invalid transaction amount.');
  if (amount < 0) assert(balance(state, userId) + amount >= 0, 'Not enough Kap Bucks in your available balance.');
  const entry = { id: uid('t'), userId, amount, source, description, refId, status, createdAt: nowIso() };
  state.transactions.push(entry);
  return entry;
}

export function addFunds(userId, amount, methodLabel) {
  if (REMOTE) return ops.addFunds();
  return transact((s) => {
    actor(s, userId);
    const value = positiveInt(amount, 'Amount', 500000);
    assert(value >= 500, 'The smallest top up is ₦500.');
    const entry = record(s, userId, value, 'topup', `Added Kap Bucks by ${methodLabel}`);
    entry.simulated = true;
    notify(s, userId, `You received ${naira(value)} Kap Bucks.`, 'app/wallet.html');
    return entry;
  });
}

export function redeem(userId, partnerId, amount) {
  if (REMOTE) return ops.redeem(partnerId, amount);
  return transact((s) => {
    actor(s, userId);
    const partner = s.partners.find((p) => p.id === partnerId && p.status === 'verified');
    assert(partner, 'Choose a verified food partner.');
    const value = positiveInt(amount, 'Amount');
    const voucher = code();
    const entry = record(s, userId, -value, 'redemption', `Redeemed at ${partner.name} (code ${voucher})`, partner.id);
    entry.voucher = voucher;
    notify(s, userId, `Your ${naira(value)} food code for ${partner.name} is ${voucher}.`, 'app/wallet.html');
    notify(s, partner.ownerId, `A customer redeemed ${naira(value)} Kap Bucks. Code ${voucher}.`, 'partner/reservations.html');
    return entry;
  });
}

// An unused food code can be cancelled. The refund is its own history entry.
export function cancelRedemption(userId, transactionId) {
  if (REMOTE) return ops.cancelRedemption(transactionId);
  return transact((s) => {
    const entry = s.transactions.find((t) => t.id === transactionId && t.userId === userId && t.source === 'redemption');
    assert(entry, 'Redemption not found.');
    assert(!entry.cancelled, 'This redemption was already cancelled.');
    assert(!entry.used, 'The partner has already accepted this code.');
    entry.cancelled = true;
    record(s, userId, -entry.amount, 'refund', `Refund: ${entry.description}`, entry.id);
  });
}

// The partner accepts a code at the counter, after which it cannot be refunded.
export function acceptCode(ownerId, transactionId) {
  if (REMOTE) return ops.acceptCode(transactionId);
  return transact((s) => {
    const entry = s.transactions.find((t) => t.id === transactionId && t.source === 'redemption' && t.voucher);
    const partner = entry && s.partners.find((p) => p.id === entry.refId && p.ownerId === ownerId);
    assert(partner, 'Food code not found for your business.');
    assert(!entry.used && !entry.cancelled, 'This code is no longer valid.');
    entry.used = true;
    notify(s, entry.userId, `Your food code ${entry.voucher} was accepted at ${partner.name}.`, 'app/wallet.html');
  });
}
