// Safe HTML templates: every interpolated value is escaped unless it is itself a template.
class Safe {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => escapes[c]);

function render(value) {
  if (Array.isArray(value)) return value.map(render).join('');
  if (value instanceof Safe) return value.value;
  if (value === false || value === null || value === undefined) return '';
  return esc(value);
}

export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + render(values[i - 1]) + s));
export const raw = (value) => new Safe(value);

export const root = () => document.body.dataset.root || '';
export const url = (path) => `${root()}${path}`;
export const param = (name) => new URLSearchParams(window.location.search).get(name) || '';
export const $ = (selector, scope = document) => scope.querySelector(selector);
export const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
export const go = (path) => window.location.assign(url(path));

export function mount(target, template) {
  const element = typeof target === 'string' ? $(target) : target;
  if (element) element.innerHTML = String(template);
  return element;
}
