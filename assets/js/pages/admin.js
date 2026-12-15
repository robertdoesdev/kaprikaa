// Moderation tools. In a production system these checks must also run on a server.
import { signedUrl } from '../core/remote.js';
import { page } from '../ui/page.js';
import { html, url, param, go } from '../ui/dom.js';
import { stats, rows, row, badge, button, linkButton, userName, listingLink } from '../ui/components.js';
import { toast } from '../ui/feedback.js';
import { getState, resetData } from '../core/store.js';
import { signOut } from '../core/auth.js';
import { naira, dateLabel } from '../core/util.js';
import { TYPES } from '../domain/listings.js';
import { statusOf } from '../domain/status.js';
import { decideVerification, moderateListing, reverseContribution, updateReport, setSuspended } from '../domain/safety.js';

const name = document.body.dataset.page;
const title = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function verificationQueue(s) {
  return [
    ...s.partners.filter((p) => p.status === 'review').map((p) => ({ subject: 'business', id: p.id, title: p.name, meta: `Business. ${p.address}. ${p.phone}. Documents: ${p.documents.map((d) => d.name).join(', ')}`, docs: p.documents.filter((d) => d.path) })),
    ...s.users.flatMap((u) => ['identity', 'phone'].filter((k) => u.verification[k] === 'review').map((k) => ({ subject: k, id: u.id, title: u.name, meta: `${title(k)} check. ${k === 'phone' ? u.phone : u.verificationDocs?.identity || ''}`, docs: k === 'identity' ? (s.verifications || []).filter((v) => v.userId === u.id && v.kind === 'identity' && v.documentPath).map((v) => ({ name: 'ID document', path: v.documentPath })) : [] })))
  ];
}

