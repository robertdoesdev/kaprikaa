// A small, dismissible prompt that appears after a qualifying interaction is completed
// (a confirmed collection, a received meal or a completed trade). Dismissing it never loses the
// review: the same pending reviews stay listed under Reviews and ratings on the profile.
import { html, mount, url } from './dom.js';
import { toast } from './feedback.js';
import { getState } from '../core/store.js';
import { completedInteractions, leaveReview } from '../domain/reviews.js';
import { read, write } from '../core/storage.js';
import { userName } from './components.js';
import { plural } from '../core/util.js';

// Only interactions finished in the last half hour trigger the popup. Older ones wait quietly on the profile.
const RECENT = 30 * 60 * 1000;
const KEY = (userId) => `kaprika:review-dismissed:${userId}`;
const dismissed = (userId) => new Set(read(KEY(userId)) || []);

export function maybePromptReview(user) {
  if (!user || document.querySelector('dialog[open]') || /profile\.html$/.test(window.location.pathname) && window.location.hash === '#reviews') return;
  const state = getState();
  const skip = dismissed(user.id);
  const waiting = completedInteractions(state, user.id)
    .filter((x) => Date.now() - new Date(x.at).getTime() < RECENT && !state.reviews.some((r) => r.refId === x.refId && r.byId === user.id) && !skip.has(x.refId));
  const item = waiting[0];
  if (!item) return;
  const dialog = document.body.appendChild(document.createElement('dialog'));
  dialog.className = 'dialog review-prompt';
  dialog.setAttribute('aria-labelledby', 'review-prompt-title');
  mount(dialog, html`<form method="dialog" class="stack" novalidate>
    <h2 id="review-prompt-title">How did it go?</h2>
    <p>${item.label}: ${item.title}, with ${userName(item.otherId)}.</p>
    <div class="field"><label>Rating<select name="rating" required><option value="">Choose a rating</option>${[5, 4, 3, 2, 1].map((n) => html`<option value="${n}">${plural(n, 'star')}</option>`)}</select></label></div>
    <div class="field"><label>Review (optional)<textarea name="text" rows="2" maxlength="400"></textarea></label></div>
    <p class="hint">${waiting.length > 1 ? `${waiting.length - 1} more waiting. ` : ''}Not now? You can come back any time from <a href="${url(`app/profile.html?ref=${item.refId}#reviews`)}">Reviews and ratings</a> on your profile.</p>
    <div class="actions"><button type="button" class="button button-quiet" data-later>Not now</button><button class="button" value="send">Leave a Review</button></div>
    <p class="field-error" role="alert" data-error hidden></p></form>`);
  const form = dialog.querySelector('form');
  const later = () => { write(KEY(user.id), [...dismissed(user.id), item.refId]); dialog.close(); };
  dialog.querySelector('[data-later]').addEventListener('click', later);
  dialog.addEventListener('cancel', () => write(KEY(user.id), [...dismissed(user.id), item.refId]));
  dialog.addEventListener('close', () => dialog.remove());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const error = form.querySelector('[data-error]');
    if (!data.get('rating')) { error.textContent = 'Choose a rating first.'; error.hidden = false; return; }
    try {
      await leaveReview(user.id, item.refId, data.get('rating'), data.get('text'));
      dialog.close();
      toast('Review posted.');
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
    }
  });
  dialog.showModal();
}
