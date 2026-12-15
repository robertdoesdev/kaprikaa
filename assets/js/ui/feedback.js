import { html, mount, $ } from './dom.js';

export function toast(message, kind = 'success') {
  let region = $('#toasts');
  if (!region) {
    region = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'toasts' }));
    region.setAttribute('aria-live', 'polite');
  }
  const item = region.appendChild(Object.assign(document.createElement('p'), { className: `toast toast-${kind}`, textContent: message }));
  setTimeout(() => item.remove(), 5000);
}

// A message to show after moving to another page.
export const flash = (message) => sessionStorageSet(message);
function sessionStorageSet(message) { try { sessionStorage.setItem('kaprika:flash', message); } catch { /* optional */ } }
export function showFlash() {
  try {
    const message = sessionStorage.getItem('kaprika:flash');
    if (message) { sessionStorage.removeItem('kaprika:flash'); toast(message); }
  } catch { /* optional */ }
}

export function confirmDialog(message, confirmLabel = 'Confirm') {
  return new Promise((resolve) => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.className = 'dialog';
    mount(dialog, html`<form method="dialog"><p>${message}</p><div class="actions"><button class="button button-quiet" value="no">Go back</button><button class="button" value="yes">${confirmLabel}</button></div></form>`);
    dialog.addEventListener('close', () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); });
    dialog.showModal();
  });
}
