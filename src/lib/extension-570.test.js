import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../../extension-foxgen-570/', import.meta.url);
const config = readFileSync(new URL('foxgen-config.js', root), 'utf8');
const worker = readFileSync(new URL('foxgen-worker.js', root), 'utf8');
function harness(replies = []) {
  const storage = {}; const calls = []; const scripts = []; let listener;
  const runtime = { id: 'qa-extension', getURL: file => `chrome-extension://qa-extension/${file}`,
    onMessage: { addListener: fn => { listener = fn; } } };
  const context = vm.createContext({ URL, crypto, AbortSignal, console,
    importScripts: () => vm.runInContext(config, context),
    chrome: { runtime, storage: { local: {
      get: async key => ({ [key]: storage[key] }),
      set: async values => { Object.assign(storage, values); },
      remove: async key => { delete storage[key]; },
    } }, tabs: { query: async () => [{ id: 1, url: 'https://lovable.dev/projects/qa' }] },
    scripting: { executeScript: async options => { scripts.push(options); return [{ result: { ok: true } }]; } } },
    fetch: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body), init });
      const next = replies.shift();
      if (next instanceof Error) throw next;
      return Response.json(next?.body || {}, { status: next?.status || 200 });
    },
  });
  vm.runInContext(worker, context);
  return { storage, calls, scripts, context,
    send: (message, sender = { id: runtime.id, url: runtime.getURL('popup.html') }) =>
      new Promise(resolve => listener(message, sender, resolve)) };
}
const good = (credits = 100) => ({ body: { ok: true, valid: true, credits, max_credits: 100,
  expires_at: new Date(Date.now() + 86400000).toISOString() } });
test('uploaded edition is independently packaged as 5.70 with no cookie or upstream host permissions', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  expect(manifest.version).toBe('5.70');
  expect(manifest.permissions.includes('cookies')).toBe(false);
  expect(manifest.host_permissions).toEqual(['https://foxyaihub.com/*', 'https://www.foxyaihub.com/*']);
  expect(manifest.background.service_worker).toBe('foxgen-worker.js');
});
test('license requests go directly to the main Store domain with license/device only', async () => {
  const h = harness([good()]);
  const result = await h.send({ action: 'activate', key: ' xyz-qa-570 ', token: 'never-send', rawBody: 'private' });
  expect(result.ok).toBe(true);
  expect(result.license.license_key).toBe('XYZ-QA-570');
  expect(h.calls[0]?.url).toBe('https://foxyaihub.com/api/public/license/verify');
  expect(Object.keys(h.calls[0]?.body || {}).sort()).toEqual(['deviceId', 'licenseKey']);
  expect(h.calls[0]?.init.credentials).toBe('omit');
  expect(h.calls[0]?.init.redirect).toBe('error');
});
for (const reason of ['invalid_license', 'license_expired', 'license_revoked']) {
  test(`5.70 rejects ${reason} and clears stored entitlement`, async () => {
    const h = harness([good(), { status: 401, body: { ok: false, reason } }]);
    await h.send({ action: 'activate', key: 'QA-570' });
    expect((await h.send({ action: 'refresh' })).ok).toBe(false);
    expect(h.storage['foxgen_570_license']).toBeUndefined();
  });
}
test('offline never grants access or falls back to the old provider, and retains key for retry', async () => {
  const h = harness([good(), new Error('offline')]);
  await h.send({ action: 'activate', key: 'QA-570' });
  const result = await h.send({ action: 'refresh' });
  expect(result.ok).toBe(false);
  expect(result.retryable).toBe(true);
  expect(h.storage['foxgen_570_license']?.license_key).toBe('QA-570');
  expect(h.calls.length).toBe(2);
  expect(h.calls.every(call => call.url.startsWith('https://foxyaihub.com/'))).toBe(true);
});
test('credits are read from the Store, not a cached page value', async () => {
  const h = harness([good(100), good(100), { body: { ok: true, credits: 73, max_credits: 100 } }]);
  await h.send({ action: 'activate', key: 'QA-570' });
  const result = await h.send({ action: 'refresh', credits: 999999 });
  expect(result.license.credits).toBe(73);
  expect(h.storage['foxgen_570_license']?.credits).toBe(73);
  expect(h.calls[2]?.url).toBe('https://foxyaihub.com/api/public/license/credits-balance');
});
test('page or foreign extension cannot activate or change this edition license', async () => {
  const h = harness([good()]);
  expect((await h.send({ action: 'activate', key: 'QA-570' }, { id: 'qa-extension', url: 'https://lovable.dev' })).ok).toBe(false);
  expect((await h.send({ action: 'activate', key: 'QA-570' }, { id: 'another-extension', url: 'chrome-extension://qa-extension/popup.html' })).ok).toBe(false);
  expect(h.calls.length).toBe(0);
});
test('unavailable upstream actions never send tokens or deduct credits', async () => {
  const h = harness([good()]);
  await h.send({ action: 'activate', key: 'QA-570' });
  for (const action of ['switchAccount', 'pairAccountZeroDowntime', 'backgroundSendPrompt', 'labAction', 'serverRemixAction']) {
    expect((await h.send({ action, token: 'secret', text: 'private' })).error).toBe('provider_unavailable');
  }
  expect(h.calls.length).toBe(1);
  expect(h.storage['foxgen_570_license']?.credits).toBe(100);
});
test('local draft insertion reverifies entitlement without sending prompt text or charging credits', async () => {
  const h = harness([good(), good(), { body: { ok: true, credits: 100, max_credits: 100 } }]);
  await h.send({ action: 'activate', key: 'QA-570' });
  expect((await h.send({ action: 'insertPrompt', text: 'Private draft' })).ok).toBe(true);
  expect(h.scripts[0]?.args).toEqual(['Private draft']);
  expect(h.calls.length).toBe(3);
  expect(h.calls.some(call => JSON.stringify(call.body).includes('Private draft'))).toBe(false);
  expect(h.calls.some(call => call.url.endsWith('credits-deduct'))).toBe(false);
});
test('removing a key clears only this edition entitlement, not its device identity', async () => {
  const h = harness([good()]);
  await h.send({ action: 'activate', key: 'QA-570' });
  expect((await h.send({ action: 'logout' })).ok).toBe(true);
  expect(h.storage['foxgen_570_license']).toBeUndefined();
  expect(h.storage['foxgen_570_device']).toBeDefined();
});