// Listing creation with a review step before publishing.
import { page } from '../ui/page.js';
import { html, mount, $, url, param, go } from '../ui/dom.js';
import { field, input, textarea, select } from '../ui/forms.js';
import { img, readUpload, hydratePhotos, storePhotos } from '../ui/images.js';
import { checkout } from '../ui/checkout.js';
import { icon } from '../ui/icons.js';
import { linkButton } from '../ui/components.js';
import { flash, toast } from '../ui/feedback.js';
import { getState } from '../core/store.js';
import { CATEGORIES, LOCATIONS } from '../core/seed.js';
import { naira, plural, dateLabel } from '../core/util.js';
import { createListing } from '../domain/listings.js';
import { sponsor } from '../domain/meals.js';

const type = document.body.dataset.type;
let images = [];

const local = (hours) => {
  const date = new Date(Date.now() + hours * 3600000);
  date.setMinutes(0, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const defaults = { request: 'jollofPlate', give: 'riceBowl', barter: 'vegBaskets', deal: 'bakeryDisplay' };

const foodInfo = () => html`<div class="cols">
  ${field('Preparation date (optional)', 'preparedAt', input('preparedAt', { type: 'date', required: false }))}
  ${field('Use by or best before (optional)', 'useBy', input('useBy', { type: 'date', required: false }))}</div>
  ${field('Condition (optional)', 'condition', input('condition', { required: false, attrs: { placeholder: 'Cooked this morning' } }))}
  ${field('Storage conditions (optional)', 'storage', input('storage', { required: false, attrs: { placeholder: 'Refrigerated' } }))}
  ${field('Allergen information (optional)', 'allergens', input('allergens', { required: false, attrs: { placeholder: 'Wheat, egg, groundnut' } }))}`;

const extras = {
  request: () => html`${field('Funding target (₦)', 'target', input('target', { type: 'number', attrs: { min: 1000, max: 5000000, step: 1 } }))}
    ${field('Other relevant details (optional)', 'details', textarea('details', { required: false, rows: 3 }), 'For example household size or how soon help is needed. Do not include private documents.')}`,
  give: () => html`<div class="cols">${field('Quantity available', 'quantity', input('quantity', { type: 'number', attrs: { min: 1, max: 500, step: 1 } }))}
    ${field('Counted in', 'unit', select('unit', [['portion', 'Portions'], ['loaf', 'Loaves'], ['bundle', 'Bundles'], ['piece', 'Pieces'], ['pack', 'Packs']], { value: 'portion' }))}</div>
    ${field('Collection deadline', 'deadline', input('deadline', { type: 'datetime-local', value: local(24) }))}
    ${field('Pickup location and instructions', 'pickup', textarea('pickup', { rows: 2, max: 300 }))}${foodInfo()}`,
  barter: () => html`${field('Quantity available', 'quantity', input('quantity', { attrs: { placeholder: '2 litres', maxlength: 60 } }))}
    ${field('What would you like in exchange?', 'wants', input('wants', { attrs: { maxlength: 200 } }))}
    ${field('Preferred exchange details (optional)', 'details', textarea('details', { required: false, rows: 2 }), 'When and where suits you.')}${foodInfo()}`,
  deal: () => html`<div class="cols">${field('Original price (₦)', 'originalPrice', input('originalPrice', { type: 'number', attrs: { min: 1, step: 1 } }))}
    ${field('Discounted price (₦)', 'price', input('price', { type: 'number', attrs: { min: 1, step: 1 } }))}
    ${field('Quantity available', 'quantity', input('quantity', { type: 'number', attrs: { min: 1, max: 500, step: 1 } }))}</div>
    <div class="cols">${field('Reservation deadline', 'reserveBy', input('reserveBy', { type: 'datetime-local', value: local(6) }))}
    ${field('Collection deadline', 'collectBy', input('collectBy', { type: 'datetime-local', value: local(9) }))}</div>
    ${field('Collection location', 'pickup', input('pickup'))}${foodInfo()}`
};

function listingForm(user) {
  const partner = getState().partners.find((p) => p.ownerId === user.id);
  return html`${type === 'deal' && !partner ? html`<p class="notice">Selling as a business? <a href="${url('partner/register.html')}">Create a business profile</a> first so customers see your name and verification status. Individuals can list surplus food too.</p>` : ''}
  <form data-form="review" class="stack" novalidate>
    ${field('Title', 'title', input('title', { attrs: { maxlength: 90 } }))}
    ${field(type === 'request' ? 'Explain what assistance you need' : 'Description', 'description', textarea('description'))}
    <div class="cols">${field('Category', 'category', select('category', type === 'request' ? CATEGORIES.request : CATEGORIES.food))}
    ${field('Location', 'location', select('location', LOCATIONS, { value: user.location }))}</div>
    ${extras[type]()}
    ${field('Photographs (up to 3, optional)', 'photos', html`<input id="f-photos" name="photos" type="file" accept="image/*" multiple data-change="photos">`, 'Without a photo we show a general food picture.')}
    <div class="thumbs" id="previews"></div>
    <button class="button button-block">Review</button>
  </form>
  <div id="review" hidden></div>`;
}

function review(data, form) {
  const values = Object.fromEntries(data);
  delete values.photos;
  const labels = { title: 'Title', description: 'Description', category: 'Category', location: 'Location', target: 'Funding target', details: 'Details', quantity: 'Quantity', unit: 'Counted in', deadline: 'Collect by', pickup: 'Pickup', wants: 'In exchange for', originalPrice: 'Original price', price: 'Discounted price', reserveBy: 'Reserve by', collectBy: 'Collect by', preparedAt: 'Prepared', useBy: 'Use by', condition: 'Condition', storage: 'Storage', allergens: 'Allergens' };
  const show = (key, value) => (['target', 'price', 'originalPrice'].includes(key) ? naira(value) : ['deadline', 'reserveBy', 'collectBy'].includes(key) ? dateLabel(value, true) : value);
  const box = $('#review');
  mount(box, html`<h2 tabindex="-1">Review before publishing</h2>
    <div class="thumbs">${(images.length ? images : [defaults[type]]).map((s) => img(s, 'Listing photo'))}</div>
    <dl class="summary">${Object.entries(values).filter(([, v]) => v).map(([k, v]) => html`<div><dt>${labels[k] || k}</dt><dd>${show(k, v)}</dd></div>`)}</dl>
    <form data-form="publish" class="stack" novalidate>
      <label class="check"><input type="checkbox" name="agree" required> <span>${type === 'request' ? 'The details of this request are true.' : 'This food is safe to share and the details are accurate.'}</span></label>
      <div class="actions"><button type="button" class="button button-quiet" data-action="back">Back to edit</button>
      ${type === 'request' ? html`<button class="button button-quiet" value="draft">Save as pending</button>` : ''}<button class="button" value="publish">Publish</button></div>
    </form>`);
  form.hidden = true;
  box.hidden = false;
  hydratePhotos(box);
  $('h2', box).focus();
  box.values = values;
}

function sponsorPage(user) {
  const state = getState();
  const selected = state.options.find((o) => o.id === param('option'));
  if (!selected) {
    return html`<h2>Choose a meal to sponsor</h2><div class="grid">${state.options.map((o) => html`<article class="card"><div class="card-media">${img(o.image)}</div><div class="card-body"><h3><a href="?option=${o.id}">${o.title}</a></h3><p class="card-meta">${state.partners.find((p) => p.id === o.partnerId).name}</p><p class="card-figure"><strong>${naira(o.price)}</strong> per meal</p></div></article>`)}</div>`;
  }
  const partner = state.partners.find((p) => p.id === selected.partnerId);
  setTimeout(() => checkout($('#sponsor-flow'), {
    userId: user.id, presets: [1, 3, 5, 10], initial: 1, min: 1, max: 100,
    amountLabel: 'How many meals?', customLabel: 'Number of meals',
    formatPreset: (n) => `${plural(n, 'meal')}, ${naira(n * selected.price)}`,
    extra: html`<div class="field"><label for="f-message">Message to recipients (optional)</label><input id="f-message" name="message" maxlength="160"></div>`,
    summarise: ({ amount }) => [['Meal', selected.title], ['Partner', partner.name], ['Meals', amount], ['Total', naira(amount * selected.price)]],
    confirm: ({ amount, method, fields }) => sponsor(user.id, { optionId: selected.id, quantity: amount, method, message: fields.message }),
    done: (listing) => html`${icon('check')}<h2 tabindex="-1">Thank you for sponsoring</h2><p>${plural(listing.quantity, 'meal')} at ${partner.name} ${listing.quantity === 1 ? 'is' : 'are'} now ready to claim.</p><div class="actions">${linkButton('View meal', `listing.html?id=${listing.id}`)}${linkButton('Sponsorship history', 'app/meals.html', 'button-quiet')}</div>`,
    confirmLabel: 'Sponsor a Meal'
  }), 0);
  return html`<p><a href="${url('create/sponsor.html')}">Choose a different meal</a></p><h2>${selected.title}</h2><p class="muted">${partner.name}, ${naira(selected.price)} per meal. Unclaimed meals can be cancelled and refunded as Kap Bucks.</p><div id="sponsor-flow" class="panel panel-raised"></div>`;
}

page({
  protect: true,
  render: type === 'meal' ? sponsorPage : type ? listingForm : null,
  changes: {
    photos: async (element) => {
      const files = [...element.files].slice(0, 3);
      try {
        images = await Promise.all(files.map((f) => readUpload(f)));
      } catch (error) {
        element.value = '';
        images = [];
        toast(error.message, 'error');
      }
      mount('#previews', html`${images.map((s, i) => html`<img src="${s}" alt="Selected photo ${i + 1}">`)}`);
      return false;
    }
  },
  forms: {
    review: (data, form) => { review(data, form); return false; },
    publish: async (data, form, user, submitter) => {
      const values = { ...$('#review').values, images: images.length ? await storePhotos(images) : [defaults[type]] };
      const listing = await createListing(user.id, type, values, submitter?.value === 'draft');
      flash(submitter?.value === 'draft' ? 'Saved as pending.' : 'Published.');
      go(`listing.html?id=${listing.id}`);
      return false;
    }
  },
  actions: {
    back: () => { $('#review').hidden = true; $('form[data-form="review"]').hidden = false; return false; }
  }
});
