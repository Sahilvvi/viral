// Shared behaviour for every page (homepage included): mobile menu, header auth state,
// newsletter, scroll reveals and filter chips.
import { configured, currentUser, subscribe } from './supabase.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------------- mobile menu
const menuBtn = $('[data-menu-btn]');
if (menuBtn) {
  const toggle = (open) => {
    document.body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  };
  menuBtn.addEventListener('click', () => toggle(!document.body.classList.contains('menu-open')));
  $$('#mobileMenu a').forEach((a) => a.addEventListener('click', () => toggle(false)));
  addEventListener('keydown', (e) => e.key === 'Escape' && toggle(false));
}

// ---------------- sticky header on inner pages (the homepage handles its own in main.js)
const nav = $('#nav');
if (nav && document.body.classList.contains('page')) {
  const onScroll = () => nav.classList.toggle('solid', scrollY > 10);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ---------------- header: swap Log in / Get started for Dashboard when signed in
if (configured) {
  currentUser().then((u) => {
    if (!u) return;
    $$('[data-guest]').forEach((el) => (el.hidden = true));
    $$('[data-user]').forEach((el) => (el.hidden = false));
  }).catch(() => {});
}

// ---------------- reveal on scroll
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('.rv').forEach((el) => io.observe(el));

// ---------------- filter chips: <div class="filters" data-filter="#grid"> + items with data-tags="a b"
$$('[data-filter]').forEach((bar) => {
  const items = $$(bar.dataset.filter + ' [data-tags]');
  bar.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    $$('.chip', bar).forEach((c) => c.classList.toggle('on', c === chip));
    const f = chip.dataset.f;
    items.forEach((it) => {
      const show = f === 'all' || it.dataset.tags.split(' ').includes(f);
      it.toggleAttribute('data-hide', !show);
      if (show) it.classList.add('in');
    });
  });
});

// ---------------- helpers for forms
export function msg(el, text, ok) {
  if (!el) return;
  el.textContent = text;
  el.className = 'form-msg ' + (ok ? 'ok' : 'err');
}

// ---------------- newsletter (footer)
$$('[data-newsletter]').forEach((form) => {
  const out = form.parentElement.querySelector('.form-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = form.email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg(out, 'Please enter a valid email.', false);
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      await subscribe(email, location.pathname);
      form.reset();
      msg(out, "You're in. First issue lands next month.", true);
    } catch (err) {
      msg(out, err.message || 'Something went wrong — please try again.', false);
    } finally { btn.disabled = false; }
  });
});
