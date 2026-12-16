import assert from 'node:assert/strict';
import { getCorsHeaders, handleForm, handleSubmissions } from '../src/server.js';

const endpoint = 'https://forms.example.test/submit';

function makeStore() {
  const entries = new Map();
  return {
    entries,
    async put(key, value) { entries.set(key, value); },
    async list(options) {
      assert.equal(options.prefix, 'form-submissions/');
      return { list: [...entries.keys()], cursor: 'next-page' };
    },
    async get(key) {
      const value = entries.get(key);
      return value === undefined ? null : { async json() { return JSON.parse(value); } };
    },
  };
}

function formRequest(body, contentType = 'application/json') {
  return new Request('https://site.example.test/api/form', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
}

function submissionsRequest(token) {
  return new Request('https://site.example.test/api/submissions', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

describe('form endpoints', function () {
  let originalFetch;
  beforeEach(function () { originalFetch = globalThis.fetch; });
  afterEach(function () { globalThis.fetch = originalFetch; });

  it('only allows configured browser origins', function () {
    const allowed = new Request('https://site.example.test/api/form', { headers: { Origin: 'http://localhost:3000' } });
    const denied = new Request('https://site.example.test/api/form', { headers: { Origin: 'https://other.example.test' } });
    assert.equal(getCorsHeaders(allowed)['Access-Control-Allow-Origin'], 'http://localhost:3000');
    assert.equal(getCorsHeaders(denied)['Access-Control-Allow-Origin'], undefined);
  });

  it('stores the submission and forwards only data to the configured endpoint', async function () {
    const store = makeStore();
    globalThis.fetch = async (url, options) => {
      assert.equal(url, endpoint);
      assert.equal(options.redirect, 'manual');
      assert.deepEqual(JSON.parse(options.body), { name: 'Test' });
      return Response.json({ accepted: true });
    };

    const response = await handleForm(formRequest(JSON.stringify({ data: { name: 'Test' } })), endpoint, store);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).response, { accepted: true });
    assert.equal(store.entries.size, 1);
    const saved = JSON.parse([...store.entries.values()][0]);
    assert.deepEqual(saved.data, { name: 'Test' });
    assert.equal(saved.endpoint, endpoint);
  });

  it('rejects invalid requests and caller-selected endpoints without storing or forwarding', async function () {
    const store = makeStore();
    globalThis.fetch = () => { throw new Error('must not forward'); };
    assert.equal((await handleForm(formRequest('{}', 'text/plain'), endpoint, store)).status, 415);
    assert.equal((await handleForm(formRequest('{'), endpoint, store)).status, 400);
    assert.equal((await handleForm(formRequest('{}'), endpoint, store)).status, 400);
    assert.equal((await handleForm(formRequest(JSON.stringify({ data: {}, endpoint: 'https://other.example.test/' })), endpoint, store)).status, 400);
    assert.equal(store.entries.size, 0);
  });

  it('reports a forwarding failure without losing the saved submission', async function () {
    const store = makeStore();
    globalThis.fetch = async () => new Response('failed', { status: 503 });
    const response = await handleForm(formRequest(JSON.stringify({ data: {} })), endpoint, store);
    assert.equal(response.status, 502);
    assert.equal((await response.json()).success, false);
    assert.equal(store.entries.size, 1);
  });

  it('requires the correct bearer token before listing submissions', async function () {
    const store = makeStore();
    let tokenReads = 0;
    const getToken = async () => { tokenReads += 1; return 'test-token'; };
    assert.equal((await handleSubmissions(submissionsRequest(), store, getToken)).status, 401);
    assert.equal(tokenReads, 0);
    assert.equal((await handleSubmissions(submissionsRequest('wrong'), store, getToken)).status, 401);
    assert.equal(store.entries.size, 0);
  });

  it('returns a protected page of stored submissions with its cursor', async function () {
    const store = makeStore();
    await store.put('form-submissions/id', JSON.stringify({ data: { name: 'Test' } }));
    const response = await handleSubmissions(submissionsRequest('test-token'), store, async () => 'test-token');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      success: true,
      count: 1,
      submissions: [{ data: { name: 'Test' } }],
      cursor: 'next-page',
    });
  });
});
