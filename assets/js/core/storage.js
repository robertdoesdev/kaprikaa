// The only module that touches browser storage.
const memory = new Map();

export function read(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export function write(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (error && error.name === 'QuotaExceededError') {
      throw new Error('Browser storage is full. Remove some uploaded photos or reset the app data.');
    }
    memory.set(key, value);
  }
}

export function remove(key) {
  try { window.localStorage.removeItem(key); } catch { memory.delete(key); }
}
