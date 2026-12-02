import { api } from './api/index.js';
import { NotConnectedError } from './api/client.js';
import { initNav, initTabs, initRail, toast } from './ui.js';
initNav(); initTabs(); initRail();
document.querySelectorAll('form[data-api]').forEach(f => f.addEventListener('submit', async e => {
  e.preventDefault();
  const [group, fn] = f.dataset.api.split('.');
  try { await api[group][fn](Object.fromEntries(new FormData(f))); toast('Done.'); }
  catch (err) { toast(err instanceof NotConnectedError ? 'Backend not connected yet. Nothing was saved or charged.' : 'Something went wrong. Check the form and try again.'); }
}));
