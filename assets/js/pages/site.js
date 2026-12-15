// Home, discovery, feature and partner pages.
import { page } from '../ui/page.js';
import { html, mount, $, $$, url, param } from '../ui/dom.js';
import { card, cardGrid, empty, stats, avatar, verifiedMark, rows, row, stars, reviewList, button, linkButton, userName, timeAgo, listingLink } from '../ui/components.js';
import { img, hydratePhotos } from '../ui/images.js';
import { icon } from '../ui/icons.js';
import { getState } from '../core/store.js';
import { currentUser } from '../core/auth.js';
import { naira, dateLabel, plural } from '../core/util.js';
import { search, TYPES } from '../domain/listings.js';
import { CATEGORIES, LOCATIONS } from '../core/seed.js';
import { ratingFor } from '../domain/reviews.js';
import { impactFor, achievementsFor, eventsFor } from '../domain/impact.js';
import { setBlocked } from '../domain/safety.js';
import { FEATURES } from '../ui/shell.js';
import { toast } from '../ui/feedback.js';
import { statusOf } from '../domain/status.js';

const name = document.body.dataset.page;
const viewerId = () => currentUser()?.id || '';

// Search with filters that are kept in the address bar, so results can be shared.
function discovery(fixedType) {
  const holder = $('#discovery');
  if (!holder) return;
  const read = () => ({
    q: param('q'), type: fixedType || param('type'), category: param('category'), location: param('location'),
    sort: param('sort') || 'recent', availability: param('availability') || 'open'
  });
  let filters = read();
  const categories = fixedType === 'request' ? CATEGORIES.request : fixedType ? CATEGORIES.food : [...new Set([...CATEGORIES.request, ...CATEGORIES.food])];
  const sorts = [['recent', 'Most recent'], ['relevant', 'Most relevant'], ['ending', 'Ending soonest']];
  if (fixedType === 'deal' || fixedType === 'meal') sorts.push(['price-low', 'Price: low to high'], ['price-high', 'Price: high to low']);
  if (fixedType && fixedType !== 'request' && fixedType !== 'barter') sorts.push(['available', 'Most available']);
  const select = (key, label, options) => html`<div><label for="filter-${key}">${label}</label><select id="filter-${key}" name="${key}">${options.map(([v, l]) => html`<option value="${v}" ${filters[key] === v ? html`selected` : ''}>${l}</option>`)}</select></div>`;

  mount(holder, html`
    <form role="search" class="discovery-form">
      <div class="searchbar"><label class="sr-only" for="filter-q">Search</label><input id="filter-q" name="q" type="search" placeholder="Search jollof rice, bread, Yaba" value="${filters.q}"><button class="button">Search</button></div>
      <div class="chips" role="group" aria-label="Categories">${['', ...categories].map((c) => html`<button type="button" class="chip" data-category="${c}" aria-pressed="${filters.category === c}">${c || 'All categories'}</button>`)}</div>
      <div class="filters">
        ${fixedType ? '' : select('type', 'Listing type', [['', 'Everything'], ...Object.entries(TYPES).map(([k, t]) => [k, t.name])])}
        ${select('location', 'Location', [['', 'All locations'], ...LOCATIONS.map((l) => [l, l])])}
        ${select('sort', 'Sort by', sorts)}
        ${select('availability', 'Show', [['open', 'Available now'], ['all', 'Include closed']])}
      </div>
    </form>
    <div class="results-bar"><p id="result-count" role="status"></p><button type="button" class="link-button" id="clear-filters">Clear filters</button></div>
    <div id="results"></div>`);

  const form = $('form', holder);
  const update = () => {
    const query = new URLSearchParams(Object.entries(filters).filter(([k, v]) => v && !(k === 'type' && fixedType) && !(k === 'sort' && v === 'recent') && !(k === 'availability' && v === 'open')));
    window.history.replaceState(null, '', query.size ? `?${query}` : window.location.pathname);
    const results = search({ ...filters, viewerId: viewerId() });
    $('#result-count').textContent = plural(results.length, 'result');
    mount('#results', results.length ? cardGrid(results) : empty('No matches', 'Try a different word, another location, or clear your filters.'));
  };
  form.addEventListener('input', () => { Object.assign(filters, Object.fromEntries(new FormData(form))); update(); });
  form.addEventListener('submit', (event) => { event.preventDefault(); update(); });
  form.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-category]');
    if (!chip) return;
    filters.category = chip.dataset.category;
    form.querySelectorAll('[data-category]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    update();
  });
  $('#clear-filters').addEventListener('click', () => {
    filters = { q: '', type: fixedType || '', category: '', location: '', sort: 'recent', availability: 'open' };
    form.querySelectorAll('input, select').forEach((el) => { el.value = filters[el.name]; });
    form.querySelectorAll('[data-category]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.category === '')));
    update();
  });
  update();
}

