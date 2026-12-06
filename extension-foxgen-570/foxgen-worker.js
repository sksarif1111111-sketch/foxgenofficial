'use strict';
importScripts('foxgen-config.js');

// Only this worker communicates with Store licensing. No page sessions or cookies are read.
const SESSION_KEY = 'foxgen_570_license';
const DEVICE_KEY = 'foxgen_570_device';
let queue = Promise.resolve();
function serialized(task) {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}
async function deviceId() {
  const saved = await chrome.storage.local.get(DEVICE_KEY);
  if (saved[DEVICE_KEY]) return saved[DEVICE_KEY];
  const id = 'foxgen-570-' + crypto.randomUUID();
  await chrome.storage.local.set({ [DEVICE_KEY]: id });
  return id;
}
async function callStore(url, body) {
  let response;
  try {
    response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), credentials: 'omit', cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(20000),
    });
  } catch {
    return { ok: false, retryable: true, error: 'network_error', message: 'Cannot reach FoxGEN. Check your connection and try again.' };
  }
  let data;
  try { data = await response.json(); }
  catch { return { ok: false, retryable: true, error: 'server_error', message: 'FoxGEN returned an unreadable response. Please try again.' }; }
  if (!response.ok || data.ok !== true) {
    return { ok: false, retryable: response.status >= 500 || response.status === 429,
      error: data.reason || data.error || data.status || 'invalid_license',
      message: data.message || 'License could not be verified.' };
  }
  return { ok: true, data };
}
function publicLicense(session) {
  const expires = Date.parse(session?.expires_at || '');
  if (!session || !Number.isFinite(expires) || expires <= Date.now()) return null;
  return { license_key: session.license_key, expires_at: session.expires_at,
    credits: session.credits, max_credits: session.max_credits, status: 'active' };
}
async function verify(key) {
  const licenseKey = String(key || '').trim().toUpperCase();
  if (licenseKey.length < 4 || licenseKey.length > 200) {
    return { ok: false, message: 'Enter a valid license key.' };
  }
  const result = await callStore(FOXGEN.verify, { licenseKey, deviceId: await deviceId() });
  if (!result.ok) {
    if (!result.retryable) await chrome.storage.local.remove(SESSION_KEY);
    return result;
  }
  const d = result.data;
  if (d.valid !== true || !Number.isFinite(Date.parse(d.expires_at)) || Date.parse(d.expires_at) <= Date.now()) {
    await chrome.storage.local.remove(SESSION_KEY);
    return { ok: false, message: 'This license key has expired or is invalid.' };
  }
  const session = {
    license_key: licenseKey, expires_at: d.expires_at,
    credits: Math.max(0, Number(d.credits) || 0),
    max_credits: Math.max(0, Number(d.max_credits) || 0),
  };
  await chrome.storage.local.set({ [SESSION_KEY]: session });
  return { ok: true, license: publicLicense(session), message: 'License active.' };
}
async function refresh() {
  const saved = await chrome.storage.local.get(SESSION_KEY);
  const session = saved[SESSION_KEY];
  if (!session?.license_key) return { ok: true, license: null };
  // Every refresh gets a fresh server verdict; never treat browser storage as authorization.
  const checked = await verify(session.license_key);
  if (!checked.ok) return checked;
  const balance = await callStore(FOXGEN.balance, { licenseKey: session.license_key });
  if (!balance.ok) {
    if (!balance.retryable) await chrome.storage.local.remove(SESSION_KEY);
    return balance;
  }
  const updated = { ...checked.license,
    credits: Math.max(0, Number(balance.data.credits) || 0),
    max_credits: Math.max(0, Number(balance.data.max_credits) || 0) };
  await chrome.storage.local.set({ [SESSION_KEY]: updated });
  return { ok: true, license: publicLicense(updated) };
}
function ownPopup(sender) {
  return sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('popup.html');
}
async function insertPrompt(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 100000) {
    return { ok: false, message: 'Enter a prompt of up to 100,000 characters.' };
  }
  const checked = await refresh();
  if (!checked.ok || !checked.license) return { ok: false, message: checked.message || 'Activate your FoxGEN license first.' };
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  let url;
  try { url = new URL(tab?.url || ''); } catch { return { ok: false, message: 'Open your Lovable project first.' }; }
  if (url.protocol !== 'https:' || !(url.hostname === 'lovable.dev' || url.hostname.endsWith('.lovable.dev')) || !tab?.id) {
    return { ok: false, message: 'Open your own project on lovable.dev first.' };
  }
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, args: [text],
      func: prompt => {
        const visible = element => element.getClientRects().length > 0 && !element.disabled && element.getAttribute('aria-disabled') !== 'true';
        const candidates = Array.from(document.querySelectorAll('textarea, [contenteditable="true"][role="textbox"], .tiptap[contenteditable="true"]')).filter(visible);
        const editor = candidates.find(element => /ask|message|prompt|lovable/i.test(element.getAttribute('placeholder') || element.getAttribute('aria-label') || element.getAttribute('data-placeholder') || '')) || (candidates.length === 1 ? candidates[0] : null);
        if (!editor) return { ok: false, message: 'The prompt box was not found. Open your project chat and try again.' };
        const existing = editor instanceof HTMLTextAreaElement ? editor.value : editor.textContent;
        if (existing?.trim()) return { ok: false, message: 'Your prompt box already contains text. Clear it before inserting a new draft.' };
        editor.focus();
        if (editor instanceof HTMLTextAreaElement) {
          const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
          if (!setter) return { ok: false, message: 'This prompt box is not supported.' };
          setter.call(editor, prompt);
          editor.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          const selection = window.getSelection();
          const range = document.createRange(); range.selectNodeContents(editor);
          selection?.removeAllRanges(); selection?.addRange(range);
          if (!document.execCommand('insertText', false, prompt)) return { ok: false, message: 'Could not insert the draft. Copy it manually.' };
        }
        return { ok: true, message: 'Draft inserted. Review it before sending. No FoxGEN credits were used.' };
      },
    });
    return results[0]?.result || { ok: false, message: 'Could not insert the draft. Please try again.' };
  } catch { return { ok: false, message: 'Could not access this project. Refresh the tab and try again.' }; }
}
async function handle(message, sender) {
  if (sender.id !== chrome.runtime.id) return { ok: false, message: 'Not authorized.' };
  const action = message?.action;
  if (!ownPopup(sender)) return { ok: false, message: 'Open the FoxGEN popup to manage your license.' };
  if (action === 'activate') return verify(message.key);
  if (action === 'refresh') return refresh();
  if (action === 'insertPrompt') return insertPrompt(message.text);
  if (action === 'logout') {
    await chrome.storage.local.remove(SESSION_KEY);
    return { ok: true, license: null, message: 'License removed from this browser.' };
  }
  // The uploaded account/chat services need the owner's authorized provider, not Store licensing.
  // Never replay third-party session tokens or deduct credits for an unavailable service.
  return { ok: false, error: 'provider_unavailable', message: 'This provider service is not connected. No credits were used.' };
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  serialized(() => handle(message, sender)).then(sendResponse, () => {
    sendResponse({ ok: false, error: 'storage_error', message: 'Could not save the license. Please try again.' });
  });
  return true;
});