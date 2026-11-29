/**
 * Adobe Stock Metadata Studio — App Content Script Bridge (app-bridge.js v1.1.0)
 * Relays verified messages between the Stock Metadata Generator web app and
 * the Manifest V3 background service worker.
 */

(function initAppBridge() {
  if (window.__ADOBE_STOCK_STUDIO_BRIDGE_ACTIVE__) {
    window.postMessage(
      {
        source: 'ADOBE_STOCK_METADATA_STUDIO_EXTENSION',
        type: 'EXTENSION_READY',
        version: '1.1.0',
      },
      window.location.origin
    );
    return;
  }
  window.__ADOBE_STOCK_STUDIO_BRIDGE_ACTIVE__ = true;

  const SOURCE_APP = 'ADOBE_STOCK_METADATA_STUDIO_APP';
  const SOURCE_EXT = 'ADOBE_STOCK_METADATA_STUDIO_EXTENSION';
  const LAST_RESULT_KEY = 'adobe_similar_last_result_v1';

  function markDomAttribute() {
    try {
      if (document.documentElement) {
        document.documentElement.setAttribute('data-adobe-stock-companion-ext', '1.1.0');
      }
    } catch {
      // Ignore DOM attribute errors
    }
  }

  // Announce extension presence to the web application
  function announceExtensionReady() {
    markDomAttribute();
    window.postMessage(
      {
        source: SOURCE_EXT,
        type: 'EXTENSION_READY',
        version: '1.1.0',
      },
      window.location.origin
    );
  }

  // Listen for requests from the Stock Metadata Generator web app
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;

    const data = event.data;
    if (!data || data.source !== SOURCE_APP) return;

    if (data.type === 'PING_EXTENSION') {
      announceExtensionReady();
      return;
    }

    if (data.type === 'CHECK_ADOBE_SIMILAR_CONTENT') {
      try {
        chrome.runtime.sendMessage(
          {
            type: 'START_ADOBE_VISUAL_CHECK',
            payload: data.payload,
          },
          (response) => {
            const err = chrome.runtime.lastError;
            window.postMessage(
              {
                source: SOURCE_EXT,
                type: 'ADOBE_CHECK_DISPATCHED',
                payload: {
                  ok: !err && Boolean(response && response.ok),
                  jobId: data.payload ? data.payload.jobId : null,
                  requestId: data.payload ? data.payload.requestId : null,
                  error: err
                    ? err.message
                    : response && response.error
                    ? response.error
                    : null,
                },
              },
              window.location.origin
            );
          }
        );
      } catch (err) {
        window.postMessage(
          {
            source: SOURCE_EXT,
            type: 'ADOBE_CHECK_DISPATCHED',
            payload: {
              ok: false,
              jobId: data.payload ? data.payload.jobId : null,
              requestId: data.payload ? data.payload.requestId : null,
              error:
                err instanceof Error
                  ? err.message
                  : 'Extension context invalidated. Please refresh this page.',
            },
          },
          window.location.origin
        );
      }
    }
  });

  // Listen for direct tab messages forwarded from background.js
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.type !== 'FORWARD_ADOBE_RESULT_TO_APP') return;
    window.postMessage(
      {
        source: SOURCE_EXT,
        type: 'ADOBE_VISUAL_RESULTS_PAYLOAD',
        payload: message.payload,
      },
      window.location.origin
    );
  });

  // Also listen for storage changes so cross-origin preview iframes ALWAYS receive results
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[LAST_RESULT_KEY]) return;
      const newValue = changes[LAST_RESULT_KEY].newValue;
      if (!newValue) return;
      window.postMessage(
        {
          source: SOURCE_EXT,
          type: 'ADOBE_VISUAL_RESULTS_PAYLOAD',
          payload: newValue,
        },
        window.location.origin
      );
    });
  }

  // Announce immediately and after DOMContentLoaded
  announceExtensionReady();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', announceExtensionReady, { once: true });
  }
  setTimeout(announceExtensionReady, 600);
  setTimeout(announceExtensionReady, 1800);
})();
