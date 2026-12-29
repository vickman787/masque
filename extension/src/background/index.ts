/**
 * Background service worker.
 * Tier 0: message router skeleton. Tier 1 adds keyring, stranger registry
 * and firewall. Keys never leave this context; pages only ever receive
 * their own stranger address.
 */
chrome.runtime.onInstalled.addListener(() => {
  // Nothing to migrate yet.
});

chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, sendResponse) => {
  if (message?.type === 'masque:ping') {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return false;
  }
  return false;
});
