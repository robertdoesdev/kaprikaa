// Detail page for every listing type.
import { page, needUser } from '../ui/page.js';
import { html, url, param } from '../ui/dom.js';
import { card, empty, badge, progress, avatar, verifiedMark, stars, rows, button, linkButton, userName, timeAgo, listingLink } from '../ui/components.js';
import { img } from '../ui/images.js';
import { icon } from '../ui/icons.js';
import { field, select } from '../ui/forms.js';
import { toast } from '../ui/feedback.js';
import { getState } from '../core/store.js';
import { naira, dateLabel, plural } from '../core/util.js';
import { TYPES, search, publishDraft } from '../domain/listings.js';
import { raised, remaining, statusOf, isOpen } from '../domain/status.js';
import { ratingFor } from '../domain/reviews.js';
import { claimFood, confirmClaim, cancelClaim } from '../domain/foodgive.js';
import { reserve, confirmCollection, cancelReservation } from '../domain/freshfinds.js';
import { propose } from '../domain/barter.js';
import { claimMeal, updateMealClaim } from '../domain/meals.js';
import { balance } from '../domain/wallet.js';
import { setBlocked } from '../domain/safety.js';

const id = param('id');
const signIn = (label) => linkButton(label, `login.html?next=${encodeURIComponent(`listing.html?id=${id}`)}`, 'button-block');
const quantityOptions = (max) => Array.from({ length: Math.min(max, 10) }, (_, i) => [String(i + 1), String(i + 1)]);
const codeBlock = (code) => html`<p class="code">${code}</p>`;

