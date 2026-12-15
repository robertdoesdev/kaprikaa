// MealOnMe: sponsorships create meal listings that others can claim.
import { REMOTE } from '../core/remote.js';
import { ops } from './remote-ops.js';
import { transact } from '../core/store.js';
import { assert, uid, nowIso, code, positiveInt, naira, plural, DAY } from '../core/util.js';
import { actor, findListing, assertCanInteract, notify } from './common.js';
import { isOpen } from './status.js';
import { record } from './wallet.js';
import { refreshAchievements } from './impact.js';

export function sponsor(userId, { optionId, quantity, method, message = '' }) {
  if (REMOTE) return ops.sponsor({ optionId, quantity, method, message });
  return transact((s) => {
    actor(s, userId);
    const option = s.options.find((o) => o.id === optionId);
    assert(option, 'Choose a meal to sponsor.');
    const partner = s.partners.find((p) => p.id === option.partnerId);
    const count = positiveInt(quantity, 'Number of meals', 100);
    const total = count * option.price;
    const listing = {
      id: uid('l'), type: 'meal', ownerId: userId, title: option.title, category: 'Cooked meals', location: partner.location, images: [option.image],
      description: option.description, partnerId: partner.id, optionId, quantity: count, price: option.price, unit: 'meal',
      message: String(message).trim().slice(0, 160), deadline: new Date(Date.now() + 14 * DAY).toISOString(),
      pickup: `${partner.name}, ${partner.address}. Show your meal code at the counter.`,
      allergens: '', storage: '', condition: '', preparedAt: '', useBy: '', createdAt: nowIso(), hidden: false, held: false, closed: false, sample: false
    };
    if (method === 'kapbucks') record(s, userId, -total, 'redemption', `Sponsored ${plural(count, 'meal')} at ${partner.name}`, listing.id);
    listing.paidWith = method;
    s.listings.unshift(listing);
    notify(s, userId, `Sponsorship confirmed: ${plural(count, 'meal')} for ${naira(total)}.`, 'app/meals.html');
    notify(s, partner.ownerId, `Someone sponsored a meal at ${partner.name}.`, 'partner/index.html');
    refreshAchievements(s, userId);
    return listing;
  });
}

export function claimMeal(userId, listingId) {
  if (REMOTE) return ops.claimMeal(listingId);
  return transact((s) => {
    const listing = findListing(s, listingId, 'meal');
    assertCanInteract(s, userId, listing);
    assert(isOpen(s, listing), 'These meals have all been claimed.');
    assert(!s.mealClaims.some((m) => m.userId === userId && m.status === 'claimed'), 'Confirm or cancel your current meal claim before taking another.');
    const claim = { id: uid('mc'), listingId, userId, status: 'claimed', code: code(), createdAt: nowIso() };
    s.mealClaims.push(claim);
    notify(s, userId, `Meal claimed. Show code ${claim.code} to collect.`, 'app/meals.html');
    notify(s, listing.ownerId, 'A meal you sponsored was claimed.', 'app/meals.html');
    return claim;
  });
}

export function updateMealClaim(userId, claimId, status) {
  if (REMOTE) return ops.updateMealClaim(claimId, status);
  return transact((s) => {
    const claim = s.mealClaims.find((m) => m.id === claimId && m.userId === userId);
    assert(claim && claim.status === 'claimed', 'This meal claim cannot be updated.');
    claim.status = status === 'redeemed' ? 'redeemed' : 'cancelled';
    if (claim.status === 'redeemed') {
      claim.completedAt = nowIso();
      const listing = findListing(s, claim.listingId);
      notify(s, listing.ownerId, 'A meal you sponsored was received.', 'app/meals.html');
      refreshAchievements(s, listing.ownerId);
    }
  });
}
