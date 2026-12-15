// Reports, disputes, blocking, verification and moderation.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { transact } from '../core/store.js';
import { assert, uid, nowIso, required } from '../core/util.js';
import { actor, findUser, notify, findListing } from './common.js';
import { record, balance } from './wallet.js';

export function fileReport(userId, { kind, targetId = '', reason, details, contact = '' }) {
  if (REMOTE) return ops.fileReport(userId, { kind, targetId, reason, details, contact });
  return transact((s) => {
    const report = { id: uid('rp'), byId: userId || '', contact, kind, targetId, reason: required(reason, 'Reason', 100), details: required(details, 'Details', 1200), status: 'open', adminNote: '', createdAt: nowIso() };
    s.reports.unshift(report);
    s.users.filter((u) => u.isAdmin).forEach((u) => notify(s, u.id, `New ${kind} report: ${report.reason}.`, 'admin/reports.html'));
    if (userId) notify(s, userId, 'We received your report.', 'support/reports.html');
    return report;
  });
}

export function setBlocked(userId, targetId, blocked) {
  if (REMOTE) return ops.setBlocked(targetId, blocked);
  return transact((s) => {
    const user = actor(s, userId);
    assert(targetId !== userId && findUser(s, targetId), 'Member not found.');
    user.blocked = user.blocked.filter((id) => id !== targetId);
    if (blocked) user.blocked.push(targetId);
  });
}

export function requestVerification(userId, kind, info = {}) {
  if (REMOTE) return ops.requestVerification(kind, info);
  return transact((s) => {
    const user = actor(s, userId);
    if (kind === 'phone') user.phone = required(info.phone, 'Phone number', 20);
    assert(['none', 'failed'].includes(user.verification[kind]), 'This check is already in progress or complete.');
    user.verification[kind] = 'review';
    user.verificationDocs = { ...user.verificationDocs, [kind]: info.document || '' };
    notify(s, userId, `Your ${kind} verification is under review.`, 'app/profile.html#verification');
  });
}

export function savePartner(userId, data) {
  if (REMOTE) return ops.savePartner(data);
  return transact((s) => {
    actor(s, userId);
    let partner = s.partners.find((p) => p.ownerId === userId);
    const creating = !partner;
    if (creating) {
      partner = { id: uid('p'), ownerId: userId, status: 'none', documents: [], image: 'kitchen', createdAt: nowIso() };
      s.partners.push(partner);
    }
    const fields = { name: 'Business name', kind: 'Business type', address: 'Business address', location: 'Location', phone: 'Phone number', email: 'Email', about: 'Business description' };
    for (const [key, label] of Object.entries(fields)) partner[key] = required(data[key], label, 500);
    if (data.image) partner.image = data.image;
    if (data.documents?.length) partner.documents = data.documents;
    return partner;
  });
}

export function submitBusiness(userId) {
  if (REMOTE) return ops.submitBusiness();
  return transact((s) => {
    const partner = s.partners.find((p) => p.ownerId === userId);
    assert(partner, 'Create your business profile first.');
    assert(partner.documents.length, 'Add at least one supporting document.');
    assert(['none', 'failed'].includes(partner.status), 'Verification is already in progress or complete.');
    partner.status = 'review';
    notify(s, userId, 'Your business verification status changed: Under Review.', 'partner/register.html');
  });
}

function admin(s, adminId) {
  const user = actor(s, adminId);
  assert(user.isAdmin, 'Moderator access is required.');
}

export function decideVerification(adminId, subject, id, approve) {
  if (REMOTE) return ops.decideVerification(subject, id, approve);
  return transact((s) => {
    admin(s, adminId);
    const result = approve ? 'verified' : 'failed';
    const words = approve ? 'Verified' : 'Verification Failed';
    if (subject === 'business') {
      const partner = s.partners.find((p) => p.id === id);
      partner.status = result;
      notify(s, partner.ownerId, `Your business verification status changed: ${words}.`, 'partner/register.html');
    } else {
      findUser(s, id).verification[subject] = result;
      notify(s, id, `Your ${subject} verification status changed: ${words}.`, 'app/profile.html#verification');
    }
  });
}

export function moderateListing(adminId, listingId, action) {
  if (REMOTE) return ops.moderateListing(listingId, action);
  return transact((s) => {
    admin(s, adminId);
    const listing = findListing(s, listingId);
    if (action === 'remove') listing.hidden = true;
    if (action === 'restore') { listing.hidden = false; listing.held = false; listing.moderated = false; }
    if (action === 'hold') { listing.held = true; listing.moderated = true; }
    const words = { remove: 'removed', restore: 'restored', hold: 'paused for review' };
    notify(s, listing.ownerId, `A moderator ${words[action]} your listing "${listing.title}".`, 'app/listings.html');
  });
}

export function reverseContribution(adminId, contributionId) {
  if (REMOTE) return ops.reverseContribution(contributionId);
  return transact((s) => {
    admin(s, adminId);
    const c = s.contributions.find((x) => x.id === contributionId);
    assert(c && c.status === 'completed', 'This contribution cannot be reversed.');
    const listing = findListing(s, c.listingId);
    const credit = s.transactions.find((t) => t.refId === c.id && t.userId === listing.ownerId && t.amount > 0);
    assert(!credit || credit.status === 'pending' || balance(s, listing.ownerId) >= credit.amount, 'The recipient has already spent these credits, so this cannot be reversed here.');
    if (credit?.status === 'pending') credit.status = 'reversed';
    else if (credit) record(s, listing.ownerId, -credit.amount, 'reversal', `Reversed support for "${listing.title}"`, c.id);
    c.status = 'refunded';
    record(s, c.userId, c.amount, 'refund', `Refund of your support for "${listing.title}"`, c.id);
    notify(s, c.userId, `Your contribution to "${listing.title}" was refunded as Kap Bucks.`, 'app/contributions.html');
    notify(s, listing.ownerId, `A contribution to "${listing.title}" was reversed.`, 'app/wallet.html');
  });
}

export function updateReport(adminId, reportId, status, note) {
  if (REMOTE) return ops.updateReport(reportId, status, note);
  return transact((s) => {
    admin(s, adminId);
    const report = s.reports.find((r) => r.id === reportId);
    assert(report, 'Report not found.');
    report.status = status;
    report.adminNote = String(note || '').trim().slice(0, 400);
    if (report.byId) notify(s, report.byId, `Your report is now ${status}.`, 'support/reports.html');
  });
}

export function setSuspended(adminId, userId, suspended) {
  if (REMOTE) return ops.setSuspended(userId, suspended);
  return transact((s) => {
    admin(s, adminId);
    const user = findUser(s, userId);
    assert(user && !user.isAdmin, 'This account cannot be suspended.');
    user.suspended = suspended;
  });
}
