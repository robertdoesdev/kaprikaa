// Application state: one document, changed only through transact().
import { read, write, remove } from './storage.js';
import { buildSeed, SEED_VERSION } from './seed.js';
import { sweep } from '../domain/expiry.js';
import { REMOTE } from './remote.js';
import { loadState } from './sync.js';

const KEY = 'kaprika:data';
let state = null;

function load() {
  const saved = read(KEY);
  state = saved && saved.version === SEED_VERSION ? saved : buildSeed();
  state.paymentMethods ||= [];
  sweep(state);
  write(KEY, state);
}

const EMPTY = () => ({ version: 'remote', me: null, categories: [], users: [], partners: [], listings: [], options: [], contributions: [], transactions: [], claims: [],
  reservations: [], mealClaims: [], proposals: [], reviews: [], notifications: [], reports: [], paymentMethods: [], referrals: [], verifications: [], stats: {}, profileStats: {} });

export function getState() {
  if (!state) { if (REMOTE) state = EMPTY(); else load(); }
  return state;
}

// With a Supabase backend the database is the source of truth. This reloads the member's view of it.
export async function hydrate() {
  if (REMOTE) state = await loadState();
}

// All or nothing: if the mutator throws, nothing is saved.
export function transact(mutator) {
  if (REMOTE) throw new Error('This change must be saved through the server.');
  const draft = structuredClone(getState());
  const result = mutator(draft);
  write(KEY, draft);
  state = draft;
  return result;
}

export function resetData() {
  if (REMOTE) return;
  remove(KEY);
  state = buildSeed();
  write(KEY, state);
}

window.addEventListener('storage', (event) => {
  if (event.key === KEY) state = null;
});
