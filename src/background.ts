import { executeStorageTask, type StorageRequest } from './lib/storageTasks';

chrome.action.onClicked.addListener(tab => {
  void chrome.tabs.create({ windowId: tab.windowId, url: 'index.html' });
});

chrome.runtime.onMessage.addListener((message: { storageTask?: StorageRequest }, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !message?.storageTask) return;
  void executeStorageTask(message.storageTask).then(respond, () => respond('failed'));
  return true;
});
