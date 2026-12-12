// Shared header, footer and section navigation.
import { html, url, mount, esc, raw, $, $$ } from './dom.js';
import { SOCIAL } from '../core/social.js';
import { icon } from './icons.js';
import { signOut } from '../core/auth.js';
import { unreadCount } from '../domain/users.js';

export const FEATURES = [
  { key: 'request', name: 'GiveAMeal', page: 'features/giveameal.html', icon: 'heart', blurb: 'Raise or give food support' },
  { key: 'give', name: 'FoodGive', page: 'features/foodgive.html', icon: 'gift', blurb: 'Share food for free' },
  { key: 'barter', name: 'FoodBarter', page: 'features/foodbarter.html', icon: 'swap', blurb: 'Exchange food without cash' },
  { key: 'deal', name: 'FreshFinds', page: 'features/freshfinds.html', icon: 'leaf', blurb: 'Rescue surplus food for less' },
  { key: 'meal', name: 'MealOnMe', page: 'features/mealonme.html', icon: 'bowl', blurb: 'Sponsor or claim a meal' }
];

const logo = () => html`<a class="logo" href="${url('index.html')}"><img src="${url('assets/icons/logo.svg')}" alt="" width="32" height="32"><span>KAPRIKA</span></a>`;
const links = (items) => items.map(([label, path]) => html`<li><a href="${url(path)}">${label}</a></li>`);

const publicLinks = [['About KAPRIKA', 'about.html'], ['How it works', 'how-it-works.html'], ['Trust and safety', 'trust-safety.html'], ['Contact support', 'support/contact.html']];
const moreLinks = [['How it works', 'how-it-works.html'], ['About KAPRIKA', 'about.html'], ['Food partners', 'partners.html'], ['Trust and safety', 'trust-safety.html'], ['Help centre', 'support/index.html']];

function accountLinks(user) {
  const items = [['Dashboard', 'app/dashboard.html'], ['My campaigns', 'app/campaigns.html'], ['My listings', 'app/listings.html'], ['Kap Bucks', 'app/wallet.html'], ['Impact', 'app/impact.html'], ['Profile', 'app/profile.html'], ['Settings', 'app/settings.html'], ['Business', 'partner/index.html']];
  if (user.isAdmin) items.push(['Moderation', 'admin/index.html']);
  return items;
}

// Visitors only see the entry points: sign up and sign in.
function guestHeader() {
  return html`
  <a class="skip" href="#main">Skip to content</a>
  <div class="header-inner">
    <nav class="header-left" aria-label="About">
      <a class="header-link" href="${url('how-it-works.html')}">How it works</a>
      <a class="header-link" href="${url('about.html')}">About</a>
    </nav>
    ${logo()}
    <div class="header-right">
      <a class="header-link sign-in" href="${url('login.html')}">Sign in</a>
      <a class="button header-cta" href="${url('signup.html')}">Get Started</a>
      <button type="button" class="icon-button nav-toggle" aria-expanded="false" aria-controls="drawer" aria-label="Open menu">${icon('menu')}</button>
    </div>
  </div>
  <div class="drawer" id="drawer" hidden>
    <nav aria-label="Mobile">
      <div class="drawer-actions"><a class="button button-block" href="${url('signup.html')}">Get Started</a><a class="button button-outline button-block" href="${url('login.html')}">Sign in</a></div>
      <ul class="drawer-list">${links(publicLinks)}</ul>
    </nav>
  </div>`;
}

function header(user) {
  if (!user) return guestHeader();
  const unread = unreadCount(user.id);
  return html`
  <a class="skip" href="#main">Skip to content</a>
  <div class="header-inner">
    <nav class="header-left" aria-label="Discover">
      <a class="header-link" href="${url('explore.html')}">${icon('search')}<span>Search</span></a>
      <details class="menu"><summary>Explore ${icon('chevron')}</summary>
        <div class="menu-panel menu-features">${FEATURES.map((f) => html`<a href="${url(f.page)}">${icon(f.icon)}<span><strong>${f.name}</strong><small>${f.blurb}</small></span></a>`)}</div>
      </details>
      <details class="menu"><summary>About ${icon('chevron')}</summary><ul class="menu-panel">${links(moreLinks)}</ul></details>
    </nav>
    ${logo()}
    <div class="header-right">
      <a class="icon-button" href="${url('app/notifications.html')}" aria-label="Notifications, ${unread} unread">${icon('bell')}${unread ? html`<span class="count">${unread}</span>` : ''}</a>
      <details class="menu menu-end"><summary class="account-summary">${icon('user')}<span>${user.name.split(' ')[0]}</span>${icon('chevron')}</summary>
        <ul class="menu-panel">${links(accountLinks(user))}<li><button type="button" data-signout>Sign out</button></li></ul></details>
      <a class="button button-outline header-cta" href="${url('create/index.html')}">Start sharing</a>
      <button type="button" class="icon-button nav-toggle" aria-expanded="false" aria-controls="drawer" aria-label="Open menu">${icon('menu')}</button>
    </div>
  </div>
  <div class="drawer" id="drawer" hidden>
    <nav aria-label="Mobile">
      <div class="drawer-actions"><a class="button button-block" href="${url('create/index.html')}">Start sharing</a></div>
      <ul class="drawer-list">
        <li><a href="${url('explore.html')}">Search</a></li>
        <li><a href="${url('app/dashboard.html')}">Dashboard</a></li>
        <li><a href="${url('app/wallet.html')}">Kap Bucks</a></li>
        <li><a href="${url('app/notifications.html')}">Notifications${unread ? ` (${unread})` : ''}</a></li>
      </ul>
      <details class="drawer-group"><summary>Explore ${icon('chevron')}</summary><ul>${links(FEATURES.map((f) => [f.name, f.page]))}</ul></details>
      <details class="drawer-group"><summary>My account ${icon('chevron')}</summary><ul>${links([['My campaigns', 'app/campaigns.html'], ['My listings', 'app/listings.html'], ['Impact', 'app/impact.html'], ['Profile', 'app/profile.html'], ['Settings', 'app/settings.html'], ['Business', 'partner/index.html'], ...(user.isAdmin ? [['Moderation', 'admin/index.html']] : [])])}</ul></details>
      <details class="drawer-group"><summary>About KAPRIKA ${icon('chevron')}</summary><ul>${links(moreLinks)}</ul></details>
      <button type="button" class="drawer-signout" data-signout>Sign out</button>
    </nav>
  </div>`;
}

