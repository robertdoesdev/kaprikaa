// Application state: one document, changed only through transact().
import { read, write, remove } from './storage.js';
import { buildSeed, SEED_VERSION } from './seed.js';
import { sweep } from '../domain/expiry.js';

const KEY = 'kaprika:data';
let state = null;

function load() {
  const saved = read(KEY);
  state = saved && saved.version === SEED_VERSION ? saved : buildSeed();
  state.paymentMethods ||= [];
  sweep(state);
  write(KEY, state);
}

export function getState() {
  if (!state) load();
  return state;
}

// All or nothing: if the mutator throws, nothing is saved.
export function transact(mutator) {
  const draft = structuredClone(getState());
  const result = mutator(draft);
  write(KEY, draft);
  state = draft;
  return result;
}

export function resetData() {
  remove(KEY);
  state = buildSeed();
  write(KEY, state);
}

window.addEventListener('storage', (event) => {
  if (event.key === KEY) state = null;
});
