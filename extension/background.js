// Opens the side panel when the toolbar icon is clicked and lets content
// scripts read the active fill session (kept in session storage, cleared when
// the browser closes, so client data does not stay on disk).
async function setup() {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  await chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" });
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
setup();
