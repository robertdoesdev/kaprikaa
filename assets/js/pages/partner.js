// Business profile, verification, deals, reservations and food recovery impact.
import { page } from '../ui/page.js';
import { html } from '../ui/dom.js';
import { empty, stats, rows, row, badge, button, linkButton, userName, listingLink } from '../ui/components.js';
import { field, input, textarea, select } from '../ui/forms.js';
import { toast } from '../ui/feedback.js';
import { readUpload, storePhoto, storeDocument } from '../ui/images.js';
import { getState } from '../core/store.js';
import { naira, dateLabel, plural } from '../core/util.js';
import { LOCATIONS } from '../core/seed.js';
import { closeListing } from '../domain/listings.js';
import { savePartner, submitBusiness } from '../domain/safety.js';
import { markReady, confirmCollection, cancelReservation } from '../domain/freshfinds.js';
import { acceptCode } from '../domain/wallet.js';
import { partnerImpact } from '../domain/impact.js';
import { remaining, statusOf } from '../domain/status.js';

const name = document.body.dataset.page;
const LABELS = { none: 'Not submitted', review: 'Under Review', verified: 'Verified', failed: 'Verification Failed' };
const dealsOf = (userId) => getState().listings.filter((l) => l.type === 'deal' && l.ownerId === userId);
const reservationsOf = (userId) => {
  const s = getState();
  const deals = new Map(dealsOf(userId).map((d) => [d.id, d]));
  return s.reservations.filter((r) => deals.has(r.listingId)).map((r) => ({ ...r, deal: deals.get(r.listingId) })).reverse();
};

const dealRows = (deals, manage) => rows(deals.map((d) => {
  const s = getState();
  return row({
    image: d.images[0], title: d.title, href: listingLink(d.id), status: statusOf(s, d),
    meta: `${naira(d.price)} (was ${naira(d.originalPrice)}). ${remaining(s, d)} of ${d.quantity} left. Collect by ${dateLabel(d.collectBy, true)}`,
    actions: manage && !d.closed ? button('Mark sold out', 'close', d.id, { style: 'button-quiet', confirm: 'Stop taking reservations for this deal? Existing reservations stay.' }) : ''
  });
}), 'No deals here');

const open = (d) => !d.closed && !d.hidden && new Date(d.collectBy) > new Date();

