// Shared payment style flow: amount, method, review, confirmation.
// Local mode simulates payments. With a Supabase backend only Kap Bucks work today: every other
// method is shown as pending until a payment provider is connected and verified on the server.
import { html, mount, $ } from './dom.js';
import { naira } from '../core/util.js';
import { validate, formError, field } from './forms.js';
import { balance } from '../domain/wallet.js';
import { getState } from '../core/store.js';
import { gateway, cryptoAvailable } from '../core/payment-gateway.js';
import { listMethods, saveMethod } from '../domain/payments.js';
import { cardFields, applyCardValidity, bindCardInputs, readRawCard, clearCard, cardLabel, expiryLabel } from './card-form.js';
import { cryptoPreview } from './crypto-preview.js';
import { REMOTE } from '../core/remote.js';

const METHODS = {
  card: ['Debit card', 'Pay with a Naira debit card'],
  transfer: ['Bank transfer', 'Pay from your banking app'],
  ussd: ['USSD', 'Pay with a short code on your phone'],
  crypto: ['Cryptocurrency', 'Integration preview, not available yet'],
  kapbucks: ['Kap Bucks', 'Use your available balance']
};

const PENDING_NOTE = 'Payment provider pending';
const methodName = (data) => (data.method === 'card' && data.card ? cardLabel(data.card) : METHODS[data.method][0]);

