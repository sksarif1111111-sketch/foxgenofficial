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
async function run(action, key, text) {
  if (busy) return;
  busy = true;
  for (const id of ['activate', 'refresh', 'logout', 'insert']) $(id).disabled = true;
  status(action === 'logout' ? 'Removing key…' : 'Checking license…');
  try {
    const reply = await chrome.runtime.sendMessage({ action, ...(key ? { key } : {}), ...(text ? { text } : {}) });
    if (action === 'insertPrompt') { status(reply?.message || 'Could not insert the draft.', reply?.ok ? 'success' : 'error'); return; }
    if (!reply?.ok) { render(null); status(reply?.message || 'Could not reach FoxGEN. Please try again.', 'error'); return; }
    render(reply.license);
    status(reply.message || (reply.license ? 'License active. Credits are up to date.' : 'Enter your license key to continue.'), reply.license ? 'success' : '');
    if (action === 'logout') { $('licenseKey').value = ''; $('activate').textContent = 'Activate license'; }
  } catch { render(null); status('Could not reach the extension. Reload it and try again.', 'error'); }
  finally { busy = false; for (const id of ['activate', 'refresh', 'logout', 'insert']) $(id).disabled = false; }
}
$('activation').addEventListener('submit', event => { event.preventDefault(); void run('activate', $('licenseKey').value.trim()); });
$('refresh').addEventListener('click', () => void run('refresh'));
$('logout').addEventListener('click', () => void run('logout'));
$('insert').addEventListener('click', () => void run('insertPrompt', undefined, $('prompt').value));
$('openFile').addEventListener('click', () => $('promptFile').click());
$('promptFile').addEventListener('change', async () => {
  const file = $('promptFile').files?.[0];
  if (!file) return;
  if (file.size > 400000 || !/\.(txt|md)$/i.test(file.name)) { status('Choose a .txt or .md file smaller than 400 KB.', 'error'); return; }
  try {
    const text = await file.text();
    if (text.length > 100000) { status('The file exceeds 100,000 characters.', 'error'); return; }
    $('prompt').value = text; status('File opened.');
  } catch { status('Could not read this file.', 'error'); }
  finally { $('promptFile').value = ''; }
});
$('saveFile').addEventListener('click', () => {
  const text = $('prompt').value;
  if (!text.trim()) { status('Write a prompt first.', 'error'); return; }
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = 'FoxGEN-prompt.txt'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000); status('Prompt file saved.');
});
void run('refresh');