const views = {
  index(user) {
    const s = getState();
    const partner = s.partners.find((p) => p.ownerId === user.id);
    const i = partnerImpact(s, user.id);
    const meals = s.listings.filter((l) => l.type === 'meal' && partner && l.partnerId === partner.id);
    return html`${partner ? html`<h2>${partner.name}</h2><p>Verification status: ${badge(LABELS[partner.status])}</p>` : html`<div class="notice"><h2>Set up your business</h2><p>Add your business details so customers know who they are buying from. Individuals can list surplus food without one.</p>${linkButton('Create business profile', 'partner/register.html')}</div>`}
      ${stats([['Surplus food listed', i.listed], ['Reservations', i.reservations], ['Confirmed collections', i.collections], ['Food recovered', i.recovered]])}
      <div class="actions">${linkButton('Create surplus deal', 'create/deal.html')}${linkButton('View reservations', 'partner/reservations.html', 'button-quiet')}</div>
      <section class="block"><h2>Active deals</h2>${dealRows(dealsOf(user.id).filter(open), true)}</section>
      ${meals.length ? html`<section class="block"><h2>Sponsored meals to serve</h2>${rows(meals.map((l) => row({ title: l.title, meta: `${plural(l.quantity, 'meal')} sponsored. Codes: ${s.mealClaims.filter((m) => m.listingId === l.id && m.status === 'claimed').map((m) => m.code).join(', ') || 'none waiting'}`, status: statusOf(s, l) })), '')}</section>` : ''}`;
  },
  register(user) {
    const partner = getState().partners.find((p) => p.ownerId === user.id) || { kind: '', location: user.location, status: 'none', documents: [], email: user.email, phone: user.phone };
    return html`<p>Verification status: ${badge(LABELS[partner.status])}</p><p class="muted">Business verification is separate from your identity check. It does not guarantee food safety.</p>
      <form data-form="business" class="stack narrow" novalidate>
      ${field('Business name', 'name', input('name', { value: partner.name || '' }))}
      ${field('Business type', 'kind', select('kind', ['Restaurant', 'Bakery', 'Food vendor', 'Grocer', 'Caterer', 'Home kitchen'], { value: partner.kind }))}
      ${field('Business description', 'about', textarea('about', { value: partner.about || '', rows: 3, max: 500 }))}
      ${field('Business address', 'address', input('address', { value: partner.address || '' }))}
      ${field('Location', 'location', select('location', LOCATIONS, { value: partner.location }))}
      <div class="cols">${field('Phone number', 'phone', input('phone', { type: 'tel', value: partner.phone || '' }))}${field('Email', 'email', input('email', { type: 'email', value: partner.email || '' }))}</div>
      ${field('Business photograph (optional)', 'photo', html`<input id="f-photo" name="photo" type="file" accept="image/*">`)}
      ${field('Supporting documents', 'documents', html`<input id="f-documents" name="documents" type="file" accept=".pdf,image/*" multiple>`, 'Registration or permit. Only file names are recorded in this version.')}
      ${partner.documents.length ? html`<p>On file: ${partner.documents.map((d) => d.name).join(', ')}</p>` : ''}
      <div><button class="button">Save business profile</button></div></form>
      ${partner.id && ['none', 'failed'].includes(partner.status) ? html`<section class="block"><button type="button" class="button" data-action="submit-business">Verify Business</button></section>` : ''}`;
  },
  deals(user) {
    const all = dealsOf(user.id);
    return html`<div class="actions">${linkButton('Create surplus deal', 'create/deal.html')}</div><section class="block"><h2>Active deals</h2>${dealRows(all.filter(open), true)}</section><section class="block"><h2>Closed and past deals</h2>${dealRows(all.filter((d) => !open(d)), false)}</section>`;
  },
  reservations(user) {
    const s = getState();
    const mine = new Set(s.partners.filter((p) => p.ownerId === user.id).map((p) => p.id));
    const codes = s.transactions.filter((t) => t.source === 'redemption' && t.voucher && !t.cancelled && mine.has(t.refId)).reverse();
    return html`<h2>Deal reservations</h2>${rows(reservationsOf(user.id).map((r) => row({
      title: `${userName(r.userId)}: ${plural(r.quantity, 'pack')} of ${r.deal.title}`, status: r.status === 'reserved' && r.ready ? 'Ready for collection' : r.status.replace(/^./, (c) => c.toUpperCase()),
      meta: `Code ${r.code}. ${naira(r.quantity * r.unitPrice)}, ${r.payment === 'kapbucks' ? 'paid with Kap Bucks' : 'collect payment at the counter'}`,
      actions: r.status === 'reserved' ? html`${r.ready ? '' : button('Ready to collect', 'ready', r.id, { style: 'button-quiet' })}${button('Confirm Collection', 'collect', r.id, { confirm: `Confirm code ${r.code} was collected?` })}${button('Cancel', 'cancel', r.id, { style: 'button-quiet', confirm: 'Cancel this reservation? Kap Bucks payments are refunded.' })}` : ''
    })), 'No reservations yet', 'Reservations on your deals will appear here.')}
      <section class="block"><h2>Kap Bucks food codes</h2>${rows(codes.map((t) => row({ title: `Code ${t.voucher}: ${naira(-t.amount)}`, meta: `${userName(t.userId)}, ${dateLabel(t.createdAt, true)}`, status: t.used ? 'Redeemed' : 'Open', actions: t.used ? '' : button('Accept code', 'accept-code', t.id, { confirm: `Accept code ${t.voucher} and serve ${naira(-t.amount)} of food?` }) })), 'No food codes yet')}</section>`;
  },
  history(user) {
    const past = reservationsOf(user.id).filter((r) => r.status !== 'reserved');
    return html`<h2>Deal history</h2>${dealRows(dealsOf(user.id), false)}<section class="block"><h2>Completed and cancelled reservations</h2>${rows(past.map((r) => row({ title: `${r.deal.title}, ${plural(r.quantity, 'pack')}`, meta: `${userName(r.userId)}, ${dateLabel(r.completedAt || r.createdAt)}`, status: r.status.replace(/^./, (c) => c.toUpperCase()) })), 'No history yet')}</section>`;
  },
  impact(user) {
    const i = partnerImpact(getState(), user.id);
    if (!i.listed) return empty('No impact to show yet', 'List surplus food and confirm collections to build your record.');
    return html`${stats([['Surplus food listed', i.listed], ['Reservations', i.reservations], ['Confirmed collections', i.collections], ['Quantity recovered', i.recovered], ['Completed deals', i.completedDeals], ['Sales recovered', naira(i.revenue)]])}<p class="muted">Only confirmed collections count as food recovered.</p>`;
  }
};

page({
  protect: true,
  render: views[name],
  forms: {
    business: async (data, form, user) => {
      const photo = data.get('photo');
      const values = Object.fromEntries(data);
      values.image = photo?.size ? await storePhoto(await readUpload(photo), 'listing-images') : '';
      values.documents = await Promise.all(data.getAll('documents').filter((f) => f.size).map(async (f) => ({ name: f.name, size: f.size, path: await storeDocument(f) })));
      await savePartner(user.id, values);
      toast('Business profile saved.');
    }
  },
  actions: {
    'submit-business': async (el, user) => { await submitBusiness(user.id); toast('Submitted for review.'); },
    close: async (el, user) => await closeListing(user.id, el.dataset.id),
    ready: async (el, user) => await markReady(user.id, el.dataset.id),
    collect: async (el, user) => { await confirmCollection(user.id, el.dataset.id); toast('Collection confirmed.'); },
    cancel: async (el, user) => await cancelReservation(user.id, el.dataset.id),
    'accept-code': async (el, user) => { await acceptCode(user.id, el.dataset.id); toast('Code accepted.'); }
  }
});
