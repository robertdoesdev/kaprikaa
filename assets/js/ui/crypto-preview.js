// Read only preview of the planned cryptocurrency option. Driven by core/payments-config.js.
import { html } from './dom.js';
import { PAYMENTS } from '../core/payments-config.js';
import { cryptoAvailable } from '../core/payment-gateway.js';

export function cryptoPreview() {
  const { assets, providers, steps } = PAYMENTS.crypto;
  return html`<div class="crypto-preview">
    ${cryptoAvailable() ? '' : html`<p class="notice notice-warn"><strong>Integration preview.</strong> Cryptocurrency payments are not connected yet. Nothing can be paid here, and no crypto payment will be started, recorded or credited. Choose another method to continue.</p>`}
    <h3>Planned supported currencies</h3>
    <ul class="plain-list">${assets.map((a) => html`<li><strong>${a.symbol}</strong> ${a.name} <span class="muted">on ${a.networks.join(', ')}</span></li>`)}</ul>
    <h3>Planned exchanges and payment providers</h3>
    <ul class="plain-list">${providers.map((p) => html`<li><strong>${p.name}</strong> <span class="muted">${p.kind}</span> <span class="tag">${cryptoAvailable() ? 'Available' : 'Not connected'}</span></li>`)}</ul>
    <h3>How it will work</h3>
    <ol>${steps.map((s) => html`<li>${s}</li>`)}</ol>
  </div>`;
}
