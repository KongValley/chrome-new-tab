function openLumenTab(tab) {
  return chrome.tabs.create({ windowId: tab.windowId, url: 'index.html' });
}

chrome.action.onClicked.addListener(openLumenTab);
