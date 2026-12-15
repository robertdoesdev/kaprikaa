// Impact, Impact Points, streaks and badges, all derived from completed records.
// Impact Points are recognition only. They are never Kap Bucks.
import { DAY, plural } from '../core/util.js';
import { findUser, notify } from './common.js';

const total = (items, key = 'quantity') => items.reduce((t, i) => t + i[key], 0);

// Other members' impact comes from the profile_stats view, since their private records are not visible.
// Events are rebuilt so that both counts and totals match what the database reports.
function eventsFromStats(stats) {
  const out = [];
  const at = '2000-01-01T00:00:00.000Z';
  const spread = (kind, count, quantity, points, label) => {
    for (let i = 0; i < count; i += 1) out.push({ kind, at, points, label, quantity: i === 0 ? Math.max(1, quantity - (count - 1)) : 1, other: '' });
  };
  spread('share', stats.shareEvents || 0, stats.foodShared || 0, 20, 'Shared food');
  spread('collect', stats.collectEvents || 0, stats.foodCollected || 0, 5, 'Collected food');
  spread('rescue', stats.rescueEvents || 0, stats.foodRescued || 0, 15, 'Rescued surplus food');
  spread('trade', stats.tradesCompleted || 0, stats.tradesCompleted || 0, 25, 'Completed a trade');
  spread('sponsor', stats.mealsSponsored ? 1 : 0, stats.mealsSponsored || 0, (stats.mealsSponsored || 0) * 10, 'Sponsored meals');
  const gifts = stats.contributionCount || 0;
  for (let i = 0; i < gifts; i += 1) out.push({ kind: 'contribute', at, points: 10, label: 'Supported a request', quantity: i === 0 ? Math.max(1, (stats.contributionTotal || 0) - (gifts - 1)) : 1, other: '' });
  spread('review', stats.reviewCount || 0, stats.reviewCount || 0, 2, 'Left a review');
  for (let i = 0; i < (stats.peopleReached || 0); i += 1) out.push({ kind: 'reach', at, points: 0, label: 'Reached a member', quantity: 1, other: `member-${i}` });
  return out;
}