function socialLinks() {
  const items = SOCIAL.map((s) => {
    const svg = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${s.path}"/></svg>`;
    return s.url
      ? `<li><a href="${esc(s.url)}" rel="noopener noreferrer" target="_blank" aria-label="KAPRIKA on ${s.name}">${svg}</a></li>`
      : `<li><span class="social-off" title="${s.name} profile coming soon" role="img" aria-label="${s.name} profile coming soon">${svg}</span></li>`;
  });
  return raw(`<ul class="social">${items.join('')}</ul>`);
}

function footer() {
  return html`
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-brand">${logo()}<p>Share the Goodness.</p>${socialLinks()}</div>
      <nav aria-label="Discover"><h2>Discover</h2><ul>${links([...FEATURES.map((f) => [f.name, f.page]), ['Search', 'explore.html']])}</ul></nav>
      <nav aria-label="Take part"><h2>Take part</h2><ul>${links([['Request Support', 'create/request.html'], ['Give Food', 'create/food.html'], ['Offer a Trade', 'create/barter.html'], ['Sponsor a Meal', 'create/sponsor.html'], ['Sell surplus food', 'create/deal.html'], ['Invite friends', 'app/invite.html']])}</ul></nav>
      <nav aria-label="KAPRIKA"><h2>KAPRIKA</h2><ul>${links([['About', 'about.html'], ['How it works', 'how-it-works.html'], ['Kap Bucks', 'features/kap-bucks.html'], ['Food partners', 'partners.html']])}</ul></nav>
      <nav aria-label="Support"><h2>Support</h2><ul>${links([['Help centre', 'support/index.html'], ['Contact support', 'support/contact.html'], ['Report a problem', 'support/report.html'], ['Report a dispute', 'support/dispute.html'], ['Food safety', 'support/food-safety.html'], ['Trust and safety', 'trust-safety.html']])}</ul></nav>
    </div>
    <div class="footer-legal"><p>\u00A9 ${new Date().getFullYear()} KAPRIKA</p><ul class="legal-links">${links([['Terms', 'support/terms.html'], ['Privacy', 'support/privacy.html']])}</ul></div>
  </div>`;
}

const SECTIONS = {
  app: [['Dashboard', 'dashboard'], ['Notifications', 'notifications'], ['My campaigns', 'campaigns'], ['My listings', 'listings'], ['Claims', 'claims'], ['Trades', 'trades'], ['Reservations', 'reservations'], ['Meals', 'meals'], ['Contributions', 'contributions'], ['Kap Bucks', 'wallet'], ['Rewards', 'rewards'], ['Impact', 'impact'], ['Reviews', 'reviews'], ['Payment methods', 'payment-methods'], ['Invite', 'invite'], ['Profile', 'profile'], ['Verification', 'verification'], ['Settings', 'settings']],
  partner: [['Overview', 'index'], ['Business profile', 'register'], ['Deals', 'deals'], ['Reservations', 'reservations'], ['History', 'history'], ['Impact', 'impact']],
  admin: [['Overview', 'index'], ['Listings', 'listings'], ['Reports and disputes', 'reports'], ['Verifications', 'verifications'], ['Members', 'users']]
};

export function mountShell(user) {
  mount('#site-header', header(user));
  mount('#site-footer', footer());
  const section = document.body.dataset.section;
  const side = $('#section-nav');
  if (section && side) {
    const current = window.location.pathname.split('/').pop().replace('.html', '') || 'index';
    mount(side, html`<ul>${SECTIONS[section].map(([label, file]) => html`<li><a href="${url(`${section}/${file}.html`)}" ${file === current ? html`aria-current="page"` : ''}>${label}</a></li>`)}</ul>`);
    const active = $('[aria-current]', side);
    if (active) side.scrollLeft = active.offsetLeft - 16;
  }
  const toggle = $('.nav-toggle');
  const drawer = $('#drawer');
  const setOpen = (open) => {
    drawer.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mount(toggle, icon(open ? 'close' : 'menu'));
    document.body.classList.toggle('no-scroll', open);
  };
  toggle.addEventListener('click', () => setOpen(drawer.hidden));
  $$('[data-signout]').forEach((button) => button.addEventListener('click', async () => {
    await signOut();
    window.location.assign(url('index.html'));
  }));
  if (!mountShell.bound) {
    mountShell.bound = true;
    document.addEventListener('click', (event) => $$('details.menu[open]').forEach((menu) => { if (!menu.contains(event.target)) menu.open = false; }));
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      $$('details.menu[open]').forEach((menu) => { menu.open = false; $('summary', menu).focus(); });
      if ($('#drawer') && !$('#drawer').hidden) { $('.nav-toggle').click(); $('.nav-toggle').focus(); }
    });
  }
}
