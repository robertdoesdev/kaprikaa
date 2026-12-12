export const uid = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();
export const nowIso = () => new Date().toISOString();
export const HOUR = 3600000;
export const DAY = 24 * HOUR;
export const fromNow = (ms) => new Date(Date.now() + ms).toISOString();

export const naira = (amount) => `₦${Math.round(Number(amount) || 0).toLocaleString('en-NG')}`;
export const kap = (amount) => `${naira(amount)} Kap Bucks`;

export function dateLabel(iso, withTime = false) {
  if (!iso) return 'Not set';
  const options = { day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) Object.assign(options, { hour: 'numeric', minute: '2-digit' });
  return new Date(iso).toLocaleString('en-NG', options);
}

export function ago(iso) {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const steps = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [2592000, 'month'], [31536000, 'year']];
  let chosen = steps[0];
  for (const step of steps) if (seconds >= step[0]) chosen = step;
  const count = Math.floor(seconds / chosen[0]);
  return `${count} ${chosen[1]}${count === 1 ? '' : 's'} ago`;
}

export const plural = (count, word, many) => `${count} ${count === 1 ? word : many || `${word}s`}`;

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function positiveInt(value, label, max = 1000000) {
  const number = Number(value);
  assert(Number.isInteger(number) && number > 0, `${label} must be a whole number above zero.`);
  assert(number <= max, `${label} cannot be more than ${max.toLocaleString()}.`);
  return number;
}

export function required(value, label, max = 2000) {
  const text = String(value ?? '').trim();
  assert(text, `${label} is required.`);
  assert(text.length <= max, `${label} is too long.`);
  return text;
}