export function eventsFor(state, userId) {
  if (state.profileStats?.[userId] && userId !== state.me) return eventsFromStats(state.profileStats[userId]);
  const listing = (id) => state.listings.find((l) => l.id === id);
  const events = [];
  const add = (kind, at, points, label, quantity = 1, other = '') => events.push({ kind, at, points, label, quantity, other });

  for (const claim of state.claims) {
    if (claim.status !== 'collected') continue;
    const item = listing(claim.listingId);
    if (item.ownerId === userId) add('share', claim.completedAt, 20, `Shared ${item.title}`, claim.quantity, claim.userId);
    if (claim.userId === userId) add('collect', claim.completedAt, 5, `Collected ${item.title}`, claim.quantity, item.ownerId);
  }
  for (const r of state.reservations) {
    const item = listing(r.listingId);
    if (r.status === 'collected' && r.userId === userId) add('rescue', r.completedAt, 15, `Rescued ${item.title}`, r.quantity, item.ownerId);
  }
  for (const p of state.proposals) {
    if (p.status !== 'completed') continue;
    const item = listing(p.listingId);
    if (item.ownerId === userId) add('trade', p.completedAt, 25, `Traded ${item.title}`, 1, p.fromId);
    if (p.fromId === userId) add('trade', p.completedAt, 25, `Traded for ${item.title}`, 1, item.ownerId);
  }
  for (const item of state.listings) {
    if (item.type !== 'meal' || item.ownerId !== userId) continue;
    const meals = item.closed ? state.mealClaims.filter((m) => m.listingId === item.id && m.status !== 'cancelled').length : item.quantity;
    if (meals) add('sponsor', item.createdAt, meals * 10, `Sponsored ${plural(meals, 'meal')}: ${item.title}`, meals);
  }
  for (const m of state.mealClaims) {
    const item = listing(m.listingId);
    if (m.status === 'redeemed' && item.ownerId === userId) add('reach', m.completedAt, 0, 'A sponsored meal was received', 1, m.userId);
  }
  for (const c of state.contributions) {
    if (c.status === 'completed' && c.userId === userId) add('contribute', c.createdAt, 10, `Supported ${listing(c.listingId).title}`, c.amount, listing(c.listingId).ownerId);
  }
  for (const review of state.reviews) {
    if (review.byId === userId) add('review', review.createdAt, 2, 'Left a review');
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}

export function impactFor(state, userId) {
  const events = eventsFor(state, userId);
  const of = (kind) => events.filter((e) => e.kind === kind);
  return {
    foodShared: total(of('share')),
    foodCollected: total(of('collect')),
    foodRescued: total(of('rescue')),
    mealsSponsored: total(of('sponsor')),
    tradesCompleted: of('trade').length,
    peopleReached: new Set(events.filter((e) => ['share', 'trade', 'contribute', 'reach'].includes(e.kind)).map((e) => e.other)).size,
    contributionTotal: total(of('contribute')),
    contributionCount: of('contribute').length,
    points: total(events, 'points')
  };
}

// A streak is consecutive weeks with at least one qualifying action. Signing in does not count.
export function streakFor(state, userId) {
  const week = (time) => Math.floor((new Date(time).getTime() / DAY + 3) / 7);
  const weeks = new Set(eventsFor(state, userId).filter((e) => e.kind !== 'review' && e.kind !== 'reach').map((e) => week(e.at)));
  let cursor = week(Date.now());
  if (!weeks.has(cursor)) cursor -= 1;
  let streak = 0;
  while (weeks.has(cursor - streak)) streak += 1;
  return streak;
}

const goal = (id, title, text, group, target, value) => ({ id, title, text, group, target, value: Math.min(value, target), earned: value >= target });

export function achievementsFor(state, userId) {
  const events = eventsFor(state, userId);
  const i = impactFor(state, userId);
  const count = (kind) => events.filter((e) => e.kind === kind).length;
  return [
    goal('share1', 'First Food Share', 'Someone collected food you gave.', 'Food sharing', 1, count('share')),
    goal('share10', 'Ten Successful Shares', 'Ten completed collections of your food.', 'Food sharing', 10, count('share')),
    goal('meal1', 'First Meal Sponsored', 'Sponsor a meal for someone.', 'Sponsorship', 1, i.mealsSponsored),
    goal('meal5', 'Five Meals Sponsored', 'Sponsor five meals.', 'Sponsorship', 5, i.mealsSponsored),
    goal('trade1', 'First Successful Trade', 'Complete a food exchange.', 'Trading', 1, i.tradesCompleted),
    goal('fresh1', 'First FreshFind', 'Collect a surplus deal.', 'Food rescue', 1, count('rescue')),
    goal('saver', 'Food Saver', 'Rescue five surplus items.', 'Food rescue', 5, i.foodRescued),
    goal('give1', 'First Contribution', 'Support a food request.', 'Contributions', 1, i.contributionCount),
    goal('helper', 'Community Helper', 'Contribute ₦20,000 in total.', 'Contributions', 20000, i.contributionTotal)
  ];
}

export function refreshAchievements(state, ...userIds) {
  if (state.version === 'remote') return;
  for (const userId of userIds) {
    const user = findUser(state, userId);
    if (!user) continue;
    for (const achievement of achievementsFor(state, userId)) {
      if (!achievement.earned || user.unlocked.includes(achievement.id)) continue;
      user.unlocked.push(achievement.id);
      notify(state, userId, `You unlocked an achievement: ${achievement.title}.`, 'app/rewards.html');
    }
  }
}

export function partnerImpact(state, ownerId) {
  const deals = state.listings.filter((l) => l.type === 'deal' && l.ownerId === ownerId);
  const ids = new Set(deals.map((d) => d.id));
  const reservations = state.reservations.filter((r) => ids.has(r.listingId));
  const collected = reservations.filter((r) => r.status === 'collected');
  return {
    listed: total(deals),
    reservations: reservations.filter((r) => ['reserved', 'collected'].includes(r.status)).length,
    collections: collected.length,
    recovered: total(collected),
    completedDeals: deals.filter((d) => collected.some((r) => r.listingId === d.id)).length,
    revenue: collected.reduce((t, r) => t + r.quantity * r.unitPrice, 0)
  };
}
