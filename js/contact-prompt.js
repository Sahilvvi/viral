// A homepage-only, non-modal contact prompt. The normal Contact links work without this script.
(() => {
  const prompt = document.getElementById('vx-contact-prompt');
  if (!prompt) return;
  const closeButton = prompt.querySelector('[data-contact-prompt-close]');
  const sessionKey = 'viralx-contact-popup-seen-v2';
  try {
    if (sessionStorage.getItem(sessionKey)) return;
  } catch {
    // Private or restricted storage must never stop the rest of the page.
  }

  const markSeen = () => {
    try { sessionStorage.setItem(sessionKey, '1'); } catch { /* optional storage */ }
  };
  const show = () => {
    if (document.visibilityState !== 'visible') return;
    prompt.hidden = false;
    import('/js/contact.js?v=popup-2').catch(() => {
      const status = prompt.querySelector('[role="status"]');
      status.textContent = 'The quick form could not load. Please use the full contact page.';
    });
    markSeen();
    document.removeEventListener('visibilitychange', show);
  };
  const dismiss = () => {
    const focusWasInside = prompt.contains(document.activeElement);
    prompt.hidden = true;
    if (focusWasInside) document.querySelector('[data-contact-prompt-return]')?.focus({ preventScroll: true });
  };
  closeButton.addEventListener('click', dismiss);
  prompt.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismiss();
  });
  document.addEventListener('visibilitychange', show);
  show();
})();
