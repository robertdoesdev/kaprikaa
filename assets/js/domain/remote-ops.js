// Supabase implementations of every state change. Each one calls a SECURITY DEFINER database
// function (or, for plainly owned rows, a table that Row Level Security protects). The browser never
// computes balances, quantities or permissions: it only asks, and the database decides.
import { rpc, patch, insert, del } from '../core/remote.js';
import { getState } from '../core/store.js';
import { assert } from '../core/util.js';

const me = () => getState().me;
const iso = (value) => {
  if (!value) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
};
export const PENDING = 'Card, transfer, USSD and crypto payments are pending: no payment provider is connected yet. Kap Bucks and pay at pickup work today.';

const taken = (error) => { throw error.code === '23505' ? new Error('That username is taken.') : error; };

export const ops = {
  createListing: (type, data, draft) => rpc('create_listing', {
    p_type: type, p_draft: Boolean(draft),
    p_data: { ...data, deadline: iso(data.deadline), reserveBy: iso(data.reserveBy), collectBy: iso(data.collectBy), useBy: data.useBy }
  }),
  updateListing: (id, data) => rpc('update_listing', { p_id: id, p_title: data.title, p_description: data.description, p_target: data.target ? Number(data.target) : null }),
  publishDraft: (id) => rpc('publish_draft', { p_id: id }),
  closeListing: (id) => rpc('close_listing', { p_id: id }),
  markFulfilled: (id) => rpc('mark_fulfilled', { p_id: id }),
  contribute: (listing, { amount, method, message = '', anonymous = false }) => {
    assert(method === 'kapbucks' || method === 'wallet' || !method, PENDING);
    return rpc('contribute', { p_listing: listing, p_amount: Number(amount), p_method: 'kapbucks', p_message: message, p_anonymous: Boolean(anonymous) });
  },
  claimFood: (listing, quantity) => rpc('claim_food', { p_listing: listing, p_quantity: Number(quantity) }),
  confirmClaim: (id) => rpc('confirm_claim', { p_claim: id }),
  cancelClaim: (id) => rpc('cancel_claim', { p_claim: id }),
  reserve: (listing, quantity, payment) => rpc('reserve_deal', { p_listing: listing, p_quantity: Number(quantity), p_payment: payment }),
  markReady: (id) => rpc('mark_ready', { p_id: id }),
  confirmCollection: (id) => rpc('confirm_collection', { p_id: id }),
  cancelReservation: (id) => rpc('cancel_reservation', { p_id: id }),
  sponsor: ({ optionId, quantity, method, message = '' }) => {
    assert(method === 'kapbucks' || method === 'wallet' || !method, PENDING);
    return rpc('sponsor_meal', { p_option: optionId, p_quantity: Number(quantity), p_method: 'kapbucks', p_message: message });
  },
  claimMeal: (listing) => rpc('claim_meal', { p_listing: listing }),
  updateMealClaim: (id, status) => rpc('update_meal_claim', { p_claim: id, p_status: status }),
  propose: (listing, data) => rpc('propose_trade', { p_listing: listing, p_offer: data.offer, p_quantity: data.quantity, p_message: data.message || '' }),
  respond: (id, accept) => rpc('respond_trade', { p_proposal: id, p_accept: Boolean(accept) }),
  cancelProposal: (id) => rpc('cancel_trade', { p_proposal: id }),
  sendMessage: (id, text) => rpc('send_trade_message', { p_proposal: id, p_text: text }),
  confirmExchange: (id) => rpc('confirm_exchange', { p_proposal: id }),
  leaveReview: (ref, rating, text) => rpc('leave_review', { p_ref: ref, p_rating: Number(rating), p_text: String(text || '') }),
  redeem: (partner, amount) => rpc('redeem_kap', { p_partner: partner, p_amount: Number(amount) }),
  cancelRedemption: (id) => rpc('cancel_redemption', { p_tx: id }),
  acceptCode: (id) => rpc('accept_code', { p_tx: id }),
  addFunds: () => { throw new Error(PENDING); },
  fileReport: (_, r) => rpc('file_report', { p_kind: r.kind, p_target_id: r.targetId || '', p_reason: r.reason, p_details: r.details, p_contact: r.contact || '' }),
  setBlocked: (target, blocked) => (blocked ? insert('blocks', { blocker_id: me(), blocked_id: target }) : del('blocks', `blocker_id=eq.${me()}&blocked_id=eq.${target}`)),
  requestVerification: (kind, info) => rpc('request_verification', { p_kind: kind, p_phone: info.phone || '', p_document_path: info.documentPath || '' }),
  savePartner: async (data) => {
    const fields = { name: data.name, kind: data.kind, address: data.address, location: data.location, phone: data.phone, email: data.email, about: data.about };
    if (data.image) fields.image = data.image;
    if (data.documents?.length) fields.documents = data.documents;
    const existing = getState().partners.find((p) => p.ownerId === me());
    if (existing) await patch('partners', `id=eq.${existing.id}`, fields);
    else await insert('partners', { owner_id: me(), ...fields });
  },
  submitBusiness: () => rpc('submit_business'),
  decideVerification: (subject, id, approve) => rpc('decide_verification', { p_subject: subject, p_id: id, p_approve: Boolean(approve) }),
  moderateListing: (id, action) => rpc('moderate_listing', { p_id: id, p_action: action }),
  reverseContribution: (id) => rpc('reverse_contribution', { p_id: id }),
  updateReport: (id, status, note) => rpc('update_report', { p_id: id, p_status: status, p_note: note || '' }),
  setSuspended: (user, suspended) => rpc('set_suspended', { p_user: user, p_suspended: Boolean(suspended) }),
  updateProfile: (data) => patch('profiles', `id=eq.${me()}`, {
    name: data.name, username: String(data.username || '').toLowerCase(), location: data.location, bio: String(data.bio || '').slice(0, 240),
    ...(data.photo !== undefined ? { photo_url: data.photo } : {})
  }).catch(taken),
  updateContact: (phone) => patch('profile_private', `profile_id=eq.${me()}`, { phone: String(phone || '').trim().slice(0, 20) }),
  updatePrefs: (prefs) => {
    const current = getState().users.find((u) => u.id === me())?.prefs || {};
    return patch('profile_private', `profile_id=eq.${me()}`, { prefs: { ...current, ...prefs } });
  },
  finishOnboarding: async ({ location, interests }) => {
    await patch('profiles', `id=eq.${me()}`, { location });
    const current = getState().users.find((u) => u.id === me())?.prefs || {};
    await patch('profile_private', `profile_id=eq.${me()}`, { interests, onboarded: true, prefs: { ...current, defaultLocation: location } });
  },
  markRead: (id) => patch('notifications', id ? `id=eq.${id}&user_id=eq.${me()}` : `user_id=eq.${me()}&read=eq.false`, { read: true }),
  sendInvite: (email) => insert('referrals', { referrer_id: me(), email: String(email).trim().toLowerCase() }).catch((e) => { throw e.code === '23505' ? new Error('You already recorded an invite for this address.') : e; }),
  saveMethod: () => { throw new Error(PENDING); },
  removeMethod: (id) => del('payment_methods', `id=eq.${id}&user_id=eq.${me()}`)
};
