// Signed in area: activity, Kap Bucks, rewards, impact and account management.
import { page } from '../ui/page.js';
import { html, url, param, $ } from '../ui/dom.js';
import { card, empty, stats, rows, row, badge, progress, avatar, button, linkButton, userName, timeAgo, listingLink, stars, reviewList, verifiedMark } from '../ui/components.js';
import { field, input, textarea, select } from '../ui/forms.js';
import { toast } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';
import { readUpload, storePhoto, storeDocument } from '../ui/images.js';
import { checkout } from '../ui/checkout.js';
import { gateway } from '../core/payment-gateway.js';
import { getMethods, saveMethod, removeMethod } from '../domain/payments.js';
import { cardFields, bindCardInputs, readRawCard, clearCard, cardLabel, expiryLabel } from '../ui/card-form.js';
import { cryptoPreview } from '../ui/crypto-preview.js';
import { getState, resetData } from '../core/store.js';
import { changePassword, signOut, mode } from '../core/auth.js';
import { naira, kap, dateLabel, plural } from '../core/util.js';
import { LOCATIONS } from '../core/seed.js';
import { updateListing, closeListing, markFulfilled, publishDraft, TYPES } from '../domain/listings.js';
import { contribute } from '../domain/requests.js';
import { raised, remaining, statusOf } from '../domain/status.js';
import { confirmClaim, cancelClaim } from '../domain/foodgive.js';
import { respond, cancelProposal, sendMessage, confirmExchange } from '../domain/barter.js';
import { confirmCollection, cancelReservation } from '../domain/freshfinds.js';
import { updateMealClaim } from '../domain/meals.js';
import { balance, pendingCredits, history, addFunds, redeem, cancelRedemption } from '../domain/wallet.js';
import { impactFor, eventsFor, streakFor, achievementsFor } from '../domain/impact.js';
import { completedInteractions, leaveReview, ratingFor } from '../domain/reviews.js';
import { notificationsFor, markRead, updateProfile, updateContact, updatePrefs, sendInvite, unreadCount } from '../domain/users.js';
import { requestVerification, setBlocked } from '../domain/safety.js';

const name = document.body.dataset.page;
const listingOf = (id) => getState().listings.find((l) => l.id === id);
const reviewed = (refId, userId) => getState().reviews.some((r) => r.refId === refId && r.byId === userId);
const reviewButton = (refId, userId) => (reviewed(refId, userId) ? html`<span class="muted">Reviewed</span>` : linkButton('Rate Your Experience', `app/profile.html?ref=${refId}#reviews`, 'button-small button-quiet'));
const title = (text) => String(text).charAt(0).toUpperCase() + String(text).slice(1);
const activity = (events, emptyText = 'No activity yet') => rows(events.map((e) => html`<li class="row"><div class="row-body"><p>${e.label}</p><p class="card-meta">${dateLabel(e.at)}</p></div><div class="row-side">${e.points ? html`<strong>+${e.points} points</strong>` : ''}</div></li>`), emptyText);

const txList = (items, userId) => rows(items.map((t) => html`<li class="row"><div class="row-body"><h3>${t.description}</h3><p class="card-meta">${dateLabel(t.createdAt, true)}. Source: ${t.source}. Reference ${t.id}</p></div>
  <div class="row-side"><span class="${t.amount > 0 ? 'amount-in' : 'amount-out'}">${t.amount > 0 ? '+' : '-'}${naira(Math.abs(t.amount))}</span>${t.status !== 'posted' ? badge(title(t.status)) : ''}${t.simulated ? badge('Simulated') : ''}
  ${t.source === 'redemption' && t.voucher && !t.cancelled && !t.used ? button('Cancel code', 'cancel-redemption', t.id, { style: 'button-quiet', confirm: 'Cancel this food code and return the Kap Bucks to your balance?' }) : ''}</div></li>`), 'No transactions yet', 'Credits and redemptions will appear here.');

