// Cards, badges and small building blocks used across pages.
import { html, url } from './dom.js';
import { icon } from './icons.js';
import { img } from './images.js';
import { getState } from '../core/store.js';
import { naira, ago, plural, dateLabel } from '../core/util.js';
import { raised, remaining, statusOf } from '../domain/status.js';
import { TYPES } from '../domain/listings.js';

export const userName = (id) => getState().users.find((u) => u.id === id)?.name || 'A member';
export const listingLink = (id) => url(`listing.html?id=${id}`);

export const badge = (text) => html`<span class="badge badge-${String(text).toLowerCase().replace(/[^a-z]+/g, '-')}">${text}</span>`;

export const progress = (value, max, label) => {
  const percent = Math.min(100, Math.round((value / max) * 100));
  return html`<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-label="${label}"><span style="width:${percent}%"></span></div>`;
};

export function avatar(user, size = '') {
  const initials = user.name.split(' ').map((w) => w[0]).slice(0, 2).join('');
  return user.photo ? html`<img class="avatar ${size}" src="${user.photo}" alt="">` : html`<span class="avatar ${size}" aria-hidden="true">${initials}</span>`;
}

export const verifiedMark = (ok) => (ok ? html`<span class="verified">${icon('shield')} Verified</span>` : '');

function summary(state, listing) {
  switch (listing.type) {
    case 'request': {
      const amount = raised(state, listing.id);
      return html`${progress(amount, listing.target, `Funding for ${listing.title}`)}<p class="card-figure"><strong>${naira(amount)} raised</strong> of ${naira(listing.target)}</p>`;
    }
    case 'give': return html`<p class="card-figure"><strong>Free</strong> ${plural(remaining(state, listing), listing.unit)} left</p><p class="card-meta">${icon('clock')} Collect by ${dateLabel(listing.deadline, true)}</p>`;
    case 'barter': return html`<p class="card-figure"><strong>Wants:</strong> ${listing.wants}</p><p class="card-meta">Offering ${listing.quantity}</p>`;
    case 'deal': return html`<p class="card-figure price"><strong>${naira(listing.price)}</strong> <s><span class="sr-only">Original price </span>${naira(listing.originalPrice)}</s> <em>${Math.round((1 - listing.price / listing.originalPrice) * 100)}% less</em></p><p class="card-meta">${icon('clock')} ${remaining(state, listing)} left, reserve by ${dateLabel(listing.reserveBy, true)}</p>`;
    case 'meal': return html`<p class="card-figure"><strong>${plural(remaining(state, listing), 'meal')}</strong> ready to claim</p><p class="card-meta">Sponsored by ${userName(listing.ownerId)}</p>`;
    default: return '';
  }
}

export function card(listing) {
  const state = getState();
  const status = statusOf(state, listing);
  return html`<article class="card">
    <div class="card-media">${img(listing.images[0] || 'jollofPlate', listing.images[0]?.startsWith('data:') ? listing.title : '', '', 640)}<span class="pill">${icon('pin')} ${listing.location}</span></div>
    <div class="card-body">
      <p class="card-kicker">${TYPES[listing.type].name} ${status === 'Available' || status === 'Active' || status === 'Pending' && listing.type === 'barter' ? '' : badge(status)}</p>
      <h3><a href="${listingLink(listing.id)}">${listing.title}</a></h3>
      ${summary(state, listing)}
    </div>
  </article>`;
}

export const cardGrid = (items, emptyTitle = 'Nothing here yet', emptyBody = '') =>
  items.length ? html`<div class="grid">${items.map(card)}</div>` : empty(emptyTitle, emptyBody);

export const empty = (title, body = '', action = '') => html`<div class="empty"><h3>${title}</h3>${body ? html`<p>${body}</p>` : ''}${action}</div>`;
export const button = (label, action, id, { style = '', confirm = '' } = {}) =>
  html`<button type="button" class="button button-small ${style}" data-action="${action}" data-id="${id}" ${confirm ? html`data-confirm="${confirm}"` : ''}>${label}</button>`;
export const linkButton = (label, path, style = '') => html`<a class="button ${style}" href="${url(path)}">${label}</a>`;

export const row = ({ image, title, href, meta, status, actions = '', extra = '' }) => html`<li class="row">
  ${image ? img(image, image.startsWith('data:') ? title : '', 'row-image', 240) : ''}
  <div class="row-body"><h3>${href ? html`<a href="${href}">${title}</a>` : title}</h3><p>${meta}</p>${extra}</div>
  <div class="row-side">${status ? badge(status) : ''}<div class="actions">${actions}</div></div>
</li>`;
export const rows = (items, emptyTitle, emptyBody = '', action = '') => (items.length ? html`<ul class="rows">${items}</ul>` : empty(emptyTitle, emptyBody, action));

export const stats = (items) => html`<dl class="stats">${items.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>`;
export const timeAgo = (iso) => html`<time datetime="${iso}">${ago(iso)}</time>`;
export const stars = (n) => html`<span class="stars" role="img" aria-label="${n} out of 5 stars">${[1, 2, 3, 4, 5].map((i) => html`<span class="${i <= Math.round(n) ? 'on' : ''}">${icon('star')}</span>`)}</span>`;
export const reviewList = (reviews) => rows(reviews.map((r) => html`<li class="row"><div class="row-body">${stars(r.rating)}<p>${r.text || 'No written comment.'}</p><p class="card-meta">${userName(r.byId)}, ${timeAgo(r.createdAt)}</p></div></li>`), 'No reviews yet', 'Reviews appear after completed interactions.');
