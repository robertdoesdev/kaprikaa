// One entry per backend operation. Each throws NotConnectedError until implemented.
// Replace the body with Supabase calls (table names match backend/schema.sql). No fake success is ever returned.
import { requireBackend } from './client.js';
const op = (name) => async (payload) => { requireBackend(name); /* TODO: supabase call */ return payload; };
export const api = {
  auth: { signIn: op('auth.signIn'), signUp: op('auth.signUp'), forgot: op('auth.forgot'), reset: op('auth.reset'), verifyEmail: op('auth.verifyEmail'), verifyPhone: op('auth.verifyPhone') },
  profile: { onboard: op('profile.onboard'), update: op('profile.update'), prefs: op('profile.prefs') },
  giveameal: { createRequest: op('giveameal.createRequest'), contribute: op('giveameal.contribute') },
  foodgive: { create: op('foodgive.create'), claim: op('foodgive.claim') },
  foodbarter: { offer: op('foodbarter.offer'), propose: op('foodbarter.propose') },
  freshfinds: { create: op('freshfinds.create'), reserve: op('freshfinds.reserve') },
  mealonme: { sponsor: op('mealonme.sponsor'), claim: op('mealonme.claim') },
  kapbucks: { add: op('kapbucks.add'), give: op('kapbucks.give'), redeem: op('kapbucks.redeem') },
  community: { invite: op('community.invite') },
  reviews: { create: op('reviews.create') },
  partners: { apply: op('partners.apply') },
  support: { report: op('support.report') },
};