export function checkout(container, config) {
  const { userId, presets, min = 500, max = 500000, amountLabel = 'Choose an amount', extra = '', methods = ['card', 'transfer', 'ussd', 'crypto', 'kapbucks'], summarise, confirm, done, confirmLabel = 'Confirm payment' } = config;
  const data = { amount: config.initial || presets[1] || presets[0], method: methods[0], fields: {} };
  if (REMOTE && methods.includes('kapbucks')) data.method = 'kapbucks';
  const steps = ['Amount', 'Payment', 'Review'];
  const header = (current) => html`<ol class="steps" aria-label="Progress">${steps.map((s, i) => html`<li ${i === current ? html`aria-current="step"` : ''}>${s}</li>`)}</ol>`;
  const show = (template) => { mount(container, template); $('h2', container)?.focus(); };

  function amountStep(first = false) {
    mount(container, html`${header(0)}<form novalidate class="stack">
      <h2 tabindex="-1">${amountLabel}</h2>
      <div class="chips" role="group" aria-label="Suggested amounts">${presets.map((p) => html`<button type="button" class="chip" data-amount="${p}" aria-pressed="${p === data.amount}">${config.formatPreset ? config.formatPreset(p) : naira(p)}</button>`)}</div>
      ${field(config.customLabel || 'Or enter a custom amount (₦)', 'amount', html`<input id="f-amount" name="amount" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" required value="${data.amount}">`)}
      ${extra}
      <button class="button button-block">Continue</button></form>`);
    if (!first) $('h2', container).focus();
    const form = $('form', container);
    for (const [name, value] of Object.entries(data.fields)) {
      const element = form.elements[name];
      if (element?.type === 'checkbox') element.checked = value === 'on';
      else if (element) element.value = value;
    }
    form.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-amount]');
      if (!chip) return;
      form.elements.amount.value = chip.dataset.amount;
      form.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      event.stopPropagation();
      data.fields = Object.fromEntries(new FormData(form));
      if (!validate(form)) return;
      data.amount = Number(form.elements.amount.value);
      methodStep();
    });
  }

  function methodStep() {
    const state = getState();
    const available = balance(state, userId);
    const saved = listMethods(state, userId);
    const cardPanel = html`<fieldset class="choices"><legend>Card</legend>
      ${saved.map((m, i) => html`<label class="choice"><input type="radio" name="cardChoice" value="${m.id}" ${i === 0 ? html`checked` : ''}><span><strong>${cardLabel(m)}</strong><small>${m.holder}, expires ${expiryLabel(m)}</small></span></label>`)}
      <label class="choice"><input type="radio" name="cardChoice" value="new" ${saved.length ? '' : html`checked`}><span><strong>Use a new card</strong></span></label></fieldset>
      <div data-panel="newcard" class="stack">${cardFields()}<label class="check"><input type="checkbox" name="saveCard"> <span>Save this card for next time</span></label>
      <p class="hint">Only the card type, last four digits, expiry and name are kept. The full number and security code are never stored.</p></div>`;
    show(html`${header(1)}<form novalidate class="stack"><h2 tabindex="-1">How would you like to pay?</h2>
      <fieldset class="choices"><legend class="sr-only">Payment method</legend>${methods.map((key) => html`<label class="choice"><input type="radio" name="method" value="${key}" ${key === data.method ? html`checked` : ''} ${REMOTE && key !== 'kapbucks' ? html`disabled` : ''}><span><strong>${METHODS[key][0]}</strong><small>${key === 'kapbucks' ? `Available Balance: ${naira(available)}` : REMOTE ? PENDING_NOTE : METHODS[key][1]}</small></span></label>`)}</fieldset>
      <div data-panel="card" class="stack" hidden>${cardPanel}</div>
      <div data-panel="crypto" hidden>${cryptoPreview()}</div>
      <p class="hint sim-note">${REMOTE ? 'Card, transfer, USSD and crypto payments are pending until a payment provider is connected. Kap Bucks are used from your balance.' : 'Simulated payment. No money is charged in this version of KAPRIKA.'}</p>
      <div class="actions"><button type="button" class="button button-quiet" data-back>Back</button><button class="button" data-continue>Review</button></div></form>`);
    const form = $('form', container);
    bindCardInputs(form);
    const sync = () => {
      const method = form.elements.method.value;
      const isCard = method === 'card';
      const newCard = isCard && form.elements.cardChoice.value === 'new';
      $('[data-panel=card]', form).hidden = !isCard;
      $('[data-panel=crypto]', form).hidden = method !== 'crypto';
      $('[data-panel=newcard]', form).hidden = !newCard;
      // Hidden fields are disabled so they are skipped by validation.
      form.querySelectorAll('[data-panel=newcard] input').forEach((el) => { el.disabled = !newCard; });
      form.querySelectorAll('[name=cardChoice]').forEach((el) => { el.disabled = !isCard; });
      $('[data-continue]', form).disabled = method === 'crypto' && !cryptoAvailable();
    };
    form.addEventListener('change', sync);
    sync();
    $('[data-back]', form).addEventListener('click', () => amountStep());
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const method = form.elements.method.value;
      if (method === 'crypto' && !cryptoAvailable()) return;
      const choice = method === 'card' ? form.elements.cardChoice.value : '';
      if (choice === 'new') applyCardValidity(form);
      if (!validate(form)) return;
      data.method = method;
      data.card = null;
      if (choice === 'new') {
        try {
          const meta = await gateway.tokenizeCard(readRawCard(form));
          data.card = form.elements.saveCard.checked ? await saveMethod(userId, meta) : meta;
        } catch (error) {
          formError(form, error.message);
          return;
        } finally {
          clearCard(form);
        }
      } else if (choice) {
        data.card = saved.find((m) => m.id === choice);
      }
      reviewStep();
    });
  }

  function reviewStep() {
    const lines = summarise(data);
    show(html`${header(2)}<form novalidate class="stack"><h2 tabindex="-1">Review</h2>
      <dl class="summary">${lines.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}<div><dt>Payment method</dt><dd>${methodName(data)}</dd></div></dl>
      <p class="hint sim-note">${REMOTE ? 'This uses your Kap Bucks balance. The server checks your balance and records the change. No card or bank payment is made.' : 'Simulated payment. No money leaves your account and nothing is charged by a bank or card network. Card numbers and security codes are not stored.'}</p>
      <div class="actions"><button type="button" class="button button-quiet" data-back>Back</button><button class="button">${confirmLabel}</button></div></form>`);
    const form = $('form', container);
    $('[data-back]', form).addEventListener('click', methodStep);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const submit = event.submitter;
      if (submit?.disabled) return;
      if (submit) submit.disabled = true;
      try {
        const result = await confirm({ ...data, fields: data.fields });
        show(html`<div class="confirmation">${done(result, data)}<p class="hint sim-note">${REMOTE ? 'Recorded by the server in your Kap Bucks history.' : 'Simulated payment. No real money was charged.'}</p></div>`);
        config.after?.();
      } catch (error) {
        if (submit) submit.disabled = false;
        formError(form, error.message);
      }
    });
  }

  amountStep(true);
}