function actionPanel(state, listing, user) {
  const status = statusOf(state, listing);
  const open = isOpen(state, listing);
  const own = user?.id === listing.ownerId;
  const closedNote = html`<p class="notice">This ${TYPES[listing.type].singular} is ${status.toLowerCase()} and is not accepting new requests.</p>`;
  const manage = html`<p>This is your listing.</p>${linkButton('Manage', listing.type === 'request' ? `app/campaign.html?id=${listing.id}` : listing.type === 'meal' ? 'app/meals.html' : 'app/listings.html', 'button-block')}
    ${listing.held && !listing.moderated ? button('Publish now', 'publish', listing.id, { style: 'button-block' }) : ''}`;

  if (listing.type === 'request') {
    const amount = raised(state, listing.id);
    const givers = state.contributions.filter((c) => c.listingId === listing.id && c.status === 'completed');
    return html`<p class="figure-large">${naira(amount)}</p><p class="muted">raised of ${naira(listing.target)} target</p>${progress(amount, listing.target, 'Funding progress')}<p>${plural(givers.length, 'contribution')}</p>
      ${own ? manage : open ? linkButton('Support this request', `app/contribute.html?id=${listing.id}`, 'button-block') : closedNote}`;
  }
  if (listing.type === 'give') {
    const mine = state.claims.find((c) => c.listingId === listing.id && c.userId === user?.id && c.status !== 'cancelled');
    return html`<p class="figure-large">Free</p><p>${plural(remaining(state, listing), listing.unit)} of ${listing.quantity} left</p><p class="card-meta">${icon('clock')} Collect by ${dateLabel(listing.deadline, true)}</p>
      ${mine?.status === 'claimed' ? html`<div class="notice"><h2>Claim confirmed</h2><p>${plural(mine.quantity, listing.unit)}. Show this code at collection.</p>${codeBlock(mine.code)}<p>${listing.pickup}</p><div class="actions">${button('Confirm Collection', 'confirm-claim', mine.id)}${button('Cancel claim', 'cancel-claim', mine.id, { style: 'button-quiet', confirm: 'Cancel this claim?' })}</div></div>` : ''}
      ${mine?.status === 'collected' ? html`<p class="notice">You collected this food. ${html`<a href="${url('app/profile.html?ref=' + mine.id + '#reviews')}">Leave a Review</a>`}</p>` : ''}
      ${own ? manage : mine?.status === 'claimed' ? '' : !open ? closedNote : !user ? signIn('Sign in to claim') : html`<form data-form="claim" class="stack" novalidate>${field('Quantity', 'quantity', select('quantity', quantityOptions(remaining(state, listing)), { value: '1' }))}<p class="hint">${listing.pickup}</p><button class="button button-block">Claim food</button></form>`}`;
  }
  if (listing.type === 'deal') {
    const mine = state.reservations.find((r) => r.listingId === listing.id && r.userId === user?.id && r.status === 'reserved');
    const saving = listing.originalPrice - listing.price;
    return html`<p class="figure-large">${naira(listing.price)}</p><p class="price"><s><span class="sr-only">Original price </span>${naira(listing.originalPrice)}</s> <em>You save ${naira(saving)}</em></p>
      <p>${plural(remaining(state, listing), listing.unit)} of ${listing.quantity} left</p><p class="card-meta">${icon('clock')} Reserve by ${dateLabel(listing.reserveBy, true)}</p><p class="card-meta">${icon('clock')} Collect by ${dateLabel(listing.collectBy, true)}</p>
      ${mine ? html`<div class="notice"><h2>Reserved</h2><p>${plural(mine.quantity, listing.unit)}, ${mine.payment === 'kapbucks' ? 'paid with Kap Bucks' : `pay ${naira(mine.quantity * mine.unitPrice)} at collection`}.</p>${codeBlock(mine.code)}<p>${listing.pickup}</p><div class="actions">${button('Confirm Collection', 'confirm-reservation', mine.id, { confirm: 'Confirm that you have collected this food?' })}${button('Cancel', 'cancel-reservation', mine.id, { style: 'button-quiet', confirm: 'Cancel this reservation?' })}</div></div>` : ''}
      ${own ? manage : !open ? (mine ? '' : closedNote) : !user ? signIn('Sign in to reserve') : html`<form data-form="reserve" class="stack" novalidate>${field('Quantity', 'quantity', select('quantity', quantityOptions(remaining(state, listing)), { value: '1' }))}
        ${field('Payment', 'payment', select('payment', [['pickup', 'Pay at collection'], ['kapbucks', `Kap Bucks (${naira(balance(state, user.id))} available)`]], { value: 'pickup' }))}<button class="button button-block">Reserve Deal</button></form>`}
      <p class="hint">Surplus food that would otherwise go unsold. Only confirmed collections count as food rescued.</p>`;
  }
  if (listing.type === 'barter') {
    const mine = state.proposals.find((p) => p.listingId === listing.id && p.fromId === user?.id && ['pending', 'accepted'].includes(p.status));
    return html`<h2>Looking for</h2><p>${listing.wants}</p><h3>On offer</h3><p>${listing.quantity}</p><p class="muted">${listing.details}</p>
      ${own ? manage : mine ? html`<p class="notice">Your proposal is ${mine.status}. ${html`<a href="${url('app/trades.html')}">View the trade</a>`}</p>` : !open ? closedNote : !user ? signIn('Sign in to offer a trade') : html`<form data-form="propose" class="stack" novalidate>
        ${field('What are you offering?', 'offer', html`<input id="f-offer" name="offer" required maxlength="200">`)}
        ${field('How much?', 'quantity', html`<input id="f-quantity" name="quantity" required maxlength="60" placeholder="2 loaves">`)}
        ${field('Message', 'message', html`<textarea id="f-message" name="message" rows="3" maxlength="400"></textarea>`)}
        <button class="button button-block">Offer a Trade</button></form>`}
      <p class="hint">No cash changes hands. Meet somewhere public.</p>`;
  }
  const mine = state.mealClaims.find((m) => m.listingId === listing.id && m.userId === user?.id && m.status !== 'cancelled');
  return html`<p class="figure-large">${plural(remaining(state, listing), 'meal')}</p><p class="muted">ready to claim, ${naira(listing.price)} value each</p>${listing.message ? html`<p>"${listing.message}"</p>` : ''}
    ${mine?.status === 'claimed' ? html`<div class="notice"><h2>Your meal code</h2>${codeBlock(mine.code)}<p>${listing.pickup}</p><div class="actions">${button('Confirm receipt', 'redeem-meal', mine.id, { confirm: 'Confirm you have received this meal?' })}${button('Release meal', 'cancel-meal', mine.id, { style: 'button-quiet' })}</div></div>` : ''}
    ${mine?.status === 'redeemed' ? html`<p class="notice">You received this meal. ${html`<a href="${url('app/profile.html?ref=' + mine.id + '#reviews')}">Leave a Review</a>`}</p>` : ''}
    ${own ? manage : mine ? '' : !open ? closedNote : !user ? signIn('Sign in to claim') : html`<button type="button" class="button button-block" data-action="claim-meal" data-id="${listing.id}">Claim this meal</button><p class="hint">One meal at a time. No questions asked.</p>`}`;
}

