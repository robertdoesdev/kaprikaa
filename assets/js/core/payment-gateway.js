// Payment gateway adapter. This is the single place to connect a real provider.
//
// Today: a simulated adapter. It receives raw card input only to read the last four digits,
// brand and expiry, then returns a fake token. Raw numbers and security codes are never
// stored, logged or sent anywhere.
//
// For production, do not collect raw card data in this app at all. Use the provider's hosted
// fields or checkout so card data goes straight to the provider, and have tokenizeCard return
// the provider's token and card summary in the same shape. Then add:
//   charge({ token, amount, reference })      // server side, confirmed by webhook
//   createCryptoCharge({ asset, network, amount })
import { PAYMENTS } from './payments-config.js';

export function detectBrand(digits) {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(digits)) return 'Mastercard';
  if (/^(5061|6500)/.test(digits)) return 'Verve';
  if (/^3[47]/.test(digits)) return 'American Express';
  return 'Card';
}

export const gateway = {
  id: 'simulated',
  live: false,
  mode: PAYMENTS.mode,

  async tokenizeCard({ holder, number, expiry }) {
    const digits = String(number).replace(/\D/g, '');
    const [month, year] = String(expiry).split('/').map((part) => Number(part.trim()));
    return {
      token: `tok_sim_${crypto.getRandomValues(new Uint32Array(2)).join('')}`,
      brand: detectBrand(digits),
      last4: digits.slice(-4),
      expMonth: month,
      expYear: 2000 + year,
      holder: String(holder).trim().slice(0, 60),
      gateway: 'simulated'
    };
  }
  // createCryptoCharge is intentionally missing. Crypto stays a preview until it exists.
};

export const cryptoAvailable = () => PAYMENTS.crypto.live && typeof gateway.createCryptoCharge === 'function';
