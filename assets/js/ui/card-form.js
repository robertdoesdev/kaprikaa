// Card entry fields and validation. Raw values live only in the inputs and are cleared after use.
import { html, $$ } from './dom.js';
import { field, input } from './forms.js';
import { detectBrand } from '../core/payment-gateway.js';

const luhn = (digits) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
};

export const cardFields = () => html`
  ${field('Name on card', 'cardHolder', input('cardHolder', { attrs: { autocomplete: 'cc-name', maxlength: 60 } }))}
  ${field('Card number', 'cardNumber', input('cardNumber', { attrs: { autocomplete: 'cc-number', inputmode: 'numeric', maxlength: 23, placeholder: '1234 5678 9012 3456' } }))}
  <div class="cols">
    ${field('Expiry date', 'cardExpiry', input('cardExpiry', { attrs: { autocomplete: 'cc-exp', inputmode: 'numeric', maxlength: 5, placeholder: 'MM/YY' } }))}
    ${field('CVV', 'cardCvv', input('cardCvv', { type: 'password', attrs: { autocomplete: 'cc-csc', inputmode: 'numeric', maxlength: 4, placeholder: '123' } }))}
  </div>`;

export function applyCardValidity(form) {
  const el = form.elements;
  const set = (name, message) => el[name].setCustomValidity(message);
  set('cardHolder', el.cardHolder.value.trim().length < 2 ? 'Enter the name on the card.' : '');
  const digits = el.cardNumber.value.replace(/\D/g, '');
  set('cardNumber', digits.length >= 13 && digits.length <= 19 && luhn(digits) ? '' : 'Enter a valid card number.');
  const match = el.cardExpiry.value.trim().match(/^(\d{2})\s*\/\s*(\d{2})$/);
  let expiry = 'Enter the expiry date as MM/YY.';
  if (match && Number(match[1]) >= 1 && Number(match[1]) <= 12) {
    const end = new Date(2000 + Number(match[2]), Number(match[1]), 1);
    expiry = end.getTime() > Date.now() ? '' : 'This card has expired.';
  }
  set('cardExpiry', expiry);
  set('cardCvv', /^\d{3,4}$/.test(el.cardCvv.value) ? '' : 'Enter the 3 or 4 digit security code.');
}

// Formats as the person types and keeps validity messages current.
export function bindCardInputs(form) {
  if (!form) return;
  form.addEventListener('input', (event) => {
    const target = event.target;
    if (target.name === 'cardNumber') target.value = target.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
    if (target.name === 'cardExpiry') {
      const digits = target.value.replace(/\D/g, '').slice(0, 4);
      target.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    }
    if (target.name === 'cardCvv') target.value = target.value.replace(/\D/g, '').slice(0, 4);
    if (target.name?.startsWith('card')) applyCardValidity(form);
  });
  applyCardValidity(form);
}

export const readRawCard = (form) => ({
  holder: form.elements.cardHolder.value, number: form.elements.cardNumber.value, expiry: form.elements.cardExpiry.value, cvv: form.elements.cardCvv.value
});

export function clearCard(form) {
  for (const name of ['cardHolder', 'cardNumber', 'cardExpiry', 'cardCvv']) form.elements[name].value = '';
}

export const brandOf = (number) => detectBrand(String(number).replace(/\D/g, ''));
export const cardLabel = (card) => `${card.brand} ending ${card.last4}`;
export const expiryLabel = (card) => `${String(card.expMonth).padStart(2, '0')}/${String(card.expYear).slice(-2)}`;
export { $$ };
