// Sign up, sign in, recovery, verification and onboarding.
import { page } from '../ui/page.js';
import { html, mount, url, param, go, root } from '../ui/dom.js';
import { field, input, select } from '../ui/forms.js';
import { linkButton } from '../ui/components.js';
import { flash } from '../ui/feedback.js';
import { mode, signIn, signUp, requestReset, resetPassword, readAuthRedirect, currentUser } from '../core/auth.js';
import { SAMPLE_PASSWORD, LOCATIONS } from '../core/seed.js';
import { finishOnboarding } from '../domain/users.js';

const name = document.body.dataset.page;
const absolute = (path) => new URL(url(path), window.location.href).href;

// Only same site relative paths are allowed after sign in.
function nextPage(fallback = 'app/dashboard.html') {
  const next = param('next');
  return /^(app|create|partner|support|admin)?\/?[a-z0-9-]+\.html(\?[a-z0-9_=&-]*)?$/i.test(next) ? next : fallback;
}

const password = (id, auto) => input(id, { type: 'password', attrs: { autocomplete: auto, ...(auto === 'new-password' ? { minlength: 8 } : {}) } });
const INTERESTS = ['Request food support', 'Give away food', 'Exchange food', 'Find surplus deals', 'Sponsor meals', 'Run a food business', 'Support other people'];

let redirect = {};

const views = {
  login(user) {
    if (user) return html`<p>You are signed in as ${user.name}.</p>${linkButton('Go to dashboard', 'app/dashboard.html', 'button-block')}`;
    return html`<form data-form="login" class="stack" novalidate>
      ${field('Email', 'email', input('email', { type: 'email', attrs: { autocomplete: 'email' } }))}
      ${field('Password', 'password', password('password', 'current-password'))}
      <button class="button button-block">Sign in</button></form>
      <p><a href="${url('forgot-password.html')}">Forgot your password?</a></p><p>New to KAPRIKA? <a href="${url('signup.html')}${param('next') ? `?next=${encodeURIComponent(param('next'))}` : ''}">Create an account</a></p>
      ${mode === 'local' ? html`<div class="notice"><p><strong>Local accounts</strong> are on because Supabase is not configured. Sample sign ins, password ${SAMPLE_PASSWORD}:</p><p>ada@kaprika.local (member), tunde@kaprika.local (second member), admin@kaprika.local (moderator)</p></div>` : ''}`;
  },
  signup: (user) => (user ? html`<p>You already have an account open.</p>${linkButton('Go to dashboard', 'app/dashboard.html', 'button-block')}` : html`<form data-form="signup" class="stack" novalidate>
    ${field('Full name', 'name', input('name', { attrs: { autocomplete: 'name', maxlength: 80 } }))}
    ${field('Email', 'email', input('email', { type: 'email', attrs: { autocomplete: 'email' } }))}
    ${field('Password', 'password', password('password', 'new-password'), 'At least 8 characters with a letter and a number.')}
    <label class="check"><input type="checkbox" name="terms" required> <span>I accept the <a href="${url('support/terms.html')}">terms</a> and <a href="${url('support/privacy.html')}">privacy notice</a>.</span></label>
    <button class="button button-block">Create account</button></form><p>Already have an account? <a href="${url('login.html')}">Sign in</a></p>`),
  'forgot-password': () => html`<form data-form="forgot" class="stack" novalidate>${field('Email', 'email', input('email', { type: 'email', attrs: { autocomplete: 'email' } }))}<button class="button button-block">Send reset instructions</button></form><p><a href="${url('login.html')}">Back to sign in</a></p>`,
  'reset-password': () => {
    if (redirect.error) return html`<p class="form-error" role="alert">${redirect.error}</p><p><a href="${url('forgot-password.html')}">Request a new link</a></p>`;
    if (mode === 'supabase' && !redirect.recoveryToken) return html`<p>Open this page using the link in your reset email.</p><p><a href="${url('forgot-password.html')}">Request a link</a></p>`;
    return html`<form data-form="reset" class="stack" novalidate>
      ${mode === 'local' ? html`${field('Email', 'email', input('email', { type: 'email', value: param('email') }))}${field('Reset code', 'code', input('code', { attrs: { inputmode: 'numeric' } }))}` : ''}
      ${field('New password', 'password', password('password', 'new-password'), 'At least 8 characters with a letter and a number.')}
      <button class="button button-block">Set new password</button></form>`;
  },
  'verify-email': (user) => {
    if (redirect.error) return html`<p class="form-error" role="alert">${redirect.error}</p>${linkButton('Sign up again', 'signup.html')}`;
    if (user) return html`<p>Your email is confirmed and you are signed in.</p>${linkButton('Continue', 'onboarding.html', 'button-block')}`;
    return mode === 'local' ? html`<p>Local accounts do not need email verification.</p>${linkButton('Sign in', 'login.html', 'button-block')}`
      : html`<p>We sent a confirmation link to your email. Open it on this device to finish creating your account.</p>${linkButton('Sign in', 'login.html', 'button-block')}`;
  },
  onboarding: (user) => html`<form data-form="onboarding" class="stack" novalidate>
    ${field('Where are you?', 'location', select('location', LOCATIONS, { value: user.location }))}
    <fieldset><legend>What would you like to do? Choose any. You can do all of them later.</legend>${INTERESTS.map((i) => html`<label class="check"><input type="checkbox" name="interests" value="${i}" ${user.interests.includes(i) ? html`checked` : ''}> <span>${i}</span></label>`)}</fieldset>
    <button class="button button-block">Finish</button></form><p><a href="${url('app/dashboard.html')}">Skip for now</a></p>`
};

(async () => {
  if (name === 'verify-email' || name === 'reset-password') {
    try { redirect = await readAuthRedirect(); } catch (error) { redirect = { error: error.message }; }
  }
  await page({
    protect: name === 'onboarding',
    render: views[name],
    forms: {
      login: async (data) => { await signIn(data.get('email'), data.get('password')); go(nextPage()); return false; },
      signup: async (data) => {
        const result = await signUp(Object.fromEntries(data), param('ref'), absolute('verify-email.html'));
        go(result.needsVerification ? 'verify-email.html' : 'onboarding.html');
        return false;
      },
      forgot: async (data) => {
        const email = data.get('email');
        const result = await requestReset(email, absolute('reset-password.html'));
        mount('#app', result.code
          ? html`<div class="notice"><p>Local accounts have no email service, so your reset code is shown here. It lasts 15 minutes.</p><p class="code">${result.code}</p></div>${linkButton('Enter code', `reset-password.html?email=${encodeURIComponent(email)}`, 'button-block')}`
          : html`<p>If an account exists for that email, a reset link is on its way.</p>${linkButton('Back to sign in', 'login.html', 'button-block')}`);
        return false;
      },
      reset: async (data) => {
        await resetPassword({ ...Object.fromEntries(data), token: redirect.recoveryToken });
        flash('Password updated. Sign in with your new password.');
        go('login.html');
        return false;
      },
      onboarding: async (data, form, user) => {
        await finishOnboarding(user.id, { location: data.get('location'), interests: data.getAll('interests') });
        flash('Welcome to KAPRIKA.');
        go('app/dashboard.html');
        return false;
      }
    }
  });
})();