// Public landing page. Visitors see a short selection; details need an account.
function home(user) {
  for (const el of $$('[data-guest]')) el.hidden = Boolean(user);
  for (const el of $$('[data-member]:not(a)')) el.hidden = !user;
  if (user) for (const link of $$('a[data-member]')) link.href = url(link.dataset.member);
  const pick = (type, n = 1) => search({ type, availability: 'open', sort: 'relevant', viewerId: viewerId() }).slice(0, n);
  const items = [...pick('request'), ...pick('deal'), ...pick('give'), ...pick('meal'), ...pick('barter'), ...pick('give', 2).slice(1)];
  mount('#home-preview', cardGrid(items, 'Nothing open right now', 'Check back soon.'));
  hydratePhotos();
  marquee();
  demoVideo();
}

// Ten photos travel along an arch. Each tile moves sideways at a steady speed and
// is placed on the curve from its distance to the centre: it rises toward the
// middle and tilts outward at the sides. Positions wrap around the loop length,
// so a tile leaving one side re-enters from the other with no jump.
const MARQUEE = ['jollofPlate', 'packing', 'vegStall', 'meatPie', 'sharing', 'egusi', 'bakeryDisplay', 'friends', 'plantain', 'shawarma'];
function marquee() {
  const stage = $('#marquee');
  const track = $('#marquee-track');
  if (!stage || !track) return;
  track.innerHTML = MARQUEE.map((key) => `<div class="marquee-item">${String(img(key, undefined, '', 600)).replace('loading="lazy"', 'loading="eager"')}</div>`).join('');
  const tiles = [...track.children];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pitch = 0, radius = 0, drop = 0, loop = 0, offset = 0, last = 0, running = true, speed = 0;

  const measure = () => {
    const width = tiles[0].offsetWidth;
    pitch = width * 1.08;
    loop = pitch * tiles.length;
    radius = Math.max(stage.clientWidth / 2, pitch * 1.6);
    drop = width * 0.5;
    speed = stage.clientWidth < 600 ? 32 : 42;
  };
  const place = () => {
    tiles.forEach((tile, i) => {
      let dx = i * pitch - offset;
      dx = ((dx % loop) + loop * 1.5) % loop - loop / 2;
      const k = dx / radius;
      const lift = Math.min(k * k, 2.2) * drop;
      const angle = Math.max(-18, Math.min(18, k * 9));
      tile.style.transform = `translate3d(${dx}px, ${lift}px, 0) rotate(${angle}deg)`;
    });
  };
  const frame = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    offset = (offset + speed * dt) % loop;
    place();
    requestAnimationFrame(frame);
  };
  measure(); place();
  addEventListener('resize', () => { measure(); place(); });
  if (reduce) return;
  // Pause while off screen or in a background tab.
  let visible = true;
  const sync = () => { const go = visible && !document.hidden; if (go && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); } else if (!go) running = false; };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(stage);
  document.addEventListener('visibilitychange', sync);
  last = performance.now(); requestAnimationFrame(frame);
}

function demoVideo() {
  const video = $('#demo-video');
  if (!video) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { video.removeAttribute('autoplay'); video.pause(); return; }
  video.play?.().catch(() => {});
}

function featurePage() {
  discovery(document.body.dataset.type);
  const partners = $('#sponsor-options');
  if (partners) {
    const state = getState();
    mount(partners, html`<div class="grid">${state.options.map((o) => html`<article class="card"><div class="card-media">${img(o.image)}</div><div class="card-body"><h3>${o.title}</h3><p class="card-meta">${state.partners.find((p) => p.id === o.partnerId).name}</p><p class="card-figure"><strong>${naira(o.price)}</strong> per meal</p><p>${o.description}</p>${linkButton('Sponsor a Meal', `create/sponsor.html?option=${o.id}`, 'button-small')}</div></article>`)}</div>`);
    hydratePhotos(partners);
  }
}

function partnersList() {
  const q = param('q').toLowerCase();
  const location = param('location');
  const list = getState().partners.filter((p) => p.status !== 'failed' && (!location || p.location === location) && `${p.name} ${p.kind} ${p.about}`.toLowerCase().includes(q));
  return html`
    <form class="searchbar" method="get" role="search"><label class="sr-only" for="q">Search food partners</label><input id="q" name="q" type="search" placeholder="Search bakery, grill, market" value="${param('q')}">
    <label class="sr-only" for="location">Location</label><select id="location" name="location"><option value="">All locations</option>${LOCATIONS.map((l) => html`<option ${l === location ? html`selected` : ''}>${l}</option>`)}</select><button class="button">Search</button></form>
    <p>${plural(list.length, 'partner')} ${q || location ? html`<a href="${url('partners.html')}">Clear filters</a>` : ''}</p>
    ${list.length ? html`<div class="grid">${list.map((p) => html`<article class="card"><div class="card-media">${img(p.image, p.image.startsWith('data:') ? p.name : '')}<span class="pill">${icon('pin')} ${p.location}</span></div><div class="card-body"><p class="card-kicker">${p.kind}</p><h3><a href="${url(`partner-profile.html?id=${p.id}`)}">${p.name}</a></h3><p>${p.about}</p>${verifiedMark(p.status === 'verified')}</div></article>`)}</div>` : empty('No partners match', 'Try another search.')}`;
}

