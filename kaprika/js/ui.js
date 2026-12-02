export function toast(msg) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 4000);
}
export function initNav() {
  const b = document.querySelector('[data-burger]'), nl = document.getElementById('nl');
  b?.addEventListener('click', () => { const o = nl.classList.toggle('open'); b.setAttribute('aria-expanded', o); });
  const dds = [...document.querySelectorAll('[data-dd]')];
  const closeAll = () => dds.forEach(d => { d.nextElementSibling.classList.remove('open'); d.setAttribute('aria-expanded', false); });
  dds.forEach(d => d.addEventListener('click', e => { e.stopPropagation(); const m = d.nextElementSibling, was = m.classList.contains('open'); closeAll(); m.classList.toggle('open', !was); d.setAttribute('aria-expanded', !was); }));
  document.addEventListener('click', closeAll);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeAll(); nl?.classList.remove('open'); } });
}
export function initTabs() {
  const tabs = [...document.querySelectorAll('[data-tab]')]; if (!tabs.length) return;
  const show = i => { tabs.forEach(t => t.setAttribute('aria-selected', t.dataset.tab === String(i)));
    document.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== String(i)); };
  tabs.forEach((t, i) => { t.addEventListener('click', () => show(t.dataset.tab));
    t.addEventListener('keydown', e => { const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
      if (n !== null && tabs[n]) { tabs[n].focus(); show(n); } }); });
}
export function initRail() {
  const r = document.getElementById('rail'); if (!r) return;
  const c = document.getElementById('cnt'), n = r.children.length, w = () => r.children[0].getBoundingClientRect().width + 18;
  const upd = () => { c.textContent = (Math.min(n - 1, Math.round(r.scrollLeft / w())) + 1) + '/' + n; };
  document.getElementById('next').onclick = () => r.scrollBy({ left: w(), behavior: 'smooth' });
  document.getElementById('prev').onclick = () => r.scrollBy({ left: -w(), behavior: 'smooth' });
  r.addEventListener('scroll', upd, { passive: true });
}
