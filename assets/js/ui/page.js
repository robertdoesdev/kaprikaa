// Page bootstrap: auth guard, shared layout, rendering and event delegation.
import { $, url, mount } from './dom.js';
import { mountShell } from './shell.js';
import { restoreSession, currentUser } from '../core/auth.js';
import { toast, showFlash, confirmDialog } from './feedback.js';
import { validate, formError } from './forms.js';
import { hydratePhotos } from './images.js';

export async function page({ protect = false, admin = false, render, actions = {}, forms = {}, changes = {} }) {
  await restoreSession();
  const user = currentUser();
  const needsSignIn = protect || document.body.dataset.protected === 'true';
  if ((needsSignIn || admin) && !user) {
    const next = window.location.pathname.split('/').slice(document.body.dataset.root ? -2 : -1).join('/') + window.location.search;
    window.location.replace(`${url('login.html')}?next=${encodeURIComponent(next)}`);
    return false;
  }
  const app = $('#app');
  const refresh = () => {
    mountShell(currentUser());
    if (admin && !currentUser()?.isAdmin) {
      mount(app, '<div class="empty"><h2>Moderator access only</h2><p>Sign in with a moderator account to use these tools.</p></div>');
      return;
    }
    if (render) mount(app, render(currentUser()));
    hydratePhotos();
  };
  refresh();
  showFlash();

  const run = async (task, form) => {
    try {
      const outcome = await task();
      if (outcome !== false) refresh();
    } catch (error) {
      if (form?.isConnected) formError(form, error.message);
      else toast(error.message, 'error');
    }
  };

  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || !actions[button.dataset.action]) return;
    event.preventDefault();
    if (button.dataset.confirm && !await confirmDialog(button.dataset.confirm)) return;
    run(() => actions[button.dataset.action](button, currentUser()));
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    if (!validate(form) || form.dataset.busy) return;
    form.dataset.busy = 'true';
    const submitter = event.submitter;
    if (submitter) submitter.disabled = true;
    await run(() => forms[form.dataset.form](new FormData(form), form, currentUser(), submitter), form);
    delete form.dataset.busy;
    if (submitter?.isConnected) submitter.disabled = false;
  });

  document.addEventListener('change', (event) => {
    const element = event.target.closest('[data-change]');
    if (element && changes[element.dataset.change]) run(() => changes[element.dataset.change](element, currentUser()));
  });
  return true;
}

export const needUser = (user) => {
  if (user) return true;
  window.location.assign(`${url('login.html')}?next=${encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search)}`);
  return false;
};
