const assert = require('node:assert/strict');
const { afterEach, beforeEach, test } = require('node:test');
const contact = require('../api/contact');

const configKeys = [
  'RESEND_API_KEY',
  'CONTACT_TO_EMAIL',
  'CONTACT_FROM_EMAIL',
  'TURNSTILE_SITE_KEY',
  'TURNSTILE_SECRET_KEY',
];
let originalEnv;
let originalFetch;

beforeEach(() => {
  originalEnv = Object.fromEntries(configKeys.map((key) => [key, process.env[key]]));
  originalFetch = global.fetch;
  for (const key of configKeys) delete process.env[key];
});

afterEach(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  global.fetch = originalFetch;
});

function configure() {
  process.env.RESEND_API_KEY = 'test-resend-key';
  process.env.CONTACT_TO_EMAIL = 'inbox@example.test';
  process.env.CONTACT_FROM_EMAIL = 'website@example.test';
  process.env.TURNSTILE_SITE_KEY = 'test-site-key';
  process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
}

function response() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function request(method, body) {
  return {
    method,
    body,
    headers: {
      host: 'viralx.in',
      origin: 'https://viralx.in',
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(JSON.stringify(body ?? {}))),
    },
  };
}

function validLead(overrides = {}) {
  return {
    name: 'Example Person',
    email: 'person@example.test',
    company: 'Example Studio',
    message: 'A test inquiry. No real lead is being sent.',
    launchDate: '2030-03-01',
    category: 'App / SaaS',
    budget: '',
    platforms: ['Website'],
    source: 'contact-page',
    consent: true,
    token: 'test-turnstile-token',
    ...overrides,
  };
}

test('reports disabled delivery and keeps a safe response when provider settings are absent', async () => {
  const getResponse = response();
  await contact({ method: 'GET', headers: {} }, getResponse);
  assert.deepEqual(getResponse.body, { enabled: false });

  const postResponse = response();
  await contact(request('POST', validLead()), postResponse);
  assert.equal(postResponse.statusCode, 503);
  assert.match(postResponse.body.error, /email link/i);
});

test('rejects invalid calendar dates before making provider requests', async () => {
  configure();
  let fetchCalls = 0;
  global.fetch = async () => { fetchCalls += 1; throw new Error('Unexpected provider request'); };
  const res = response();
  await contact(request('POST', validLead({ launchDate: '2030-02-29' })), res);
  assert.equal(res.statusCode, 400);
  assert.equal(fetchCalls, 0);
});

test('sends a validated inquiry through mocked verification and email delivery', async () => {
  configure();
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.includes('turnstile')) {
      return { ok: true, json: async () => ({ success: true, hostname: 'viralx.in', action: 'contact' }) };
    }
    return { ok: true, json: async () => ({ id: 'mock-email-id' }) };
  };

  const res = response();
  await contact(request('POST', validLead()), res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true });
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /turnstile/);
  assert.match(calls[1].url, /api\.resend\.com/);
  const email = JSON.parse(calls[1].options.body);
  assert.equal(email.to[0], 'inbox@example.test');
  assert.equal(email.reply_to, 'person@example.test');
  assert.match(email.text, /A test inquiry/);
  assert.equal('token' in email, false);
  assert.equal('consent' in email, false);
});

test('reports email delivery errors when the mocked provider declines the message', async () => {
  configure();
  global.fetch = async (url) => {
    if (url.includes('turnstile')) {
      return { ok: true, json: async () => ({ success: true, hostname: 'viralx.in', action: 'contact' }) };
    }
    return { ok: false, json: async () => ({}) };
  };
  const res = response();
  await contact(request('POST', validLead()), res);
  assert.equal(res.statusCode, 502);
  assert.match(res.body.error, /email link/i);
});
