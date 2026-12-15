// Sample content. Every record here is fictional and marked sample: true.
import { DAY, HOUR, fromNow } from './util.js';

export const SEED_VERSION = 3;
export const SAMPLE_PASSWORD = 'Kaprika123';
export const CATEGORIES = {
  request: ['Household meals', 'Students', 'Families', 'Elderly care', 'Recovery', 'Community kitchen'],
  food: ['Cooked meals', 'Soups and stews', 'Bakery', 'Snacks', 'Fresh produce', 'Pantry']
};
export const LOCATIONS = ['Yaba, Lagos', 'Surulere, Lagos', 'Ikeja, Lagos', 'Lekki, Lagos', 'Wuse, Abuja', 'Bodija, Ibadan', 'GRA, Port Harcourt', 'Sabon Gari, Kano'];

const past = (days) => fromNow(-days * DAY);
const soon = (hours) => fromNow(hours * HOUR);

function user(id, name, username, location, bio, joined, extra = {}) {
  return {
    id, name, username, location, bio, email: `${username}@kaprika.local`, phone: '', photo: '',
    joinedAt: past(joined), seeded: true, passwordHash: '', isAdmin: false, onboarded: true,
    verification: { identity: 'none', phone: 'none' }, interests: [], blocked: [],
    referralCode: `${username.toUpperCase()}-KP`, referredBy: '', unlocked: [],
    prefs: { emailUpdates: true, claims: true, contributions: true, trades: true, showLocation: true, showActivity: true, defaultLocation: location },
    ...extra
  };
}