const views = {
  dashboard(user) {
    const s = getState();
    const todo = [];
    for (const p of s.proposals) {
      const l = listingOf(p.listingId);
      if (p.status === 'pending' && l.ownerId === user.id) todo.push([`${userName(p.fromId)} offered a trade for "${l.title}"`, 'app/trades.html', 'Review offer']);
      if (p.status === 'accepted' && [l.ownerId, p.fromId].includes(user.id) && !p.confirmed.includes(user.id)) todo.push([`Confirm your exchange for "${l.title}"`, 'app/trades.html', 'Confirm']);
    }
    s.claims.filter((c) => c.userId === user.id && c.status === 'claimed').forEach((c) => todo.push([`Collect "${listingOf(c.listingId).title}"`, 'app/claims.html', 'View code']));
    s.reservations.filter((r) => r.userId === user.id && r.status === 'reserved').forEach((r) => todo.push([`Collect your deal: "${listingOf(r.listingId).title}"`, 'app/reservations.html', 'View code']));
    s.mealClaims.filter((m) => m.userId === user.id && m.status === 'claimed').forEach((m) => todo.push([`Collect your meal: "${listingOf(m.listingId).title}"`, 'app/meals.html', 'View code']));
    return html`<p class="lead">Hello ${user.name.split(' ')[0]}.</p>
      ${stats([['Available Balance', naira(balance(s, user.id))], ['Impact Points', impactFor(s, user.id).points], ['Weekly streak', plural(streakFor(s, user.id), 'week')], ['Unread notifications', unreadCount(user.id)]])}
      <div class="actions">${linkButton('Explore Food', 'explore.html')}${linkButton('Request Support', 'create/request.html', 'button-quiet')}${linkButton('Give Food', 'create/food.html', 'button-quiet')}${linkButton('Offer a Trade', 'create/barter.html', 'button-quiet')}${linkButton('Sponsor a Meal', 'create/sponsor.html', 'button-quiet')}</div>
      <section class="block"><h2>Waiting on you</h2>${rows(todo.map(([text, path, label]) => row({ title: text, meta: '', actions: linkButton(label, path, 'button-small') })), 'You are all caught up')}</section>
      <section class="block"><h2>Recent Activity</h2>${activity(eventsFor(s, user.id).slice(0, 6))}</section>`;
  },

  notifications(user) {
    const items = notificationsFor(user.id);
    return html`<div class="actions"><button type="button" class="button button-quiet button-small" data-action="read-all">Mark all as read</button></div>
      ${rows(items.map((n) => html`<li class="row ${n.read ? '' : 'unread'}"><div class="row-body"><p>${n.read ? n.text : html`<strong>${n.text}</strong>`}</p><p class="card-meta">${timeAgo(n.createdAt)}</p></div>
        <div class="row-side"><div class="actions"><a class="button button-small" href="${url(n.link)}" data-open="${n.id}">View</a>${n.read ? '' : button('Mark as read', 'read', n.id, { style: 'button-quiet' })}</div></div></li>`), 'No notifications yet')}`;
  },

  campaigns(user) {
    const s = getState();
    const mine = s.listings.filter((l) => l.type === 'request' && l.ownerId === user.id);
    return html`<div class="actions">${linkButton('Request Support', 'create/request.html')}</div>${rows(mine.map((l) => row({
      image: l.images[0], title: l.title, href: url(`app/campaign.html?id=${l.id}`), status: statusOf(s, l),
      meta: `${naira(raised(s, l.id))} raised of ${naira(l.target)}`, extra: progress(raised(s, l.id), l.target, 'Funding progress'),
      actions: linkButton('Manage', `app/campaign.html?id=${l.id}`, 'button-small')
    })), 'No requests yet', 'When you request support it will appear here.')}`;
  },

  campaign(user) {
    const s = getState();
    const l = listingOf(param('id'));
    if (!l || l.ownerId !== user.id || l.type !== 'request') return empty('Campaign not found', '', linkButton('My campaigns', 'app/campaigns.html'));
    const status = statusOf(s, l);
    const amount = raised(s, l.id);
    const gifts = s.contributions.filter((c) => c.listingId === l.id);
    const editable = !['Fulfilled', 'Closed', 'Removed'].includes(status);
    const fulfilment = { Pending: 'Not published yet.', Active: 'Collecting support. Kap Bucks stay pending until the target is reached or you close the request.', Funded: 'Target reached. Your Kap Bucks are available to redeem.', Fulfilled: 'You marked this request as fulfilled.', Closed: 'Closed. Anything raised was released to your balance.', Removed: 'Removed by a moderator.' };
    return html`<h2>${l.title}</h2><p>${badge(status)} <a href="${listingLink(l.id)}">View public page</a></p>
      ${stats([['Raised', naira(amount)], ['Target', naira(l.target)], ['Contributions', gifts.filter((c) => c.status === 'completed').length]])}
      ${progress(amount, l.target, 'Funding progress')}<p><strong>Fulfilment status:</strong> ${fulfilment[status]}</p>
      <div class="actions">${l.held && !l.moderated ? button('Publish now', 'publish', l.id) : ''}${editable && amount > 0 ? button('Mark as fulfilled', 'fulfil', l.id, { confirm: 'Mark this request as fulfilled? It will stop accepting contributions.' }) : ''}${editable ? button('Close request', 'close', l.id, { style: 'button-quiet', confirm: 'Close this request? This cannot be undone.' }) : ''}</div>
      <section class="block"><h2>Contributions</h2>${rows(gifts.map((c) => row({ title: `${c.anonymous ? 'Anonymous' : userName(c.userId)} gave ${naira(c.amount)}`, meta: `${dateLabel(c.createdAt)}. ${c.message}`, status: c.status === 'refunded' ? 'Reversed' : '' })), 'No contributions yet')}</section>
      ${editable ? html`<section class="block narrow"><h2>Edit details</h2><form data-form="edit" data-id="${l.id}" class="stack" novalidate>
        ${field('Title', 'title', input('title', { value: l.title }))}${field('Description', 'description', textarea('description', { value: l.description }))}
        ${field('Funding target (₦)', 'target', input('target', { type: 'number', value: l.target, attrs: { min: Math.max(1000, amount), step: 1 } }))}<div><button class="button">Save changes</button></div></form></section>` : ''}`;
  },

  listings(user) {
    const s = getState();
    const mine = s.listings.filter((l) => l.ownerId === user.id && ['give', 'barter', 'deal'].includes(l.type));
    return html`<div class="actions">${linkButton('Give Food', 'create/food.html')}${linkButton('Offer a Trade', 'create/barter.html', 'button-quiet')}${linkButton('List a deal', 'create/deal.html', 'button-quiet')}</div>
      ${rows(mine.map((l) => {
    const status = statusOf(s, l);
    const open = !l.closed && !['Removed', 'Completed', 'Collected'].includes(status);
    return row({
      image: l.images[0], title: l.title, href: listingLink(l.id), status,
      meta: `${TYPES[l.type].name}, ${l.type === 'barter' ? l.quantity : `${remaining(s, l)} of ${l.quantity} left`}`,
      actions: html`${l.held && !l.moderated ? button('Publish now', 'publish', l.id) : ''}${open ? button('Close', 'close', l.id, { style: 'button-quiet', confirm: 'Close this listing? Existing claims stay in place.' }) : ''}`,
      extra: open ? html`<details><summary>Edit</summary><form data-form="edit" data-id="${l.id}" class="stack" novalidate>${field('Title', 'title', html`<input name="title" required maxlength="90" value="${l.title}" aria-label="Title">`)}${field('Description', 'description', html`<textarea name="description" required rows="3" aria-label="Description">${l.description}</textarea>`)}<div><button class="button button-small">Save</button></div></form></details>` : ''
    });
  }), 'No listings yet', 'Food you give, trade or sell will appear here.')}`;
  },

  claims(user) {
    const s = getState();
    const mine = s.claims.filter((c) => c.userId === user.id).reverse();
    const incoming = s.claims.filter((c) => listingOf(c.listingId).ownerId === user.id).reverse();
    const item = (c, outgoing) => {
      const l = listingOf(c.listingId);
      return row({
        image: l.images[0], title: l.title, href: listingLink(l.id), status: title(c.status),
        meta: `${plural(c.quantity, l.unit)}. ${outgoing ? `Code ${c.code}. ${c.status === 'claimed' ? l.pickup : ''}` : `Claimed by ${userName(c.userId)}, code ${c.code}`}`,
        actions: c.status === 'claimed' ? html`${button('Confirm Collection', 'confirm-claim', c.id, { confirm: 'Confirm that the food was collected?' })}${outgoing ? button('Cancel', 'cancel-claim', c.id, { style: 'button-quiet', confirm: 'Cancel this claim?' }) : ''}` : c.status === 'collected' ? reviewButton(c.id, user.id) : ''
      });
    };
    return html`<section><h2>Food you claimed</h2>${rows(mine.map((c) => item(c, true)), 'No claims yet', '', linkButton('Explore Food', 'features/foodgive.html'))}</section>
      <section class="block"><h2>Claims on your food</h2>${rows(incoming.map((c) => item(c, false)), 'Nobody has claimed your food yet')}</section>`;
  },

  trades(user) {
    const s = getState();
    const mine = s.proposals.filter((p) => p.fromId === user.id || listingOf(p.listingId).ownerId === user.id).reverse();
    const item = (p) => {
      const l = listingOf(p.listingId);
      const owner = l.ownerId === user.id;
      const live = ['pending', 'accepted'].includes(p.status);
      return html`<li class="row"><div class="row-body"><h3><a href="${listingLink(l.id)}">${l.title}</a></h3>
        <p><strong>${owner ? `${userName(p.fromId)} offers` : 'You offered'}:</strong> ${p.offer} (${p.quantity})</p><p class="card-meta">With ${userName(owner ? p.fromId : l.ownerId)}, ${timeAgo(p.createdAt)}</p>
        ${p.messages.map((m) => html`<p class="notice"><strong>${m.userId === user.id ? 'You' : userName(m.userId)}:</strong> ${m.text}</p>`)}
        ${live ? html`<form data-form="message" data-id="${p.id}" class="searchbar" novalidate><input name="text" required maxlength="400" aria-label="Exchange message" placeholder="Write a message"><button class="button button-quiet button-small">Send</button></form>` : ''}
        ${p.status === 'accepted' && p.confirmed.length ? html`<p class="hint">${p.confirmed.includes(user.id) ? 'You confirmed. Waiting for the other person.' : 'The other person has confirmed the exchange.'}</p>` : ''}</div>
        <div class="row-side">${badge(title(p.status))}<div class="actions">
          ${owner && p.status === 'pending' ? html`${button('Accept', 'accept', p.id)}${button('Reject', 'reject', p.id, { style: 'button-quiet', confirm: 'Reject this proposal?' })}` : ''}
          ${p.status === 'accepted' && !p.confirmed.includes(user.id) ? button('Confirm exchange', 'exchange', p.id, { confirm: 'Confirm that the food was exchanged? The trade completes when both of you confirm.' }) : ''}
          ${p.status === 'accepted' || (!owner && p.status === 'pending') ? button('Cancel trade', 'cancel-trade', p.id, { style: 'button-quiet', confirm: 'Cancel this trade?' }) : ''}
          ${p.status === 'completed' ? reviewButton(p.id, user.id) : ''}</div></div></li>`;
    };
    const group = (heading, list, none) => html`<section class="block"><h2>${heading}</h2>${rows(list.map(item), none)}</section>`;
    return html`${group('Incoming proposals', mine.filter((p) => p.status === 'pending' && listingOf(p.listingId).ownerId === user.id), 'No new proposals')}
      ${group('Active negotiations', mine.filter((p) => p.status === 'accepted' || (p.status === 'pending' && p.fromId === user.id)), 'No active trades')}
      ${group('Trade history', mine.filter((p) => !['pending', 'accepted'].includes(p.status)), 'No past trades')}`;
  },

  reservations(user) {
    const s = getState();
    const mine = s.reservations.filter((r) => r.userId === user.id).reverse();
    return rows(mine.map((r) => {
      const l = listingOf(r.listingId);
      return row({
        image: l.images[0], title: l.title, href: listingLink(l.id), status: r.status === 'reserved' && r.ready ? 'Ready for collection' : title(r.status),
        meta: `${plural(r.quantity, l.unit)}, ${naira(r.quantity * r.unitPrice)}, ${r.payment === 'kapbucks' ? 'paid with Kap Bucks' : 'pay at collection'}. Code ${r.code}. ${r.status === 'reserved' ? `Collect from ${l.pickup} by ${dateLabel(l.collectBy, true)}.` : ''}`,
        actions: r.status === 'reserved' ? html`${button('Confirm Collection', 'confirm-reservation', r.id, { confirm: 'Confirm that you have collected this food?' })}${button('Cancel', 'cancel-reservation', r.id, { style: 'button-quiet', confirm: 'Cancel this reservation?' })}` : r.status === 'collected' ? reviewButton(r.id, user.id) : ''
      });
    }), 'No reservations yet', '', linkButton('Browse FreshFinds', 'features/freshfinds.html'));
  },

  meals(user) {
    const s = getState();
    const sponsored = s.listings.filter((l) => l.type === 'meal' && l.ownerId === user.id);
    const claimed = s.mealClaims.filter((m) => m.userId === user.id).reverse();
    return html`<div class="actions">${linkButton('Sponsor a Meal', 'create/sponsor.html')}${linkButton('Find a sponsored meal', 'features/mealonme.html', 'button-quiet')}</div>
      <section class="block"><h2>Your sponsorships</h2>${rows(sponsored.map((l) => {
    const claims = s.mealClaims.filter((m) => m.listingId === l.id && m.status !== 'cancelled');
    const status = statusOf(s, l);
    return row({
      image: l.images[0], title: l.title, href: listingLink(l.id), status: status === 'Available' && !claims.length ? 'Sponsored' : status,
      meta: `${plural(l.quantity, 'meal')}, ${naira(l.quantity * l.price)}, ${dateLabel(l.createdAt)}. ${claims.length} claimed, ${claims.filter((m) => m.status === 'redeemed').length} received.`,
      actions: !l.closed && remaining(s, l) > 0 ? button('Cancel unclaimed', 'close', l.id, { style: 'button-quiet', confirm: `Cancel the unclaimed meals and refund ${naira(remaining(s, l) * l.price)} as Kap Bucks?` }) : ''
    });
  }), 'You have not sponsored a meal yet')}</section>
      <section class="block"><h2>Meals you claimed</h2>${rows(claimed.map((m) => {
    const l = listingOf(m.listingId);
    return row({
      image: l.images[0], title: l.title, href: listingLink(l.id), status: title(m.status),
      meta: `Code ${m.code}. ${m.status === 'claimed' ? l.pickup : dateLabel(m.createdAt)}`,
      actions: m.status === 'claimed' ? html`${button('Confirm receipt', 'redeem-meal', m.id, { confirm: 'Confirm you have received this meal?' })}${button('Release', 'cancel-meal', m.id, { style: 'button-quiet' })}` : m.status === 'redeemed' ? reviewButton(m.id, user.id) : ''
    });
  }), 'No claimed meals')}</section>`;
  },

  contributions(user) {
    const s = getState();
    const mine = s.contributions.filter((c) => c.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return html`${stats([['Total Contributions', naira(impactFor(s, user.id).contributionTotal)], ['Requests supported', new Set(mine.map((c) => c.listingId)).size]])}
      ${rows(mine.map((c) => { const l = listingOf(c.listingId); return row({ image: l.images[0], title: l.title, href: listingLink(l.id), status: c.status === 'refunded' ? 'Reversed' : 'Completed', meta: `${naira(c.amount)} on ${dateLabel(c.createdAt)}. Reference ${c.id}` }); }), 'No contributions yet', '', linkButton('Find a request', 'features/giveameal.html'))}`;
  },

  wallet(user) {
    const s = getState();
    const all = history(s, user.id);
    const filter = param('show') || 'all';
    const match = { all: () => true, credits: (t) => t.amount > 0 && t.status === 'posted', redemptions: (t) => t.source === 'redemption', pending: (t) => t.status === 'pending' };
    const sum = (list) => list.reduce((t, x) => t + Math.abs(x.amount), 0);
    const posted = all.filter((t) => t.status === 'posted');
    return html`<div class="balance"><p>Your Kap Bucks Balance</p><p class="figure">${naira(balance(s, user.id))}</p><p>Available Balance, in Kap Bucks. Pending credits: ${naira(pendingCredits(s, user.id))}</p>
      <div class="actions">${linkButton('Add Kap Bucks', 'app/add-kap-bucks.html')}${linkButton('Redeem Kap Bucks', 'app/redeem.html', 'button-outline')}</div></div>
      <p class="hint">Kap Bucks is food credit for eligible purchases with participating food partners. It is not cash and cannot be withdrawn.</p>
      ${stats([['Credits received', naira(sum(posted.filter((t) => t.amount > 0)))], ['Credits used', naira(sum(posted.filter((t) => t.amount < 0)))], ['Contributions received', naira(sum(all.filter((t) => t.source === 'contribution' && t.amount > 0 && t.status !== 'reversed')))], ['Impact Points (not spendable)', impactFor(s, user.id).points]])}
      <h2>Transaction History</h2><div class="tabs">${[['all', 'All activity'], ['credits', 'Credit history'], ['redemptions', 'Redemption history'], ['pending', 'Pending credits']].map(([k, label]) => html`<a class="chip" href="?show=${k}" aria-current="${filter === k}">${label}</a>`)}</div>
      ${txList(all.filter(match[filter] || match.all), user.id)}`;
  },

  'add-kap-bucks': (user) => {
    if (mode === 'supabase') return html`<div class="notice narrow"><p><strong>Payment provider pending.</strong> Topping up with a card, bank transfer, USSD or crypto needs a payment provider, and none is connected yet. Nothing is charged and no Kap Bucks are added until a provider confirms a payment on the server. Your balance and history stay available on the Kap Bucks page.</p></div><div class="actions">${linkButton('View Kap Bucks', 'app/wallet.html')}</div>`;
    setTimeout(() => checkout($('#flow'), {
      userId: user.id, presets: [1000, 2500, 5000, 10000], min: 500, methods: ['card', 'transfer', 'ussd', 'crypto'],
      summarise: ({ amount }) => [['You receive', kap(amount)], ['You pay', naira(amount)]],
      confirm: async ({ amount, method, card }) => await addFunds(user.id, amount, method === 'card' && card ? `card ending ${card.last4}` : { transfer: 'bank transfer', ussd: 'USSD' }[method]),
      done: (entry) => html`${icon('check')}<h2 tabindex="-1">Kap Bucks added</h2><p>${kap(entry.amount)} is now in your balance. Reference ${entry.id}.</p>${linkButton('View Kap Bucks', 'app/wallet.html')}`,
      confirmLabel: 'Add Kap Bucks'
    }), 0);
    const cards = getMethods(user.id);
    return html`<div id="flow" class="panel panel-raised narrow"></div>
      <section class="block narrow"><h2>Saved cards</h2><p class="hint">Cards are managed here, where you pay. Only a token, card type, last four digits, expiry and name are kept. The full number and security code are never stored.</p>
      ${rows(cards.map((m) => row({ title: cardLabel(m), meta: `${m.holder}. Expires ${expiryLabel(m)}`, actions: button('Remove', 'remove-card', m.id, { style: 'button-quiet', confirm: 'Remove this card?' }) })), 'No saved cards', 'Choose "Use a new card" and tick "Save this card" while paying.')}</section>`;
  },

  redeem(user) {
    const s = getState();
    const partners = s.partners.filter((p) => p.status === 'verified').map((p) => [p.id, `${p.name}, ${p.location}`]);
    return html`<p>Available Balance: <strong>${kap(balance(s, user.id))}</strong></p><p class="muted">Choose a partner and an amount. You will get a code to show at the counter. Unused codes can be cancelled from your transaction history.</p>
      <form data-form="redeem" class="stack panel narrow" novalidate>${field('Food partner', 'partner', select('partner', partners, { value: param('partner') }))}
      ${field('Amount (₦)', 'amount', input('amount', { type: 'number', attrs: { min: 100, step: 1 } }))}<button class="button">Redeem Kap Bucks</button></form>`;
  },

  contribute(user) {
    const s = getState();
    const l = listingOf(param('id'));
    if (!l || l.type !== 'request' || statusOf(s, l) !== 'Active' || l.ownerId === user.id) return empty('This request cannot take a contribution', 'It may be funded, closed or your own.', linkButton('Find a request', 'features/giveameal.html'));
    const left = l.target - raised(s, l.id);
    const presets = [...new Set([1000, 2500, 5000, 10000].map((v) => Math.min(v, left)))];
    setTimeout(() => checkout($('#flow'), {
      userId: user.id, presets, min: Math.min(500, left), max: left,
      extra: html`<div class="field"><label for="f-message">Message of support (optional)</label><input id="f-message" name="message" maxlength="200"></div><label class="check"><input type="checkbox" name="anonymous"> <span>Hide my name on the request page</span></label>`,
      summarise: ({ amount, fields }) => [['Request', l.title], ['Contribution', naira(amount)], ['Shown as', fields.anonymous ? 'Anonymous' : user.name]],
      confirm: async ({ amount, method, fields }) => await contribute(user.id, l.id, { amount, method, message: fields.message, anonymous: fields.anonymous }),
      done: (entry) => html`${icon('check')}<h2 tabindex="-1">Contribution received</h2><p>You gave ${naira(entry.amount)} to "${l.title}". Reference ${entry.id}.</p><div class="actions">${linkButton('View request', `listing.html?id=${l.id}`)}${linkButton('Contribution history', 'app/contributions.html', 'button-quiet')}</div>`
    }), 0);
    return html`<p>Supporting <a href="${listingLink(l.id)}">${l.title}</a>. ${naira(left)} still needed.</p><div id="flow" class="panel panel-raised narrow"></div>`;
  },

  rewards(user) {
    const s = getState();
    return html`${stats([['Impact Points', impactFor(s, user.id).points], ['Weekly streak', plural(streakFor(s, user.id), 'week')]])}
      <p class="muted">Impact Points recognise participation. They are not Kap Bucks and cannot be spent. A streak counts consecutive weeks with a completed share, collection, trade, sponsorship or contribution.</p>
      <h2>Achievements and milestones</h2><div class="badges">${achievementsFor(s, user.id).map((a) => html`<div class="achievement ${a.earned ? 'earned' : ''}">${icon('star')}<p class="card-meta">${a.group}</p><h3>${a.title}</h3><p>${a.text}</p>${a.earned ? html`<strong>Unlocked</strong>` : html`${progress(a.value, a.target, a.title)}<p class="card-meta">${a.value.toLocaleString()} of ${a.target.toLocaleString()}</p>`}</div>`)}</div>
      <section class="block"><h2>Rewards history</h2>${activity(eventsFor(s, user.id).filter((e) => e.points))}</section>`;
  },

  impact(user) {
    const s = getState();
    const i = impactFor(s, user.id);
    const events = eventsFor(s, user.id);
    const group = (heading, kind, none) => html`<section class="block"><h2>${heading}</h2>${activity(events.filter((e) => e.kind === kind), none)}</section>`;
    return html`<p class="muted">Calculated only from completed records on this device.</p>
      ${stats([['Food Shared', i.foodShared], ['Food Rescued', i.foodRescued], ['Meals Sponsored', i.mealsSponsored], ['Trades Completed', i.tradesCompleted], ['People Reached', i.peopleReached], ['Total Contributions', naira(i.contributionTotal)], ['Impact Points', i.points], ['Achievements', achievementsFor(s, user.id).filter((a) => a.earned).length]])}
      ${group('Food sharing', 'share', 'No completed shares yet')}${group('Completed collections', 'collect', 'No collections yet')}${group('Food rescue', 'rescue', 'No rescued food yet')}${group('Sponsored meals', 'sponsor', 'No sponsored meals yet')}${group('Completed trades', 'trade', 'No completed trades yet')}${group('Contributions', 'contribute', 'No contributions yet')}`;
  },

  invite(user) {
    const link = `${new URL(url('signup.html'), window.location.href).href}?ref=${user.referralCode}`;
    const list = getState().referrals.filter((r) => r.referrerId === user.id);
    const message = encodeURIComponent(`Join me on KAPRIKA. Share the Goodness. ${link}`);
    return html`<div class="panel stack narrow"><div class="field"><label for="invite-link">Your invitation link</label><input id="invite-link" readonly value="${link}"></div>
      <div class="actions"><button type="button" class="button" data-action="copy">Copy invitation link</button><a class="button button-quiet" href="https://wa.me/?text=${message}" target="_blank" rel="noopener">Share on WhatsApp</a><a class="button button-quiet" href="mailto:?subject=Join%20me%20on%20KAPRIKA&body=${message}">Share by email</a></div></div>
      <section class="block narrow"><h2>Invite a friend</h2><form data-form="invite" class="stack" novalidate>${field("Friend's email", 'email', input('email', { type: 'email' }))}<div><button class="button">Record invite</button></div><p class="hint">This adds the invite to your referral activity. Send your link using the buttons above.</p></form></section>
      <section class="block"><h2>Referral activity</h2>${rows(list.map((r) => row({ title: r.userId ? `${userName(r.userId)} joined` : r.email, meta: dateLabel(r.createdAt), status: r.userId ? 'Completed' : 'Pending' })), 'No referrals yet')}</section>`;
  },

  // One home for the member's account: personal details, reviews and ratings, verification and settings.
  profile(user) {
    const s = getState();
    const i = impactFor(s, user.id);
    const rating = ratingFor(user.id);
    const waiting = completedInteractions(s, user.id).filter((x) => !reviewed(x.refId, user.id));
    const focus = param('ref');
    const label = { none: 'Not verified', review: 'Under Review', verified: 'Verified', failed: 'Verification Failed' };
    const check = (key, text) => html`<label class="check"><input type="checkbox" name="${key}" ${user.prefs[key] ? html`checked` : ''}> <span>${text}</span></label>`;
    const panel = (heading, content) => html`<section class="panel"><h3>${heading}</h3>${content}</section>`;
    const verify = (kind, heading, control) => html`<section class="panel stack"><h3>${heading}</h3><p>Status: ${badge(label[user.verification[kind]])}</p>
      ${['none', 'failed'].includes(user.verification[kind]) ? html`<form data-form="verify" data-kind="${kind}" class="stack" novalidate>${control}<div><button class="button">${heading}</button></div></form>` : ''}</section>`;
    const idHint = mode === 'supabase' ? 'Uploaded to private storage. Only you and moderators can open it. JPG, PNG or PDF, up to 10MB.' : 'Only the file name is recorded in this version. The file is not uploaded or stored.';
    return html`<div class="person">${avatar(user, 'large')}<div><h2>${user.name}</h2><p class="muted">@${user.username}. Joined ${dateLabel(user.joinedAt)}</p>${verifiedMark(user.verification.identity === 'verified')}<p><a href="${url(`member.html?id=${user.id}`)}">View public profile</a></p></div></div>
      ${stats([['Food Shared', i.foodShared], ['Contributions', i.contributionCount], ['Meals Sponsored', i.mealsSponsored], ['Community Rating', rating.count ? rating.average.toFixed(1) : 'None']])}
      <nav class="tabs" aria-label="On this page"><a class="chip" href="#edit">Personal information</a><a class="chip" href="#reviews">Reviews and ratings${waiting.length ? ` (${waiting.length} to write)` : ''}</a><a class="chip" href="#verification">Verification</a><a class="chip" href="#settings">Settings</a></nav>

      <section class="block" id="edit"><h2>Personal information</h2><form data-form="profile" class="stack narrow" novalidate>
      ${field('Profile photograph', 'photo', html`<input id="f-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp">`)}
      ${user.photo ? html`<label class="check"><input type="checkbox" name="removePhoto"> <span>Remove current photo</span></label>` : ''}
      ${field('Full name', 'name', input('name', { value: user.name, attrs: { maxlength: 80 } }))}
      ${field('Username', 'username', input('username', { value: user.username, attrs: { maxlength: 24 } }))}
      ${field('Location', 'location', select('location', LOCATIONS, { value: user.location }))}
      ${field('Short biography', 'bio', textarea('bio', { value: user.bio, required: false, rows: 3, max: 240 }))}
      <div><button class="button">Save profile</button></div></form></section>

      <section class="block" id="reviews"><h2>Reviews and ratings</h2>
      <h3>Rate Your Experience</h3>${rows(waiting.sort((a, b) => (b.refId === focus) - (a.refId === focus)).map((x) => html`<li class="row"><div class="row-body"><h4>${x.title}</h4><p class="card-meta">${x.label} with ${userName(x.otherId)}, ${dateLabel(x.at)}</p>
        <form data-form="review" data-id="${x.refId}" class="stack narrow" novalidate><div class="field"><label>Rating<select name="rating" required><option value="">Choose a rating</option>${[5, 4, 3, 2, 1].map((n) => html`<option value="${n}">${plural(n, 'star')}</option>`)}</select></label></div>
        <div class="field"><label>Review (optional)<textarea name="text" rows="2" maxlength="400"></textarea></label></div>
        <div class="actions"><button class="button button-small">Leave a Review</button>${linkButton('Report Experience', `support/dispute.html?ref=${x.refId}`, 'button-small button-quiet')}</div></form></div></li>`), 'Nothing to review', 'You can review an interaction once it is completed. Each interaction can be reviewed once.')}
      <h3>Your community rating</h3><p>${rating.count ? html`${stars(rating.average)} ${rating.average.toFixed(1)} from ${plural(rating.count, 'review')}` : 'No ratings yet'}</p>${reviewList(rating.list)}
      <h3>Reviews you wrote</h3>${reviewList(s.reviews.filter((r) => r.byId === user.id))}</section>

      <section class="block" id="verification"><h2>Verification</h2><div class="stack narrow"><p class="muted">A moderator reviews each request. Verification shows we checked some details. It does not guarantee that any food is safe.</p>
      ${verify('identity', 'Verify Identity', field('Photo of an ID card', 'document', html`<input id="f-document" name="document" type="file" accept="image/jpeg,image/png,application/pdf" required>`, idHint))}
      ${verify('phone', 'Verify Phone Number', field('Phone number', 'phone', input('phone', { type: 'tel', value: user.phone })))}
      <p>Running a food business? <a href="${url('partner/register.html')}">Business verification</a> is separate.</p></div></section>

      <section class="block" id="settings"><h2>Settings</h2><div class="stack narrow">
      ${panel('Contact details', html`<form data-form="contact" class="stack" novalidate><p class="muted">Email: ${user.email}</p>${field('Phone number', 'phone', input('phone', { type: 'tel', value: user.phone, required: false }))}<div><button class="button">Save contact details</button></div></form>`)}
      ${panel('Change password', html`<form data-form="password" class="stack" novalidate>${field('Current password', 'current', input('current', { type: 'password', attrs: { autocomplete: 'current-password' } }))}${field('New password', 'next', input('next', { type: 'password', attrs: { autocomplete: 'new-password', minlength: 8 } }), 'At least 8 characters with a letter and a number.')}<div><button class="button">Change password</button></div></form>`)}
      ${panel('Notification preferences', html`<form data-form="prefs" data-keys="claims,contributions,trades" class="stack" novalidate>${check('claims', 'Claims, reservations, collections and meals')}${check('contributions', 'Support and Kap Bucks')}${check('trades', 'Trades')}<div><button class="button">Save notifications</button></div></form>`)}
      ${panel('Privacy settings', html`<form data-form="prefs" data-keys="showLocation,showActivity" class="stack" novalidate>${check('showLocation', 'Show my location on my public profile')}${check('showActivity', 'Show my activity and impact')}<div><button class="button">Save privacy</button></div></form>`)}
      ${panel('Account preferences', html`<form data-form="account" class="stack" novalidate>${field('Default location', 'defaultLocation', select('defaultLocation', LOCATIONS, { value: user.prefs.defaultLocation || user.location }))}<div><button class="button">Save preferences</button></div></form>`)}
      ${panel('Blocked members', rows(user.blocked.map((id) => row({ title: userName(id), meta: '', actions: button('Unblock', 'unblock', id, { style: 'button-quiet' }) })), 'You have not blocked anyone'))}
      ${mode === 'local' ? panel('App data', html`<p>Listings and activity are stored in this browser, along with local accounts. Resetting restores the original sample content and removes what you added.</p><button type="button" class="button button-quiet" data-action="reset" data-confirm="Reset all app data in this browser to the original sample content? This cannot be undone.">Reset sample data</button>`) : ''}
      ${panel('Sign out', html`<button type="button" class="button" data-action="signout">Sign out</button>`)}</div></section>`;
  },
};

const done = (message) => toast(message);
page({
  protect: true,
  render: views[name],
  forms: {
    edit: async (data, form, user) => { await updateListing(user.id, form.dataset.id, Object.fromEntries(data)); done('Changes saved.'); },
    message: async (data, form, user) => await sendMessage(user.id, form.dataset.id, data.get('text')),
    redeem: async (data, form, user) => { const entry = await redeem(user.id, data.get('partner'), data.get('amount')); done(`Your food code is ${entry.voucher}. It is saved in your transaction history.`); },
    review: async (data, form, user) => { await leaveReview(user.id, form.dataset.id, data.get('rating'), data.get('text')); done('Review posted.'); },
    invite: async (data, form, user) => { await sendInvite(user.id, data.get('email')); done('Invite recorded.'); },
    profile: async (data, form, user) => {
      const file = data.get('photo');
      const values = Object.fromEntries(data);
      if (data.get('removePhoto')) values.photo = '';
      else if (file?.size) values.photo = await storePhoto(await readUpload(file, 320), 'avatars');
      else values.photo = undefined;
      await updateProfile(user.id, values);
      done('Profile saved.');
    },
    verify: async (data, form, user) => {
      const file = data.get('document');
      const info = { phone: data.get('phone'), document: file?.name || '' };
      if (form.dataset.kind === 'identity') info.documentPath = await storeDocument(file);
      await requestVerification(user.id, form.dataset.kind, info);
      done('Submitted for review.');
    },
    contact: async (data, form, user) => { await updateContact(user.id, data.get('phone')); done('Contact details saved.'); },
    password: async (data, form) => { await changePassword(data.get('current'), data.get('next')); done('Password changed.'); },
    prefs: async (data, form, user) => { await updatePrefs(user.id, Object.fromEntries(form.dataset.keys.split(',').map((k) => [k, data.has(k)]))); done('Settings saved.'); },
    account: async (data, form, user) => {
      await updateProfile(user.id, { ...user, location: data.get('defaultLocation'), photo: undefined });
      await updatePrefs(user.id, { defaultLocation: data.get('defaultLocation') });
      done('Preferences saved.');
    }
  },
  actions: {
    read: async (el, user) => await markRead(user.id, el.dataset.id),
    'read-all': async (el, user) => await markRead(user.id),
    publish: async (el, user) => await publishDraft(user.id, el.dataset.id),
    close: async (el, user) => await closeListing(user.id, el.dataset.id),
    fulfil: async (el, user) => await markFulfilled(user.id, el.dataset.id),
    'confirm-claim': async (el, user) => { await confirmClaim(user.id, el.dataset.id); done('Collection confirmed.'); },
    'cancel-claim': async (el, user) => await cancelClaim(user.id, el.dataset.id),
    accept: async (el, user) => { await respond(user.id, el.dataset.id, true); done('Trade accepted.'); },
    reject: async (el, user) => await respond(user.id, el.dataset.id, false),
    exchange: async (el, user) => await confirmExchange(user.id, el.dataset.id),
    'cancel-trade': async (el, user) => await cancelProposal(user.id, el.dataset.id),
    'confirm-reservation': async (el, user) => { await confirmCollection(user.id, el.dataset.id); done('Collection confirmed.'); },
    'cancel-reservation': async (el, user) => await cancelReservation(user.id, el.dataset.id),
    'redeem-meal': async (el, user) => { await updateMealClaim(user.id, el.dataset.id, 'redeemed'); done('Receipt confirmed.'); },
    'cancel-meal': async (el, user) => await updateMealClaim(user.id, el.dataset.id, 'cancelled'),
    'cancel-redemption': async (el, user) => { await cancelRedemption(user.id, el.dataset.id); done('Code cancelled and refunded.'); },
    'remove-card': async (el, user) => { await removeMethod(user.id, el.dataset.id); done('Card removed.'); },
    unblock: async (el, user) => await setBlocked(user.id, el.dataset.id, false),
    copy: async () => {
      const field = $('#invite-link');
      try { await navigator.clipboard.writeText(field.value); done('Link copied.'); } catch { field.select(); toast('Press Ctrl or Command and C to copy.'); }
      return false;
    },
    signout: async () => { await signOut(); window.location.assign(url('index.html')); return false; },
    reset: async () => { resetData(); await signOut(); window.location.assign(url('index.html')); return false; }
  }
}).then(() => {
  // Opening a notification marks it as read.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-open]');
    if (!link) return;
    const userId = getState().notifications.find((n) => n.id === link.dataset.open)?.userId;
    if (userId) markRead(userId, link.dataset.open);
  });
});
