const DEFAULTS = {
  enabled: true,
  autoDetect: true,
  brightness: 100,
  contrast: 95,
  sepia: 0,
  sites: {},
};
const TUNING = ['brightness', 'contrast', 'sepia'];
const $ = (id) => document.getElementById(id);

let settings = { ...DEFAULTS };
let tabId = null;
let status = null;

let tabUrl = '';

async function askTab() {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'status' }, { frameId: 0 });
  } catch (_) {
    return null;
  }
}

async function fetchStatus() {
  if (tabId == null) return null;
  let s = await askTab();
  // Page was open before the extension loaded: inject now instead of requiring a reload.
  if (!s && /^(https?|file):/.test(tabUrl)) {
    try {
      await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] });
      s = await askTab();
    } catch (_) { /* restricted page */ }
  }
  return s;
}

function render() {
  $('global').checked = settings.enabled;
  $('autoDetect').checked = settings.autoDetect;
  for (const k of TUNING) {
    $(k).value = settings[k];
    $(k + 'Out').textContent = settings[k] + '%';
  }

  $('siteSection').hidden = !status;
  $('unavailable').hidden = !!status;
  if (!status) return;

  $('host').textContent = status.host || 'this page';
  $('site').checked = status.applied;
  const override = settings.sites[status.host];
  $('reset').hidden = override === undefined;

  let text;
  if (override === true) text = 'Always on for this site';
  else if (override === false) text = 'Always off for this site';
  else if (!settings.enabled) text = 'Off — disabled for all sites';
  else if (settings.autoDetect && status.dark) text = 'Skipped — site is already dark';
  else text = 'On (default)';
  $('status').textContent = text;
}

async function refresh() {
  status = await fetchStatus();
  render();
}

function save(patch) {
  Object.assign(settings, patch);
  render();
  return chrome.storage.local.set(patch);
}

$('global').addEventListener('change', (e) => save({ enabled: e.target.checked }));
$('autoDetect').addEventListener('change', (e) => save({ autoDetect: e.target.checked }));

$('site').addEventListener('change', (e) => {
  if (!status) return;
  save({ sites: { ...settings.sites, [status.host]: e.target.checked } });
});

$('reset').addEventListener('click', () => {
  if (!status) return;
  const sites = { ...settings.sites };
  delete sites[status.host];
  save({ sites });
});

for (const k of TUNING) {
  $(k).addEventListener('input', (e) => save({ [k]: Number(e.target.value) }));
}
$('resetTuning').addEventListener('click', () =>
  save(Object.fromEntries(TUNING.map((k) => [k, DEFAULTS[k]]))));

// After any change, ask the page for its new state (content script reacts to storage first).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  for (const [k, { newValue }] of Object.entries(changes)) {
    if (k in DEFAULTS) settings[k] = newValue === undefined ? DEFAULTS[k] : newValue;
  }
  setTimeout(refresh, 60);
});

(async () => {
  settings = { ...DEFAULTS, ...(await chrome.storage.local.get(DEFAULTS)) };
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id ?? null;
  tabUrl = tab?.url || "";
  await refresh();
})();
