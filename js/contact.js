const form = document.querySelector('form[data-viralx-contact], #contactPageForm');
const status = form.querySelector('#contactMsg');
const submit = form.querySelector('[type=submit]');
const field = form.querySelector('#contactVerification');
const fromPopup = form.dataset.source === 'home-popup';
const fromSaas = !fromPopup && new URLSearchParams(location.search).get('source') === 'saas-demo';
const group = (key) => form.querySelectorAll('[data-group="' + key + '"] .chip');
const selection = (key) => [...group(key)].filter((chip) => chip.classList.contains('on')).map((chip) => chip.textContent.trim());

function notice(message, type = '') {
  status.className = 'form-msg' + (type ? ' ' + type : '');
  status.textContent = message;
}
if (fromSaas) {
  form.elements.message.placeholder = 'Share a product link or Loom, the workflow viewers should see, and your target launch date.';
  const hint = form.querySelector('[data-saas-brief]');
  if (hint) hint.hidden = false;
  group('category').forEach((chip) => chip.classList.toggle('on', chip.textContent.trim() === 'App / SaaS'));
  group('platforms').forEach((chip) => chip.classList.remove('on'));
}
const syncSelected = () => {
  form.querySelectorAll('.chips.pick .chip').forEach((chip) => chip.setAttribute('aria-pressed', String(chip.classList.contains('on'))));
};
syncSelected();
form.querySelectorAll('.chips.pick').forEach((list) => {
  list.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    if (list.dataset.multi) chip.classList.toggle('on');
    else list.querySelectorAll('.chip').forEach((other) => other.classList.toggle('on', other === chip));
    syncSelected();
  });
});

let token = '', widget = null, sending = false, mode = 'loading';
notice('Checking whether secure online submission is available…');
function verification() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    // This script is inserted dynamically; render only after it has loaded.
    script.onload = () => typeof window.turnstile?.render === 'function'
      ? resolve() : reject(new Error('Turnstile renderer did not load'));
    script.onerror = reject;
    document.head.append(script);
  });
}
async function configure() {
  try {
    const res = await fetch('/api/contact', { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error();
    const settings = await res.json();
    if (!settings.enabled || !settings.siteKey) throw new Error();
    await Promise.race([verification(), new Promise((_, reject) => setTimeout(reject, 10000))]);
    mode = 'online';
    field.hidden = false;
    widget = window.turnstile.render(field, {
      sitekey: settings.siteKey,
      action: 'contact',
      size: fromPopup ? 'compact' : 'normal',
      'response-field': false,
      callback(value) { token = value; },
      'expired-callback'() { token = ''; },
      'error-callback'() { token = ''; notice('Verification could not load. Retry or use the email link on this page.', 'err'); },
    });
    submit.disabled = false;
  } catch {
    mode = 'draft';
    field.hidden = true;
    submit.textContent = 'Open email draft';
    submit.disabled = false;
    notice('Online submission is unavailable. This opens a draft you still need to send.');
  }
}
void configure();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending || mode === 'loading' || !form.reportValidity()) return;
  const data = new FormData(form);
  const lead = {
    name: String(data.get('name') || '').trim(), email: String(data.get('email') || '').trim(),
    phone: String(data.get('phone') || '').trim(),
    company: String(data.get('company') || '').trim(), message: String(data.get('message') || '').trim(),
    launchDate: String(data.get('launch_date') || ''), budget: String(data.get('budget') || ''),
    category: selection('category')[0] || '', platforms: selection('platforms'),
    source: fromPopup ? 'home-popup' : fromSaas ? 'saas-demo' : 'contact-page',
  };
  if (!lead.name) return notice('Please enter your name.', 'err');
  if (lead.phone && (!/^\+?[0-9(). -]+$/.test(lead.phone) || !/^\d{7,15}$/.test(lead.phone.replace(/\D/g, '')))) {
    notice('Enter a valid phone number or leave it blank.', 'err');
    form.elements.phone?.focus();
    return;
  }
  if (mode === 'draft') {
    const text = Object.entries(lead).filter(([, value]) => value.length)
      .map(([key, value]) => key + ': ' + (Array.isArray(value) ? value.join(', ') : value)).join('\n');
    location.href = 'mailto:hello@viralx.in?subject=New%20ViralX%20brief&body=' + encodeURIComponent(text);
    notice('Send the draft from your email app to finish. If it did not open, use the email link on this page.');
    return;
  }
  if (!token) return notice('Please complete the spam check first.', 'err');
  sending = true;
  submit.disabled = true;
  notice('Sending your brief…');
  try {
    const res = await fetch('/api/contact', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...lead, consent: data.has('consent'), token }),
      signal: AbortSignal.timeout(20000),
    });
    const result = await res.json();
    if (!res.ok || !result.ok) {
      notice(result.error || 'Delivery could not be confirmed. Try again or use the email link.', 'err');
      return;
    }
    form.reset();
    notice('Thanks. Your brief was sent to ViralX.', 'ok');
  } catch {
    notice('Delivery could not be confirmed. Try again or use the email link.', 'err');
  } finally {
    sending = false;
    submit.disabled = false;
    token = '';
    if (widget !== null) window.turnstile.reset(widget);
  }
});
