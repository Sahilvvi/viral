// On narrow or short viewports, a small arrival control opens the in-place contact form.
(() => {
  const prompt = document.getElementById('vx-contact-prompt');
  const launcher = document.getElementById('vx-contact-launcher');
  if (!prompt || !launcher) return;
  const openButton = launcher.querySelector('[data-contact-prompt-open]');
  const heading = document.getElementById('vx-contact-prompt-title');
  const small = matchMedia('(max-width: 600px), (max-height: 620px)');
  const sessionKey = 'viralx-contact-popup-seen-v2';
  try { if (sessionStorage.getItem(sessionKey)) return; } catch { /* optional storage */ }

  let shown = false, manuallyOpened = false, dismissed = false, loading = false;
  const markSeen = () => {
    try { sessionStorage.setItem(sessionKey, '1'); } catch { /* optional storage */ }
  };
  const setTop = () => {
    if (!small.matches) return;
    const nav = document.getElementById('nav');
    if (nav) launcher.style.setProperty('--vx-contact-launcher-top', Math.max(8, Math.ceil(nav.getBoundingClientRect().bottom + 8)) + 'px');
  };
  const loadForm = () => {
    if (loading) return;
    loading = true;
    import('/js/contact.js?v=popup-2').catch(() => {
      prompt.querySelector('[role="status"]').textContent = 'The quick form could not load. Please use the full contact page.';
    });
  };
  const render = () => {
    const open = shown && !dismissed && (!small.matches || manuallyOpened);
    launcher.hidden = !shown || dismissed || !small.matches || open;
    prompt.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
    setTop();
    if (open) loadForm();
  };
  const start = () => {
    if (document.visibilityState !== 'visible') return;
    shown = true;
    render();
    markSeen();
    document.removeEventListener('visibilitychange', start);
  };
  const dismiss = () => {
    const wasInside = prompt.contains(document.activeElement) || launcher.contains(document.activeElement);
    dismissed = true;
    render();
    if (wasInside) document.querySelector('[data-contact-prompt-return]')?.focus({ preventScroll: true });
  };
  const closeForm = () => {
    if (!small.matches) return dismiss();
    manuallyOpened = false;
    render();
    openButton.focus({ preventScroll: true });
  };
  openButton.addEventListener('click', () => {
    manuallyOpened = true;
    render();
    heading.focus({ preventScroll: true });
  });
  launcher.querySelector('[data-contact-launcher-close]').addEventListener('click', dismiss);
  prompt.querySelector('[data-contact-prompt-close]').addEventListener('click', closeForm);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || document.body.classList.contains('menu-open')) return;
    if (!prompt.hidden) closeForm();
    else if (!launcher.hidden && launcher.contains(document.activeElement)) dismiss();
  });
  // Preserve a form that someone is already using when rotating or resizing.
  prompt.addEventListener('input', () => { manuallyOpened = true; });
  small.addEventListener('change', render);
  window.addEventListener('resize', setTop, { passive: true });
  document.addEventListener('visibilitychange', start);
  start();
})();