export function buildSeed() {
  const verified = { verification: { identity: 'verified', phone: 'verified' } };
  const users = [
    user('u_ada', 'Ada Okafor', 'ada', 'Yaba, Lagos', 'I cook in batches and share what my household will not finish.', 140, { ...verified, phone: '08000000001' }),
    user('u_tunde', 'Tunde Bakare', 'tunde', 'Surulere, Lagos', 'Weekend cook. Happy to trade soups for fresh produce.', 210, verified),
    user('u_chiamaka', 'Chiamaka Eze', 'chiamaka', 'Ikeja, Lagos', 'Nurse on rotating shifts.', 88, verified),
    user('u_ibrahim', 'Ibrahim Musa', 'ibrahim', 'Wuse, Abuja', 'I help organise a neighbourhood food table.', 175),
    user('u_funke', 'Funke Adeyemi', 'funke', 'Bodija, Ibadan', 'Retired teacher and keen gardener.', 260, verified),
    user('u_emeka', 'Emeka Nwosu', 'emeka', 'Yaba, Lagos', 'Studying, working part time, always up for a fair trade.', 45),
    user('u_nkechi', 'Nkechi Obi', 'nkechi', 'Yaba, Lagos', 'I run a small canteen.', 300, verified),
    user('u_dayo', 'Dayo Ajayi', 'dayo', 'Surulere, Lagos', 'Baker.', 320, verified),
    user('u_admin', 'Kaprika Moderator', 'admin', 'Ikeja, Lagos', 'Platform moderation account.', 400, { ...verified, isAdmin: true })
  ];

  const partner = (id, ownerId, name, kind, location, address, image, about, status) => ({
    id, ownerId, name, kind, location, address, image, about, status, phone: '08000000000',
    email: `${id.slice(2)}@kaprika.local`, documents: [{ name: 'business-registration-sample.pdf', size: 120000 }], createdAt: past(120), sample: true
  });
  const partners = [
    partner('p_mama', 'u_nkechi', 'Mama Nkechi Kitchen', 'Restaurant', 'Yaba, Lagos', '14 Herbert Macaulay Way, Yaba', 'kitchen', 'Home style lunches: jollof, fried rice, beans and soups made each morning.', 'verified'),
    partner('p_golden', 'u_dayo', 'Golden Crust Bakery', 'Bakery', 'Surulere, Lagos', '7 Adeniran Ogunsanya Street, Surulere', 'bakeryShelves', 'Bread, meat pies and pastries baked daily. Whatever is left in the evening goes on FreshFinds.', 'verified'),
    partner('p_wrap', 'u_tunde', 'Wrap House Grill', 'Food vendor', 'Lekki, Lagos', '3 Admiralty Way, Lekki', 'grill', 'Shawarma and grilled wraps.', 'verified'),
    partner('p_green', 'u_funke', 'Greenbasket Produce', 'Grocer', 'Bodija, Ibadan', 'Stall 22, Bodija Market', 'market', 'Fresh vegetables, peppers and plantain from nearby farms.', 'review')
  ];

  const listings = [];
  const add = (type, id, ownerId, title, category, location, image, description, days, extra) => listings.push({
    id, type, ownerId, title, category, location, images: [image], description,
    createdAt: past(days), hidden: false, held: false, closed: false, sample: true,
    allergens: '', storage: '', preparedAt: '', useBy: '', condition: '', ...extra
  });

  // GiveAMeal
  add('request', 'l_r1', 'u_chiamaka', 'Two weeks of meals while I recover from surgery', 'Recovery', 'Ikeja, Lagos', 'jollofPlate',
    'I am off work for two weeks and cannot stand long enough to cook. This would cover one cooked meal a day from a nearby kitchen.', 4, { target: 28000 });
  add('request', 'l_r2', 'u_ibrahim', 'Saturday food table for 40 neighbours', 'Community kitchen', 'Wuse, Abuja', 'packing',
    'We set up a food table every second Saturday. Funds go to rice, beans, oil and vegetables bought from food partners.', 9, { target: 90000 });
  add('request', 'l_r3', 'u_funke', 'Groceries for an elderly couple on my street', 'Elderly care', 'Bodija, Ibadan', 'vegBaskets',
    'My neighbours are both in their eighties. A month of staples and vegetables would take real pressure off them.', 2, { target: 35000 });
  add('request', 'l_r4', 'u_emeka', 'Lunches through exam month', 'Students', 'Yaba, Lagos', 'riceBeans',
    'Money is tight until my next stipend. I am asking for help with lunch on exam days.', 6, { target: 18000 });
  add('request', 'l_r5', 'u_ada', 'Food support for a family of five after a job loss', 'Families', 'Surulere, Lagos', 'familyMeal',
    'My cousin lost her job last month. The goal covers three weeks of staples for her and the children.', 12, { target: 60000 });
  add('request', 'l_r6', 'u_tunde', 'Breakfast for the after-school reading club', 'Community kitchen', 'Surulere, Lagos', 'bakeryDisplay',
    'Bread and akara for children at a volunteer reading club.', 20, { target: 15000 });

  // FoodGive
  const give = (id, owner, title, category, location, image, description, quantity, hours, extra = {}) =>
    add('give', id, owner, title, category, location, image, description, 1, { quantity, deadline: soon(hours), pickup: `Meet at the gate, ${location}. Bring a container if you can.`, unit: 'portion', ...extra });
  give('l_g1', 'u_tunde', 'Party jollof rice, plenty left over', 'Cooked meals', 'Surulere, Lagos', 'jollofPot', 'Cooked this morning for a naming ceremony. Packed into clean takeaway bowls.', 12, 20, { allergens: 'May contain fish seasoning', storage: 'Kept covered and reheated once', condition: 'Cooked today' });
  give('l_g2', 'u_ada', 'Fresh egusi soup, four portions', 'Soups and stews', 'Yaba, Lagos', 'egusi', 'Made a big pot with spinach and assorted meat.', 4, 30, { allergens: 'Melon seed, crayfish', storage: 'Refrigerated', condition: 'Cooked yesterday' });
  give('l_g3', 'u_funke', 'Garden vegetables: ugu, peppers and tomatoes', 'Fresh produce', 'Bodija, Ibadan', 'vegStall', 'More than we can use from the garden this week.', 8, 48, { condition: 'Picked this morning', unit: 'bundle' });
  give('l_g4', 'u_ibrahim', 'Rice and beans with stew', 'Cooked meals', 'Wuse, Abuja', 'riceBeans', 'Extra from our food table. Collect before evening.', 2, 10, { condition: 'Cooked today' });
  give('l_g5', 'u_emeka', 'Ripe plantain, one bunch', 'Fresh produce', 'Yaba, Lagos', 'plantain', 'Ripening fast. Good for dodo this week.', 6, 72, { unit: 'piece' });
  give('l_g6', 'u_chiamaka', 'Unopened bread loaves', 'Bakery', 'Ikeja, Lagos', 'breadShelf', 'Bought too many for an event.', 3, 26, { allergens: 'Wheat', unit: 'loaf' });

  // FoodBarter
  const barter = (id, owner, title, category, location, image, description, quantity, wants) =>
    add('barter', id, owner, title, category, location, image, description, 3, { quantity, wants, details: 'Weekday evenings work best. Meet somewhere public.', deadline: soon(24 * 9), unit: 'portion' });
  barter('l_b1', 'u_ada', 'Homemade meat pies for fresh vegetables', 'Snacks', 'Yaba, Lagos', 'meatPie', 'Six beef meat pies baked this morning.', '6 meat pies', 'Ugu, peppers or tomatoes');
  barter('l_b2', 'u_tunde', 'Efo riro for a tray of eggs', 'Soups and stews', 'Surulere, Lagos', 'egusi', 'Rich vegetable soup, packed in two litre tubs.', '2 litres', 'Eggs or a loaf of bread');
  barter('l_b3', 'u_funke', 'Plantain and peppers for cooked food', 'Fresh produce', 'Bodija, Ibadan', 'plantain', 'A bunch of plantain and a basket of peppers.', '1 bunch, 1 basket', 'A cooked meal or soup');
  barter('l_b4', 'u_emeka', 'Bag of garri for beans', 'Pantry', 'Yaba, Lagos', 'riceBowl', 'Sealed 4kg bag of yellow garri.', '4 kg', 'Beans or rice of similar value');

  // FreshFinds
  const deal = (id, partnerId, owner, title, category, image, description, originalPrice, price, quantity, hours, extra = {}) => {
    const shop = partners.find((p) => p.id === partnerId);
    add('deal', id, owner, title, category, shop.location, image, description, 0.2, { partnerId, originalPrice, price, quantity, reserveBy: soon(hours), collectBy: soon(hours + 3), pickup: shop.address, unit: 'pack', ...extra });
  };
  deal('l_d1', 'p_golden', 'u_dayo', 'Evening bread bundle', 'Bakery', 'bakeryShelves', 'Two loaves from today’s bake that would not be sold tomorrow.', 3200, 1500, 8, 9, { allergens: 'Wheat, milk', useBy: soon(48) });
  deal('l_d2', 'p_golden', 'u_dayo', 'Surplus meat pie box of four', 'Snacks', 'meatPie', 'Unsold pies from the afternoon batch.', 4000, 1800, 5, 7, { allergens: 'Wheat, egg, milk', storage: 'Refrigerate and reheat' });
  deal('l_d3', 'p_mama', 'u_nkechi', 'Lunch surplus: jollof rice and chicken', 'Cooked meals', 'jollofPlate', 'Freshly made at lunch, not yet sold at closing.', 3500, 1900, 10, 6, { allergens: 'Celery, fish seasoning', storage: 'Eat today' });
  deal('l_d4', 'p_wrap', 'u_tunde', 'Closing time shawarma', 'Cooked meals', 'shawarma', 'Chicken shawarma prepared from the last of the day’s fillings.', 3000, 1700, 2, 5, { allergens: 'Wheat, egg' });
  deal('l_d5', 'p_green', 'u_funke', 'Rescue vegetable basket', 'Fresh produce', 'market', 'Slightly soft tomatoes, peppers and greens. Great for stew.', 4500, 2000, 6, 30, {});
  deal('l_d6', 'p_mama', 'u_nkechi', 'Fried rice end of day packs', 'Cooked meals', 'friedRice', 'Fried rice with vegetables and turkey.', 3200, 1800, 4, 8, { allergens: 'Soy' });

  // MealOnMe
  const options = [
    { id: 'o_1', partnerId: 'p_mama', title: 'Jollof rice and chicken plate', price: 2500, image: 'jollofPlate', description: 'A full lunch plate with chicken and plantain.' },
    { id: 'o_2', partnerId: 'p_mama', title: 'Rice and beans with stew', price: 1800, image: 'riceBeans', description: 'A filling plate with pepper stew.' },
    { id: 'o_3', partnerId: 'p_golden', title: 'Breakfast: bread and tea', price: 1200, image: 'breadShelf', description: 'Fresh bread with a warm drink.' },
    { id: 'o_4', partnerId: 'p_wrap', title: 'Chicken shawarma meal', price: 3000, image: 'shawarma', description: 'One large wrap and a drink.' }
  ];
  const meal = (id, sponsor, optionId, quantity, message, days) => {
    const option = options.find((o) => o.id === optionId);
    const shop = partners.find((p) => p.id === option.partnerId);
    add('meal', id, sponsor, option.title, 'Cooked meals', shop.location, option.image, option.description, days, {
      partnerId: shop.id, optionId, quantity, price: option.price, message, deadline: soon(24 * 10), unit: 'meal',
      pickup: `${shop.name}, ${shop.address}. Show your meal code at the counter.`
    });
  };
  meal('l_m1', 'u_funke', 'o_1', 6, 'Enjoy your lunch.', 1);
  meal('l_m2', 'u_ibrahim', 'o_2', 10, '', 2);
  meal('l_m3', 'u_ada', 'o_3', 4, 'Have a good morning.', 3);
  meal('l_m4', 'u_chiamaka', 'o_4', 2, '', 5);

  const contribution = (id, listingId, userId, amount, days, message = '') => ({ id, listingId, userId, amount, message, anonymous: false, method: 'card', status: 'completed', createdAt: past(days), sample: true });
  const contributions = [
    contribution('c_1', 'l_r1', 'u_ada', 5000, 3, 'Get well soon.'),
    contribution('c_2', 'l_r1', 'u_funke', 7500, 2),
    contribution('c_3', 'l_r2', 'u_tunde', 20000, 7, 'For the next food table.'),
    contribution('c_4', 'l_r2', 'u_chiamaka', 15000, 5),
    contribution('c_5', 'l_r4', 'u_dayo', 6000, 4),
    contribution('c_6', 'l_r5', 'u_tunde', 10000, 8, 'Thinking of them.'),
    contribution('c_7', 'l_r5', 'u_ibrahim', 12000, 3),
    contribution('c_8', 'l_r6', 'u_ada', 9000, 18),
    contribution('c_9', 'l_r6', 'u_funke', 6000, 16)
  ];

  const transactions = [];
  const tx = (userId, amount, source, description, days, refId = '', status = 'posted') =>
    transactions.push({ id: `t_${transactions.length + 1}`, userId, amount, source, description, refId, status, createdAt: past(days) });
  tx('u_ada', 10000, 'topup', 'Added Kap Bucks by card', 30);
  tx('u_ada', -2500, 'redemption', 'Redeemed at Mama Nkechi Kitchen', 14, 'p_mama');
  // Contributions become restricted Kap Bucks for the requester: pending until funded or closed.
  for (const c of contributions) {
    const request = listings.find((l) => l.id === c.listingId);
    const funded = request.id === 'l_r6';
    tx(request.ownerId, c.amount, 'contribution', `Support for "${request.title}"`, 3, c.id, funded ? 'posted' : 'pending');
  }

  const claims = [
    { id: 'cl_1', listingId: 'l_g2', userId: 'u_emeka', quantity: 1, status: 'claimed', code: 'EG4K2P', createdAt: past(0.1) },
    { id: 'cl_2', listingId: 'l_g1', userId: 'u_ada', quantity: 2, status: 'collected', code: 'JR7Q1M', createdAt: past(0.5), completedAt: past(0.3) }
  ];
  const reservations = [
    { id: 'rs_1', listingId: 'l_d1', userId: 'u_ada', quantity: 1, unitPrice: 1500, payment: 'pickup', status: 'reserved', code: 'BR2M8X', createdAt: past(0.1) },
    { id: 'rs_2', listingId: 'l_d3', userId: 'u_emeka', quantity: 2, unitPrice: 1900, payment: 'pickup', status: 'collected', code: 'LU5T3A', createdAt: past(0.2), completedAt: past(0.1) }
  ];
  const mealClaims = [
    { id: 'mc_1', listingId: 'l_m1', userId: 'u_emeka', status: 'redeemed', code: 'ML1F9D', createdAt: past(0.8), completedAt: past(0.7) }
  ];
  const proposals = [
    { id: 'pr_1', listingId: 'l_b1', fromId: 'u_funke', offer: 'A basket of peppers and a bundle of ugu', quantity: '1 basket', status: 'pending', confirmed: [], messages: [{ userId: 'u_funke', text: 'I can bring them on Friday evening.', createdAt: past(1) }], createdAt: past(1) },
    { id: 'pr_2', listingId: 'l_b2', fromId: 'u_ada', offer: 'Two loaves of sliced bread', quantity: '2 loaves', status: 'accepted', confirmed: [], messages: [{ userId: 'u_ada', text: 'Would tomorrow work?', createdAt: past(2) }, { userId: 'u_tunde', text: 'Yes, after 5pm.', createdAt: past(1.8) }], createdAt: past(2) }
  ];
  const reviews = [
    { id: 'rv_1', byId: 'u_ada', aboutId: 'u_tunde', refId: 'cl_2', rating: 5, text: 'Food was packed neatly and pickup was easy.', createdAt: past(0.2) },
    { id: 'rv_2', byId: 'u_emeka', aboutId: 'u_nkechi', refId: 'rs_2', rating: 4, text: 'Still warm. The queue was short.', createdAt: past(0.1) }
  ];
  const note = (userId, text, link, days, read = false) => ({ id: `n_${userId}_${Math.round(days * 100)}`, userId, text, link, read, createdAt: past(days) });
  const notifications = [
    note('u_ada', 'Funke Adeyemi sent you a trade offer for your meat pies.', 'app/trades.html', 1),
    note('u_ada', 'Emeka Nwosu claimed your egusi soup.', 'listing.html?id=l_g2', 0.1),
    note('u_ada', 'Tunde Bakare accepted your trade offer.', 'app/trades.html', 1.8, true),
    note('u_ada', 'Your deal is reserved. Collect the evening bread bundle today.', 'app/reservations.html', 0.12)
  ];

  return {
    version: SEED_VERSION, users, partners, listings, options, contributions, transactions, claims, reservations,
    mealClaims, proposals, reviews, notifications, reports: [], paymentMethods: [], referrals: [{ id: 'rf_1', referrerId: 'u_ada', userId: 'u_emeka', createdAt: past(45) }]
  };
}