const views = {
  index() {
    const s = getState();
    return html`${stats([['Members', s.users.length], ['Listings', s.listings.length], ['Open reports', s.reports.filter((r) => ['open', 'reviewing'].includes(r.status)).length], ['Waiting verification', verificationQueue(s).length]])}
      <div class="actions">${linkButton('Review reports', 'admin/reports.html')}${linkButton('Verifications', 'admin/verifications.html', 'button-quiet')}${linkButton('Listings', 'admin/listings.html', 'button-quiet')}</div>
      <section class="block panel"><h2>Sample data</h2><p>Restore the original seeded content in this browser.</p><button type="button" class="button button-quiet" data-action="reset" data-confirm="Reset all app data? Everything added in this browser is removed.">Reset sample data</button></section>`;
  },
  listings() {
    const s = getState();
    const type = param('type');
    return html`<div class="tabs">${[['', 'All'], ...Object.entries(TYPES).map(([k, t]) => [k, t.name])].map(([k, label]) => html`<a class="chip" href="?type=${k}" aria-current="${type === k}">${label}</a>`)}</div>
      ${rows(s.listings.filter((l) => !type || l.type === type).map((l) => row({
    image: l.images[0], title: l.title, href: listingLink(l.id), status: statusOf(s, l),
    meta: `${TYPES[l.type].name} by ${userName(l.ownerId)}, ${dateLabel(l.createdAt)}`,
    actions: html`${l.hidden || l.held ? button('Restore', 'restore', l.id) : html`${button('Hold', 'hold', l.id, { style: 'button-quiet' })}${button('Remove', 'remove', l.id, { style: 'button-quiet', confirm: 'Remove this listing from public view?' })}`}`,
    extra: l.type === 'request' ? html`<details><summary>Contributions</summary>${rows(s.contributions.filter((c) => c.listingId === l.id).map((c) => row({ title: `${userName(c.userId)}, ${naira(c.amount)}`, meta: c.status, actions: c.status === 'completed' ? button('Reverse', 'reverse', c.id, { style: 'button-quiet', confirm: 'Reverse this contribution and refund it as Kap Bucks?' }) : '' })), 'None')}</details>` : ''
  })), 'No listings')}`;
  },
  reports() {
    const s = getState();
    const target = (r) => {
      const listing = s.listings.find((l) => l.id === r.targetId);
      if (listing) return html`<a href="${listingLink(listing.id)}">${listing.title}</a>`;
      const user = s.users.find((u) => u.id === r.targetId);
      return user ? html`<a href="${url(`member.html?id=${user.id}`)}">${user.name}</a>` : r.targetId;
    };
    const item = (r) => html`<li class="row"><div class="row-body"><h3>${title(r.kind)}: ${r.reason}</h3><p>${r.details}</p><p class="card-meta">From ${r.byId ? userName(r.byId) : r.contact || 'a visitor'}, ${dateLabel(r.createdAt, true)}. ${r.targetId ? html`About ${target(r)}` : ''}</p>
      <form data-form="report" data-id="${r.id}" class="stack" novalidate><div class="cols"><label>Status<select name="status">${['open', 'reviewing', 'resolved', 'dismissed'].map((v) => html`<option value="${v}" ${v === r.status ? html`selected` : ''}>${title(v)}</option>`)}</select></label><label>Note to the reporter<input name="note" maxlength="400" value="${r.adminNote}"></label></div><div><button class="button button-small">Update</button></div></form></div><div class="row-side">${badge(title(r.status))}</div></li>`;
    return html`<h2>Disputes</h2>${rows(s.reports.filter((r) => r.kind === 'dispute').map(item), 'No disputes')}<section class="block"><h2>Reports and support messages</h2>${rows(s.reports.filter((r) => r.kind !== 'dispute').map(item), 'No reports')}</section>`;
  },
  verifications() {
    return rows(verificationQueue(getState()).map((v) => row({ title: v.title, meta: v.meta, status: 'Under Review', actions: html`${(v.docs || []).map((d) => html`<button type="button" class="button button-small button-quiet" data-action="open-doc" data-path="${d.path}">View ${d.name}</button>`)}<button type="button" class="button button-small" data-action="approve" data-id="${v.id}" data-subject="${v.subject}">Verify</button><button type="button" class="button button-small button-quiet" data-action="decline" data-id="${v.id}" data-subject="${v.subject}">Fail</button>` })), 'Nothing waiting for review');
  },
  users() {
    return rows(getState().users.map((u) => row({ title: u.name, href: url(`member.html?id=${u.id}`), meta: `${u.email ? `${u.email}. ` : ''}${u.location}`, status: u.suspended ? 'Suspended' : u.isAdmin ? 'Moderator' : '', actions: u.isAdmin ? '' : button(u.suspended ? 'Reinstate' : 'Suspend', 'suspend', u.id, { style: 'button-quiet', confirm: `${u.suspended ? 'Reinstate' : 'Suspend'} ${u.name}?` }) })), 'No members');
  }
};

const moderate = (action) => async (el, user) => { await moderateListing(user.id, el.dataset.id, action); toast('Listing updated.'); };

page({
  admin: true,
  render: views[name],
  forms: {
    report: async (data, form, user) => { await updateReport(user.id, form.dataset.id, data.get('status'), data.get('note')); toast('Report updated.'); }
  },
  actions: {
    hold: moderate('hold'), remove: moderate('remove'), restore: moderate('restore'),
    reverse: async (el, user) => { await reverseContribution(user.id, el.dataset.id); toast('Contribution reversed.'); },
    // Private documents are opened through a short lived signed link, never a public address.
    'open-doc': async (el) => { window.open(await signedUrl('verification-docs', el.dataset.path, 120), '_blank', 'noopener'); return false; },
    approve: async (el, user) => await decideVerification(user.id, el.dataset.subject, el.dataset.id, true),
    decline: async (el, user) => await decideVerification(user.id, el.dataset.subject, el.dataset.id, false),
    suspend: async (el, user) => await setSuspended(user.id, el.dataset.id, !getState().users.find((u) => u.id === el.dataset.id).suspended),
    reset: async () => { resetData(); await signOut(); go('index.html'); return false; }
  }
});
