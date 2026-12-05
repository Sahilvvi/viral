const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../../api/contact.js');

const fixture = {
  name: 'Example Founder', email: 'founder@example.test', company: 'Example Co',
  category: 'App / SaaS', platforms: ['Website'], message: 'A product demo', source: 'saas-demo',
  launchDate: '', consent: true, token: 'fixture-only', to: 'not-the-recipient@example.test',
};
function req(body = fixture, changes = {}) {
  return { method: 'POST', body, headers: { host: 'viralx.in', origin: 'https://viralx.in', 'content-type': 'application/json' }, ...changes };
}
function mocked(check, email) {
  const calls = [];
  global.fetch = async (url, args) => {
    calls.push({ url, args });
    return url.includes('siteverify') ? check : email;
  };
  return calls;
}
const response = (body, ok = true) => ({ ok, json: async () => body });
const validCheck = () => response({ success: true, hostname: 'viralx.in', action: 'contact' });
async function call(request) {
  const headers = {};
  const res = { setHeader: (key, value) => { headers[key] = value; }, status(code) { this.code = code; return this; }, json(body) { return { code: this.code, body, headers }; } };
  return handler(request, res);
}

test('contact handler', async (t) => {
  const realFetch = global.fetch;
  const config = {
    RESEND_API_KEY: 'example-key', CONTACT_TO_EMAIL: 'owner@example.test', CONTACT_FROM_EMAIL: 'inquiry@send.example.test',
    TURNSTILE_SITE_KEY: 'public-example', TURNSTILE_SECRET_KEY: 'example-secret',
  };
  Object.assign(process.env, config);
  try {
    await t.test('exposes the site key but not private config', async () => {
      const r = await call(req(null, { method: 'GET' }));
      assert.deepEqual(r.body, { enabled: true, siteKey: 'public-example' });
      assert.equal(r.headers['Cache-Control'], 'no-store');
    });
    await t.test('unconfigured endpoint never sends', async () => {
      delete process.env.RESEND_API_KEY;
      const calls = mocked();
      assert.deepEqual((await call(req(null, { method: 'GET' }))).body, { enabled: false });
      assert.equal((await call(req())).code, 503);
      assert.equal(calls.length, 0);
      process.env.RESEND_API_KEY = config.RESEND_API_KEY;
    });
    await t.test('rejects cross-site submissions, malformed JSON, missing consent and oversized content', async () => {
      const calls = mocked();
      assert.equal((await call(req(fixture, { headers: { ...req().headers, origin: 'https://other.test' } }))).code, 403);
      assert.equal((await call(req('{'))).code, 400);
      assert.equal((await call(req({ ...fixture, consent: false }))).code, 400);
      assert.equal((await call(req(fixture, { headers: { ...req().headers, 'content-length': '70000' } }))).code, 413);
      assert.equal(calls.length, 0);
    });
    await t.test('requires bot verification for exactly this site and action', async () => {
      for (const result of [
        { success: false }, { success: true, hostname: 'other.test', action: 'contact' },
        { success: true, hostname: 'viralx.in', action: 'different-action' },
      ]) {
        const calls = mocked(response(result), response({ id: 'unused' }));
        assert.equal((await call(req())).code, 422);
        assert.equal(calls.length, 1);
      }
    });
    await t.test('uses only the configured recipient and sets a validated reply address', async () => {
      const calls = mocked(validCheck(), response({ id: 'mock-message-id' }));
      assert.deepEqual((await call(req())).body, { ok: true });
      const payload = JSON.parse(calls[1].args.body);
      assert.deepEqual(payload.to, ['owner@example.test']);
      assert.equal(payload.reply_to, 'founder@example.test');
      assert.match(payload.text, /Form source: saas-demo/);
      assert.equal(payload.html, undefined);
      assert.match(calls[1].args.headers['Idempotency-Key'], /^viralx-contact\/[a-f0-9]{64}$/);
    });
    await t.test('requires a popup brief and retains its source in the email', async () => {
      const calls = mocked(validCheck(), response({ id: 'mock-popup-id' }));
      assert.equal((await call(req({ ...fixture, source: 'home-popup', message: '  ' }))).code, 400);
      assert.equal(calls.length, 0);
      assert.equal((await call(req({ ...fixture, source: 'home-popup' }))).code, 200);
      const payload = JSON.parse(calls[1].args.body);
      assert.match(payload.text, /Form source: home-popup/);
      assert.deepEqual(payload.to, ['owner@example.test']);
    });
    await t.test('includes optional local and international numbers only in inquiry email text', async () => {
      const calls = mocked(validCheck(), response({ id: 'mock-popup-phone' }));
      for (const phone of ['+44 (0)20 7946 0958', '98765 43210', '']) {
        const r = await call(req({ ...fixture, source: 'home-popup', phone }));
        assert.deepEqual(r.body, { ok: true });
        const payload = JSON.parse(calls.at(-1).args.body);
        const phoneLine = payload.text.split('\n').find(line => line.startsWith('Phone: '));
        assert.equal(phoneLine, phone ? 'Phone: ' + phone : undefined);
      }
    });
    await t.test('rejects invalid, oversized and multiline phone input before sending', async () => {
      const calls = mocked(validCheck(), response({ id: 'unused' }));
      for (const phone of ['123', 'A1234567', '+1 202-555-0100\nPhone: 5551234', '1'.repeat(33), 2025550100]) {
        assert.equal((await call(req({ ...fixture, phone }))).code, 400);
      }
      assert.equal(calls.length, 0);
    });
    await t.test('provider refusal never reports success', async () => {
      mocked(validCheck(), response({ detail: 'provider internal error' }, false));
      const r = await call(req());
      assert.equal(r.code, 502);
      assert.doesNotMatch(JSON.stringify(r.body), /provider internal error/);
    });
  } finally {
    global.fetch = realFetch;
    for (const key of Object.keys(config)) delete process.env[key];
  }
});
