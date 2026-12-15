// Accessible validation: messages sit next to the field and are announced.
import { $, $$, mount, html } from './dom.js';

let sequence = 0;

export const field = (label, name, control, hint = '') => html`<div class="field"><label for="f-${name}">${label}</label>${hint ? html`<p class="hint">${hint}</p>` : ''}${control}</div>`;
export const input = (name, { type = 'text', value = '', required = true, attrs = '' } = {}) =>
  html`<input id="f-${name}" name="${name}" type="${type}" value="${value}" ${required ? html`required` : ''} ${rawAttrs(attrs)}>`;
export const textarea = (name, { value = '', required = true, rows = 4, max = 1500 } = {}) =>
  html`<textarea id="f-${name}" name="${name}" rows="${rows}" maxlength="${max}" ${required ? html`required` : ''}>${value}</textarea>`;
export const select = (name, options, { value = '', required = true, placeholder = 'Choose one' } = {}) =>
  html`<select id="f-${name}" name="${name}" ${required ? html`required` : ''}><option value="">${placeholder}</option>${options.map((o) => {
    const [key, label] = Array.isArray(o) ? o : [o, o];
    return html`<option value="${key}" ${key === value ? html`selected` : ''}>${label}</option>`;
  })}</select>`;

function rawAttrs(attrs) {
  return Object.entries(attrs || {}).map(([key, value]) => html` ${key}="${value}"`);
}

function message(element) {
  const { validity } = element;
  if (validity.valueMissing) return 'This field is required.';
  if (validity.typeMismatch) return element.type === 'email' ? 'Enter a valid email address.' : 'Check this value.';
  if (validity.tooShort) return `Use at least ${element.minLength} characters.`;
  if (validity.rangeUnderflow) return `The smallest value is ${element.min}.`;
  if (validity.rangeOverflow) return `The largest value is ${element.max}.`;
  if (validity.stepMismatch) return 'Enter a whole number.';
  return element.validationMessage;
}

export function validate(form) {
  let first = null;
  for (const element of $$('input, select, textarea', form)) {
    const holder = element.closest('.field') || element.parentElement;
    $('.field-error', holder)?.remove();
    element.removeAttribute('aria-invalid');
    element.removeAttribute('aria-describedby');
    if (element.checkValidity()) continue;
    sequence += 1;
    const note = document.createElement('p');
    note.className = 'field-error';
    note.id = `error-${sequence}`;
    note.textContent = message(element);
    holder.append(note);
    element.setAttribute('aria-invalid', 'true');
    element.setAttribute('aria-describedby', note.id);
    first ||= element;
  }
  first?.focus();
  return !first;
}

export function formError(form, text) {
  let box = $('.form-error', form);
  if (!box) {
    box = document.createElement('p');
    box.className = 'form-error';
    box.setAttribute('role', 'alert');
    form.prepend(box);
  }
  mount(box, html`${text}`);
  box.scrollIntoView({ block: 'nearest' });
}
