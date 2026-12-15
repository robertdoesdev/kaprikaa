// Saved payment methods. Only a token and a card summary are kept, never the card number or CVV.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { getState, transact } from '../core/store.js';
import { PAYMENTS } from '../core/payments-config.js';
import { assert, uid, nowIso } from '../core/util.js';
import { actor } from './common.js';

export const listMethods = (state, userId) => (state.paymentMethods || []).filter((m) => m.userId === userId);
export const getMethods = (userId) => listMethods(getState(), userId);

export function saveMethod(userId, meta) {
  if (REMOTE) return ops.saveMethod();
  return transact((s) => {
    actor(s, userId);
    s.paymentMethods ||= [];
    // Copy only the fields we allow, so nothing sensitive can slip in.
    const clean = {
      token: String(meta.token || ''), brand: String(meta.brand || 'Card'), last4: String(meta.last4 || ''),
      expMonth: Number(meta.expMonth), expYear: Number(meta.expYear), holder: String(meta.holder || '').slice(0, 60), gateway: String(meta.gateway || '')
    };
    assert(clean.token && /^\d{4}$/.test(clean.last4) && clean.expMonth >= 1 && clean.expMonth <= 12, 'This card could not be saved.');
    const mine = listMethods(s, userId);
    const same = mine.find((m) => m.last4 === clean.last4 && m.brand === clean.brand && m.expMonth === clean.expMonth && m.expYear === clean.expYear);
    if (same) return same;
    assert(mine.length < PAYMENTS.maxSavedCards, `You can save up to ${PAYMENTS.maxSavedCards} cards. Remove one first.`);
    const record = { id: uid('pm'), userId, ...clean, createdAt: nowIso() };
    s.paymentMethods.push(record);
    return record;
  });
}

export function removeMethod(userId, id) {
  if (REMOTE) return ops.removeMethod(id);
  return transact((s) => {
    actor(s, userId);
    const before = (s.paymentMethods || []).length;
    s.paymentMethods = (s.paymentMethods || []).filter((m) => !(m.id === id && m.userId === userId));
    assert(s.paymentMethods.length < before, 'Card not found.');
  });
}
