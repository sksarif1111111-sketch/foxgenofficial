'use strict';
const $ = id => document.getElementById(id);
let busy = false;
for (const id of ['store', 'channel', 'secondChannel', 'support']) $(id).href = FOXGEN[id];
function status(message, tone = '') { $('status').textContent = message; $('status').dataset.tone = tone; }
function render(license) {
  $('account').hidden = !license;
  if (!license) return;
  $('licenseKey').value = license.license_key;
  $('balance').textContent = Number(license.credits).toLocaleString('en-US');
  $('total').textContent = Number(license.max_credits).toLocaleString('en-US');
  $('expiry').textContent = 'Expires ' + new Date(license.expires_at).toLocaleString('en-US');
  $('activate').textContent = 'Verify license';
}
async function run(action, key) {
  if (busy) return;
  busy = true;
  for (const id of ['activate', 'refresh', 'logout']) $(id).disabled = true;
  status(action === 'logout' ? 'Removing key…' : 'Checking license…');
  try {
    const reply = await chrome.runtime.sendMessage({ action, ...(key ? { key } : {}) });
    if (!reply?.ok) { render(null); status(reply?.message || 'Could not reach FoxGEN. Please try again.', 'error'); return; }
    render(reply.license);
    status(reply.message || (reply.license ? 'License active. Credits are up to date.' : 'Enter your license key to continue.'), reply.license ? 'success' : '');
    if (action === 'logout') { $('licenseKey').value = ''; $('activate').textContent = 'Activate license'; }
  } catch { render(null); status('Could not reach the extension. Reload it and try again.', 'error'); }
  finally { busy = false; for (const id of ['activate', 'refresh', 'logout']) $(id).disabled = false; }
}
$('activation').addEventListener('submit', event => { event.preventDefault(); void run('activate', $('licenseKey').value.trim()); });
$('refresh').addEventListener('click', () => void run('refresh'));
$('logout').addEventListener('click', () => void run('logout'));
void run('refresh');