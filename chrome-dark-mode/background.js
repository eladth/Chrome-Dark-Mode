// Keyboard shortcuts: Alt+Shift+D toggles the current site, Alt+Shift+G toggles all sites.
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === 'toggle-global') {
    const { enabled = true } = await chrome.storage.local.get('enabled');
    await chrome.storage.local.set({ enabled: !enabled });
    return;
  }
  if (command === 'toggle-site') {
    if (!tab) [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) return;
    chrome.tabs.sendMessage(tab.id, { type: 'toggle' }, { frameId: 0 }).catch(() => {});
  }
});

// Reflect the global state on the toolbar badge.
async function updateBadge() {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  chrome.action.setBadgeText({ text: enabled ? '' : 'off' });
  chrome.action.setBadgeBackgroundColor({ color: '#555' });
}
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.enabled) updateBadge(); });
chrome.runtime.onStartup.addListener(updateBadge);

// Content scripts only run on pages loaded after install. Inject into tabs that
// were already open so they go dark without a manual reload.
async function injectIntoOpenTabs() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!/^(https?|file):/.test(tab.url || '')) continue;
    chrome.scripting
      .executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['content.js'] })
      .catch(() => {}); // restricted pages (Web Store, etc.)
  }
}
chrome.runtime.onInstalled.addListener(() => {
  updateBadge();
  injectIntoOpenTabs();
});
