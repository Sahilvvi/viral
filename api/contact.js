const { createHash } = require('node:crypto');

const noCache = { 'Cache-Control': 'no-store' };
const allowed = {
  category: ['Gadget', 'Beauty', 'Audio', 'Beverage', 'App / SaaS', 'Something else'],
  platforms: ['Instagram', 'YouTube', 'TikTok', 'LinkedIn', 'Ads', 'Website'],
  budget: ['Under ₹50,000', '₹50,000 – ₹1,50,000', '₹1,50,000 – ₹5,00,000', '₹5,00,000+', 'International (USD)'],
};
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
const sameOrigin = (req) => {
  const host = String(req.headers.host || '').toLowerCase();
  const hosts = ['viralx.in', 'www.viralx.in', process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
    .filter(Boolean).map((item) => item.toLowerCase());
  return hosts.includes(host) && req.headers.origin === 'https://' + host;
};
const send = (res, code, body) => {
  for (const [key, value] of Object.entries(noCache)) res.setHeader(key, value);
  return res.status(code).json(body);
};
const config = () => ({
  apiKey: process.env.RESEND_API_KEY?.trim(),
  to: process.env.CONTACT_TO_EMAIL?.trim(),
  from: process.env.CONTACT_FROM_EMAIL?.trim(),
  siteKey: process.env.TURNSTILE_SITE_KEY?.trim(),
  secret: process.env.TURNSTILE_SECRET_KEY?.trim(),
});
const enabled = (c) => Boolean(c.apiKey && c.secret && c.siteKey && c.to && emailPattern.test(c.to) && c.from && emailPattern.test(c.from));
const short = (v, max) => typeof v === 'string' && v.length <= max ? v.trim() : null;
const validDate = (value) => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
function parseLead(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!data || typeof data !== 'object' || Array.isArray(data) || Buffer.byteLength(JSON.stringify(data)) > 16000) return null;
  const name = short(data.name, 200), email = short(data.email, 254);
  const phone = short(data.phone ?? '', 32);
  if (phone === null || (phone && (!/^\+?[0-9(). -]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))))) return null;
  const company = short(data.company ?? '', 200), message = short(data.message ?? '', 3000);
  const launchDate = short(data.launchDate ?? '', 10);
  const category = data.category == null ? '' : data.category;
  const budget = data.budget == null ? '' : data.budget;
  const platforms = data.platforms ?? [];
  const token = short(data.token, 2048);
  const source = ['saas-demo', 'home-popup'].includes(data.source) ? data.source : 'contact-page';
  if (!name || !email || !emailPattern.test(email) || /[\r\n]/.test(email) || company === null || message === null ||
      (source === 'home-popup' && !message) || !token || data.consent !== true || (category && !allowed.category.includes(category)) ||
      (budget && !allowed.budget.includes(budget)) || !Array.isArray(platforms) ||
      platforms.length > allowed.platforms.length || !platforms.every((p) => allowed.platforms.includes(p)) ||
      launchDate === null || !validDate(launchDate)) return null;
  return { name, email, phone, company, message, launchDate, category, budget, platforms: [...new Set(platforms)], token, source };
}
module.exports = async function contact(req, res) {
  const settings = config();
  if (req.method === 'GET') {
    const ready = enabled(settings);
    return send(res, 200, ready ? { enabled: true, siteKey: settings.siteKey } : { enabled: false });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { error: 'Method not allowed.' });
  }
  if (!sameOrigin(req)) return send(res, 403, { error: 'Please submit from the ViralX contact page.' });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Unsupported request.' });
  if (Number(req.headers['content-length'] || 0) > 16000) return send(res, 413, { error: 'The brief is too long.' });
  if (!enabled(settings)) return send(res, 503, { error: 'Online delivery is unavailable. Please use the email link on this page.' });
  let lead;
  try { lead = parseLead(req.body); } catch { /* Invalid JSON. */ }
  if (!lead) return send(res, 400, { error: 'Check your details and the consent box, then try again.' });

  try {
    const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: settings.secret, response: lead.token }),
      signal: AbortSignal.timeout(6500),
    });
    const verified = check.ok ? await check.json() : null;
    if (!check.ok) return send(res, 503, { error: 'Verification is temporarily unavailable. Please retry.' });
    if (!verified?.success || verified.hostname !== req.headers.host || verified.action !== 'contact') {
      return send(res, 422, { error: 'Verification expired or failed. Please complete it again.' });
    }
    const { token, ...brief } = lead;
    const text = [
      'New ViralX website inquiry', '', 'Name: ' + brief.name, 'Email: ' + brief.email,
      ...(brief.phone ? ['Phone: ' + brief.phone] : []),
      'Company: ' + (brief.company || '—'), 'Category: ' + (brief.category || '—'),
      'Channels: ' + (brief.platforms.join(', ') || '—'), 'Budget: ' + (brief.budget || '—'),
      'Launch date: ' + (brief.launchDate || '—'), 'Form source: ' + brief.source, '',
      'Brief:', brief.message || '—',
    ].join('\n');
    const key = createHash('sha256').update(token).digest('hex');
    const delivery = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + settings.apiKey, 'Content-Type': 'application/json', 'Idempotency-Key': 'viralx-contact/' + key },
      body: JSON.stringify({ from: 'ViralX Website <' + settings.from + '>', to: [settings.to], reply_to: brief.email, subject: 'New ViralX website inquiry', text }),
      signal: AbortSignal.timeout(8500),
    });
    const result = delivery.ok ? await delivery.json() : null;
    if (!result?.id) return send(res, 502, { error: 'We could not send your brief. Try again or use the email link on this page.' });
    return send(res, 200, { ok: true });
  } catch {
    return send(res, 503, { error: 'Delivery could not be confirmed. Please try again or use the email link on this page.' });
  }
};
