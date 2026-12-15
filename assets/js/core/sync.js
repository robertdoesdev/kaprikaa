// Loads the signed-in member's view of the database into the in-memory state document, so every
// page keeps reading the same shape it always has. Nothing here is trusted for authorization:
// Row Level Security decides which rows come back at all.
import { select, rpc } from './remote.js';
import { read } from './storage.js';

const SESSION = 'kaprika:session';
const camel = (key) => key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

const RENAMES = {
  is_demo: 'sample', photo_url: 'photo', quantity_text: null, demo_ttl: null, idem_key: null
};

// snake_case row to the camelCase record the pages expect. Null fields are left out.
function row(record, extra = {}) {
  const out = {};
  for (const [key, value] of Object.entries(record)) {
    if (value === null || value === undefined) continue;
    const name = key in RENAMES ? RENAMES[key] : camel(key);
    if (name) out[name] = value;
  }
  return Object.assign(out, extra);
}

const COLUMNS = 'id,name,username,photo_url,bio,location,joined_at,identity_verified,phone_verified,suspended,is_demo';
const DEFAULT_PREFS = { emailUpdates: true, claims: true, contributions: true, trades: true, showLocation: true, showActivity: true, defaultLocation: 'Yaba, Lagos' };

export async function loadState() {
  const signedIn = Boolean(read(SESSION)?.access_token);
  const get = (table, query) => select(table, query);
  const mine = (table, query) => (signedIn ? get(table, query) : Promise.resolve([]));

  const [categories, profiles, listings, stats, contributions, partners, options, reviews, profileStats,
    claims, reservations, mealClaims, proposals, messages, notifications, transactions, methods, blocks, referrals,
    privateRows, verifications, reports, meId, admin] = await Promise.all([
    get('categories', 'select=*&order=sort'),
    get('profiles', `select=${COLUMNS}`),
    get('listings', 'select=*&order=created_at.desc'),
    get('listing_stats', 'select=*'),
    get('public_contributions', 'select=*&order=created_at.desc'),
    get('partners', 'select=*'),
    get('meal_options', 'select=*'),
    get('reviews', 'select=*&order=created_at.desc'),
    get('profile_stats', 'select=*'),
    mine('claims', 'select=*'), mine('reservations', 'select=*'), mine('meal_claims', 'select=*'),
    mine('proposals', 'select=*'), mine('proposal_messages', 'select=*&order=created_at'),
    mine('notifications', 'select=*&order=created_at.desc&limit=200'),
    mine('kap_transactions', 'select=*&order=created_at.desc'),
    mine('payment_methods', 'select=*'), mine('blocks', 'select=*'), mine('referrals', 'select=*'),
    mine('profile_private', 'select=*'), mine('verifications', 'select=*'), mine('reports', 'select=*&order=created_at.desc'),
    signedIn ? rpc('current_profile_id') : Promise.resolve(null),
    signedIn ? rpc('is_admin') : Promise.resolve(false)
  ]);

  const privateOf = Object.fromEntries(privateRows.map((p) => [p.profile_id, p]));
  const verifyOf = (id, kind) => verifications.find((v) => v.user_id === id && v.kind === kind);
  const level = (id, kind, done) => (done ? 'verified' : verifyOf(id, kind)?.status || 'none');

  const users = profiles.map((p) => {
    const own = privateOf[p.id];
    const user = {
      id: p.id, name: p.name, username: p.username, photo: p.photo_url, bio: p.bio, location: p.location, joinedAt: p.joined_at,
      seeded: p.is_demo, suspended: p.suspended, isAdmin: p.id === meId && Boolean(admin),
      verification: { identity: level(p.id, 'identity', p.identity_verified), phone: level(p.id, 'phone', p.phone_verified) },
      email: '', phone: '', interests: [], blocked: [], referralCode: '', onboarded: true, unlocked: [], prefs: { ...DEFAULT_PREFS }
    };
    if (own) {
      Object.assign(user, { email: own.email, phone: own.phone, interests: own.interests || [], referralCode: own.referral_code || '', onboarded: own.onboarded, prefs: { ...DEFAULT_PREFS, ...(own.prefs || {}) } });
      user.blocked = blocks.filter((b) => b.blocker_id === p.id).map((b) => b.blocked_id);
    }
    return user;
  });

  const listingRows = listings.map((l) => {
    const item = row(l, l.type === 'barter' ? { quantity: l.quantity_text } : {});
    item.images ||= [];
    return item;
  });
  const visible = new Set(listingRows.map((l) => l.id));
  const ofListing = (list) => list.filter((x) => visible.has(x.listing_id));

  return {
    version: 'remote',
    me: meId,
    categories,
    users,
    partners: partners.map((p) => row(p)),
    listings: listingRows,
    options: options.map((o) => row(o)),
    contributions: ofListing(contributions).map((c) => row(c)),
    transactions: transactions.map((t) => row(t)),
    claims: ofListing(claims).map((c) => row(c)),
    reservations: ofListing(reservations).map((r) => row(r)),
    mealClaims: ofListing(mealClaims).map((m) => row(m)),
    proposals: ofListing(proposals).map((p) => row(p, { messages: messages.filter((m) => m.proposal_id === p.id).map((m) => row(m)) })),
    reviews: reviews.map((r) => row(r)),
    notifications: notifications.map((n) => row(n)),
    reports: reports.map((r) => row(r)),
    paymentMethods: methods.map((m) => row(m)),
    referrals: referrals.map((r) => row(r)),
    verifications: verifications.map((v) => row(v)),
    stats: Object.fromEntries(stats.map((s) => [s.listing_id, row(s)])),
    profileStats: Object.fromEntries(profileStats.map((s) => [s.user_id, row(s)]))
  };
}