function render(user) {
  const state = getState();
  const listing = state.listings.find((l) => l.id === id);
  const visible = listing && (!listing.hidden && !listing.held || listing.ownerId === user?.id || user?.isAdmin);
  if (!visible) return empty('Listing not available', 'It may have been removed or closed.', linkButton('Explore Food', 'explore.html'));
  document.title = `${listing.title} | KAPRIKA`;
  const owner = state.users.find((u) => u.id === listing.ownerId);
  if (user && user.id !== owner.id && (user.blocked.includes(owner.id) || owner.blocked.includes(user.id))) {
    return empty('Listing not available', 'You cannot interact with this member.', user.blocked.includes(owner.id) ? button('Unblock user', 'unblock', owner.id) : linkButton('Explore Food', 'explore.html'));
  }
  const rating = ratingFor(owner.id);
  const partner = state.partners.find((p) => p.id === listing.partnerId);
  const givers = state.contributions.filter((c) => c.listingId === id && c.status === 'completed').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const facts = [['Category', listing.category], ['Condition', listing.condition], ['Prepared', listing.preparedAt && dateLabel(listing.preparedAt)], ['Use by or best before', listing.useBy && dateLabel(listing.useBy)], ['Storage', listing.storage], ['Allergens', listing.allergens]].filter(([, v]) => v);
  let related = search({ type: listing.type, category: listing.category, viewerId: user?.id }).filter((l) => l.id !== id);
  if (related.length < 3) related = [...related, ...search({ type: listing.type, viewerId: user?.id }).filter((l) => l.id !== id && !related.includes(l))];

  return html`<div class="detail">
    <h1>${listing.title}</h1>
    <div class="detail-photos">
      ${img(listing.images[0] || 'jollofPlate', listing.images[0]?.startsWith('data:') ? listing.title : '', 'detail-photo', 1400)}
      ${listing.images.length > 1 ? html`<div class="thumbs">${listing.images.slice(1).map((s, i) => img(s, `${listing.title}, photo ${i + 2}`))}</div>` : ''}
    </div>
    <aside class="detail-side panel panel-raised" aria-label="Actions">${actionPanel(state, listing, user)}</aside>
    <div class="detail-body">
      <div class="detail-section person">${avatar(owner)}<div><p><a href="${url(`member.html?id=${owner.id}`)}"><strong>${partner?.name || owner.name}</strong></a> ${verifiedMark(partner ? partner.status === 'verified' : owner.verification.identity === 'verified')}</p><p class="card-meta">${listing.type === 'request' ? 'Requesting support' : listing.type === 'meal' ? 'Sponsored by ' + owner.name : 'Offered by ' + owner.name}, ${timeAgo(listing.createdAt)} ${rating.count ? html`${stars(rating.average)} (${rating.count})` : ''}</p></div></div>
      <div class="detail-section"><p>${badge(statusOf(state, listing))} <span class="card-meta">${icon('pin')} ${listing.location}</span></p><h2>About this ${listing.type === 'request' ? 'request' : 'food'}</h2><p class="pre">${listing.description}</p>${listing.type === 'request' && listing.details ? html`<p class="pre">${listing.details}</p>` : ''}</div>
      ${listing.type === 'request' ? html`<div class="detail-section"><h2>Contribution activity</h2>${rows(givers.map((c) => html`<li class="row"><div class="row-body"><p><strong>${c.anonymous ? 'Anonymous' : userName(c.userId)}</strong> gave ${naira(c.amount)}</p>${c.message ? html`<p>${c.message}</p>` : ''}<p class="card-meta">${timeAgo(c.createdAt)}</p></div></li>`), 'No contributions yet', 'Be the first to support this request.')}<p class="hint">Contributions become Kap Bucks that can only be spent on food with participating partners.</p></div>` : html`<div class="detail-section"><h2>Food information</h2><dl class="summary">${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl><p class="hint">Check food before you eat it. Verification badges do not guarantee food safety. <a href="${url('support/food-safety.html')}">Food safety guidance</a></p></div>`}
      <div class="detail-section actions">
        <button type="button" class="button button-quiet button-small" data-action="share">${icon('share')} Share</button>
        ${user?.id !== owner.id ? html`${linkButton('Report Listing', `support/report.html?kind=listing&target=${id}`, 'button-quiet button-small')}${user ? button('Block User', 'block', owner.id, { style: 'button-quiet', confirm: `Block ${owner.name}?` }) : ''}` : ''}
      </div>
    </div>
  </div>
  ${related.length ? html`<section class="block page-body"><h2>Related listings</h2><div class="grid">${related.slice(0, 3).map(card)}</div></section>` : ''}`;
}

page({
  render,
  forms: {
    claim: async (data, form, user) => { await claimFood(user.id, id, data.get('quantity')); toast('Claim confirmed.'); },
    reserve: async (data, form, user) => { await reserve(user.id, id, data.get('quantity'), data.get('payment')); toast('Deal reserved.'); },
    propose: async (data, form, user) => { await propose(user.id, id, Object.fromEntries(data)); toast('Trade proposal sent.'); }
  },
  actions: {
    share: async () => {
      const link = window.location.href;
      try {
        if (navigator.share) await navigator.share({ title: document.title, url: link });
        else { await navigator.clipboard.writeText(link); toast('Link copied.'); }
      } catch (error) {
        if (error.name !== 'AbortError') toast(`Copy this link: ${link}`);
      }
      return false;
    },
    publish: async (el, user) => await publishDraft(user.id, el.dataset.id),
    'claim-meal': async (el, user) => { if (!needUser(user)) return false; await claimMeal(user.id, el.dataset.id); toast('Meal claimed.'); return true; },
    'confirm-claim': async (el, user) => { await confirmClaim(user.id, el.dataset.id); toast('Collection confirmed.'); },
    'cancel-claim': async (el, user) => await cancelClaim(user.id, el.dataset.id),
    'confirm-reservation': async (el, user) => { await confirmCollection(user.id, el.dataset.id); toast('Collection confirmed.'); },
    'cancel-reservation': async (el, user) => await cancelReservation(user.id, el.dataset.id),
    'redeem-meal': async (el, user) => { await updateMealClaim(user.id, el.dataset.id, 'redeemed'); toast('Receipt confirmed.'); },
    'cancel-meal': async (el, user) => await updateMealClaim(user.id, el.dataset.id, 'cancelled'),
    block: async (el, user) => { await setBlocked(user.id, el.dataset.id, true); toast('Member blocked.'); },
    unblock: async (el, user) => await setBlocked(user.id, el.dataset.id, false)
  }
});