function partnerProfile() {
  const state = getState();
  const partner = state.partners.find((p) => p.id === param('id'));
  if (!partner) return empty('Partner not found', '', linkButton('See all partners', 'partners.html'));
  document.title = `${partner.name} | KAPRIKA`;
  const deals = search({ type: 'deal', viewerId: viewerId() }).filter((d) => d.ownerId === partner.ownerId);
  const options = state.options.filter((o) => o.partnerId === partner.id);
  return html`<div class="split">${img(partner.image, partner.image.startsWith('data:') ? partner.name : '')}<div><p class="eyebrow">${partner.kind}</p><h1>${partner.name}</h1>${verifiedMark(partner.status === 'verified')}<p>${partner.about}</p><p>${icon('pin')} ${partner.address}</p><p class="hint">Verification confirms business details we were given. It is not a food safety guarantee.</p>
    <div class="actions">${partner.status === 'verified' ? linkButton('Redeem Kap Bucks here', `app/redeem.html?partner=${partner.id}`) : ''}${linkButton('Report this business', `support/report.html?kind=user&target=${partner.ownerId}`, 'button-quiet')}</div></div></div>
    <section class="block"><h2>FreshFinds deals</h2>${cardGrid(deals, 'No open deals right now')}</section>
    ${options.length ? html`<section class="block"><h2>Meals you can sponsor</h2>${rows(options.map((o) => row({ image: o.image, title: o.title, meta: `${naira(o.price)} per meal`, actions: linkButton('Sponsor a Meal', `create/sponsor.html?option=${o.id}`, 'button-small') })), '')}</section>` : ''}`;
}

function member(viewer) {
  const state = getState();
  const person = state.users.find((u) => u.id === param('id'));
  if (!person || person.suspended) return empty('Member not found', '', linkButton('Explore food', 'explore.html'));
  document.title = `${person.name} | KAPRIKA`;
  const own = viewer?.id === person.id;
  const blocked = viewer?.blocked.includes(person.id);
  const rating = ratingFor(person.id);
  const i = impactFor(state, person.id);
  const listings = state.listings.filter((l) => l.ownerId === person.id && !l.hidden && !l.held);
  return html`
    <div class="person">${avatar(person, 'large')}<div><h1>${person.name}</h1><p class="muted">@${person.username}${person.prefs.showLocation ? `, ${person.location}` : ''}. Joined ${dateLabel(person.joinedAt)}</p>
      ${verifiedMark(person.verification.identity === 'verified') || html`<span class="muted">Identity not verified</span>`}</div></div>
    <p>${person.bio}</p>
    <p>${rating.count ? html`${stars(rating.average)} ${rating.average.toFixed(1)} Community Rating from ${plural(rating.count, 'review')}` : 'No reviews yet'}</p>
    <div class="actions">${own ? linkButton('Edit profile', 'app/profile.html') : html`
      ${viewer ? button(blocked ? 'Unblock user' : 'Block User', 'block', person.id, { style: 'button-quiet', confirm: blocked ? '' : `Block ${person.name}? You will not see each other's listings or be able to interact.` }) : ''}
      ${linkButton('Report User', `support/report.html?kind=user&target=${person.id}`, 'button-quiet button-small')}`}</div>
    ${person.prefs.showActivity || own ? html`<section class="block"><h2>Impact summary</h2>${stats([['Food Shared', i.foodShared], ['Food Rescued', i.foodRescued], ['Meals Sponsored', i.mealsSponsored], ['Trades Completed', i.tradesCompleted], ['Contributions', i.contributionCount]])}
      <p>${achievementsFor(state, person.id).filter((a) => a.earned).map((a) => html`<span class="badge">${a.title}</span> `)}</p>
      <h3>Sharing and contribution activity</h3>${rows(eventsFor(state, person.id).filter((e) => ['share', 'contribute', 'sponsor', 'trade'].includes(e.kind)).slice(0, 8).map((e) => html`<li class="row"><div class="row-body"><p>${e.label}</p><p class="card-meta">${timeAgo(e.at)}</p></div></li>`), 'No completed activity yet')}</section>` : html`<p class="notice">This member keeps their activity private.</p>`}
    <section class="block"><h2>Public listings</h2>${blocked ? empty('You blocked this member') : cardGrid(listings.filter((l) => statusOf(state, l) !== 'Cancelled'), 'No public listings')}</section>
    <section class="block"><h2>Reviews</h2>${reviewList(rating.list)}</section>`;
}

const dynamic = { partners: partnersList, 'partner-profile': partnerProfile, member };

page({
  render: dynamic[name],
  actions: {
    block: async (el, user) => {
      const blocked = !user.blocked.includes(el.dataset.id);
      await setBlocked(user.id, el.dataset.id, blocked);
      toast(blocked ? 'Member blocked.' : 'Member unblocked.');
    }
  }
}).then((open) => {
  if (open === false) return;
  if (name === 'home') home(currentUser());
  if (name === 'explore') discovery('');
  if (name === 'feature') featurePage();
  const list = $('#feature-list');
  if (list) mount(list, html`${FEATURES.map((f) => html`<li><a href="${url(f.page)}">${f.name}</a>: ${f.blurb}</li>`)}`);
});
