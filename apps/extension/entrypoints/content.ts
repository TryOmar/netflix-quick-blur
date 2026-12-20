import { defineContentScript } from 'wxt/sandbox';
import { NetflixBlurEngine } from '@netflix-blur/core';
import { ChromeStorageAdapter } from '../src/adapters/chromeStorage';
import { MESSAGE_STATE, MESSAGE_TOGGLE } from '../src/messages';

export default defineContentScript({
  matches: ['https://www.netflix.com/*'],
  runAt: 'document_idle',
  main() {
    const storage = new ChromeStorageAdapter();
    const engine = new NetflixBlurEngine({ storage });
    engine.init().catch(console.error);

    // Lets the popup show a live "Blur now" button and its current state
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message.type !== 'string') return;

      if (message.type === MESSAGE_TOGGLE) {
        engine.toggleBlur();
        sendResponse({ blurred: engine.getIsBlurred() });
      } else if (message.type === MESSAGE_STATE) {
        sendResponse({ blurred: engine.getIsBlurred() });
      }
    });
  },
});
