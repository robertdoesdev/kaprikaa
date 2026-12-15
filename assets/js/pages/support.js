// Contact, reports, disputes and the member's own report history.
import { page } from '../ui/page.js';
import { html, url, param } from '../ui/dom.js';
import { rows, row, linkButton, userName } from '../ui/components.js';
import { field, input, textarea, select } from '../ui/forms.js';
import { getState } from '../core/store.js';
import { dateLabel } from '../core/util.js';
import { fileReport } from '../domain/safety.js';
import { completedInteractions } from '../domain/reviews.js';

const name = document.body.dataset.page;
let sent = false;

const REASONS = {
  contact: ['Account help', 'Kap Bucks question', 'Business partnership', 'Something else'],
  problem: ['A page is not working', 'Sign in trouble', 'Incorrect information', 'Accessibility', 'Something else'],
  listing: ['Unsafe or spoiled food', 'Misleading details', 'Suspected fraud', 'Offensive content', 'Something else'],
  user: ['Harassment', 'Did not show up', 'Suspected fraud', 'Impersonation', 'Something else'],
  dispute: ['Food was not as described', 'Collection did not happen', 'Payment or Kap Bucks problem', 'Exchange not honoured', 'Something else']
};

const thanks = () => html`<div class="confirmation panel"><h2>Thank you, it has been sent</h2><p>A moderator will review it.</p><div class="actions">${linkButton('View Reports', 'support/reports.html')}${linkButton('Help centre', 'support/index.html', 'button-quiet')}</div></div>`;

function form(kind, user, extra = '') {
  return html`<form data-form="report" data-kind="${kind}" class="stack narrow" novalidate>
    ${extra}
    ${user ? '' : field('Your email', 'contact', input('contact', { type: 'email' }))}
    ${field('Reason', 'reason', select('reason', REASONS[kind]))}
    ${field('Details', 'details', textarea('details', { max: 1200 }), 'What happened, and when? Do not include card or ID numbers.')}
    <div><button class="button">${kind === 'contact' ? 'Contact Support' : 'Submit report'}</button></div></form>`;
}

const views = {
  contact: (user) => (sent ? thanks() : form('contact', user)),
  report(user) {
    if (sent) return thanks();
    const s = getState();
    const target = param('target');
    const item = s.listings.find((l) => l.id === target);
    const person = s.users.find((u) => u.id === target);
    const kind = param('kind') === 'listing' && item ? 'listing' : param('kind') === 'user' && person ? 'user' : 'problem';
    return html`<p>${kind === 'listing' ? `Report Listing: ${item.title}` : kind === 'user' ? `Report User: ${person.name}` : html`Report a Problem. To report a listing or a member, use the Report button on their page. <a href="${url('support/dispute.html')}">Report a Dispute</a> about a transaction.`}</p>${form(kind, user)}`;
  },
  dispute(user) {
    if (sent) return thanks();
    const s = getState();
    const listingTitle = (id) => s.listings.find((l) => l.id === id)?.title;
    const options = [
      ...completedInteractions(s, user.id).map((x) => [x.refId, `${x.label}: ${x.title} with ${userName(x.otherId)}`]),
      ...s.claims.filter((c) => c.userId === user.id && c.status === 'claimed').map((c) => [c.id, `FoodGive claim: ${listingTitle(c.listingId)}`]),
      ...s.reservations.filter((r) => r.userId === user.id && r.status !== 'collected').map((r) => [r.id, `FreshFinds reservation: ${listingTitle(r.listingId)}`]),
      ...s.contributions.filter((c) => c.userId === user.id).map((c) => [c.id, `GiveAMeal contribution: ${listingTitle(c.listingId)}`])
    ];
    return options.length ? form('dispute', user, field('Which transaction?', 'target', select('target', options, { value: param('ref') })))
      : html`<div class="empty"><h2>No transactions to dispute</h2><p>Disputes relate to a claim, reservation, trade, meal or contribution.</p>${linkButton('Contact Support', 'support/contact.html')}</div>`;
  },
  reports(user) {
    const mine = getState().reports.filter((r) => r.byId === user.id);
    return rows(mine.map((r) => row({ title: `${r.kind.replace(/^./, (c) => c.toUpperCase())}: ${r.reason}`, meta: `${dateLabel(r.createdAt, true)}. ${r.adminNote ? `Moderator: ${r.adminNote}` : ''}`, status: r.status.replace(/^./, (c) => c.toUpperCase()), extra: html`<p>${r.details}</p>` })), 'No reports yet', 'Anything you report will be listed here.');
  }
};

page({
  render: views[name] || null,
  forms: {
    report: async (data, element, user) => {
      await fileReport(user?.id, { kind: element.dataset.kind, targetId: data.get('target') || param('target'), reason: data.get('reason'), details: data.get('details'), contact: data.get('contact') || '' });
      sent = true;
    }
  }
});
