/**
 * Adobe Stock Metadata Studio — Companion Extension Service Worker (Manifest V3 v1.1.0)
 * Coordinates secure handoff between the Stock Metadata Studio web app and
 * https://stock.adobe.com/search without requiring an Adobe API key.
 */

const PENDING_JOB_KEY = 'adobe_similar_pending_job_v1';
const LAST_RESULT_KEY = 'adobe_similar_last_result_v1';

/**
 * Automatically injects app-bridge.js into already-open tabs/iframes when the
 * extension is installed or reloaded so the user does not have to refresh their tab.
 */
async function injectBridgeIntoOpenTabs() {
  if (!chrome.scripting || !chrome.tabs) return;
  try {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;
      if (/stock\.adobe\.com/i.test(tab.url)) continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: ['app-bridge.js'],
        });
      } catch {
        // Ignore restricted chrome:// or cross-origin frames that disallow scripting
      }
    }
  } catch {
    // Ignore query errors
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void injectBridgeIntoOpenTabs();
});

chrome.runtime.onStartup.addListener(() => {
  void injectBridgeIntoOpenTabs();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  // 1. Handshake ping from the web app bridge
  if (message.type === 'EXT_PING') {
    sendResponse({
      installed: true,
      version: chrome.runtime.getManifest().version,
    });
    return true;
  }

  // 2. Web app requests a one-click Adobe Stock visual similarity check
  if (message.type === 'START_ADOBE_VISUAL_CHECK') {
    const payload = message.payload;
    if (!payload || !payload.jobId || !payload.imageDataUrl) {
      sendResponse({
        ok: false,
        error: 'Invalid image payload received from app.',
      });
      return true;
    }

    const jobRecord = {
      jobId: String(payload.jobId),
      requestId: String(payload.requestId || `req-${Date.now()}`),
      filename: String(payload.filename || 'upload.jpg'),
      mimeType: String(payload.mimeType || 'image/jpeg'),
      imageDataUrl: String(payload.imageDataUrl),
      title: String(payload.title || ''),
      requireUserApproval: Boolean(payload.requireUserApproval),
      appTabId: sender.tab ? sender.tab.id : null,
      appFrameId: typeof sender.frameId === 'number' ? sender.frameId : null,
      createdAt: Date.now(),
    };

    chrome.storage.local.set({ [PENDING_JOB_KEY]: jobRecord }, () => {
      const storageErr = chrome.runtime.lastError;
      if (storageErr) {
        sendResponse({
          ok: false,
          error: `Extension storage error: ${storageErr.message}`,
        });
        return;
      }

      chrome.tabs.create(
        {
          url: 'https://stock.adobe.com/search?as_ExtCheck=1',
          active: true,
        },
        (tab) => {
          sendResponse({
            ok: true,
            adobeTabId: tab ? tab.id : null,
            requestId: jobRecord.requestId,
          });
        }
      );
    });

    return true;
  }

  // 3. Adobe Stock content script requests the pending image job
  if (message.type === 'GET_PENDING_ADOBE_JOB') {
    chrome.storage.local.get([PENDING_JOB_KEY], (result) => {
      const job = result[PENDING_JOB_KEY] || null;
      // Expire jobs older than 15 minutes
      if (job && Date.now() - job.createdAt < 15 * 60 * 1000) {
        sendResponse({ ok: true, job });
      } else {
        sendResponse({ ok: false, job: null });
      }
    });
    return true;
  }

  // 4. Adobe Stock content script returns public search results or status back to the app
  if (message.type === 'ADOBE_VISUAL_SEARCH_RESULT') {
    chrome.storage.local.get([PENDING_JOB_KEY], (result) => {
      const pending = result[PENDING_JOB_KEY];
      const targetTabId = pending && pending.appTabId ? pending.appTabId : null;

      const enrichedPayload = {
        ...(message.payload || {}),
        jobId: (message.payload && message.payload.jobId) || (pending && pending.jobId) || null,
        requestId:
          (message.payload && message.payload.requestId) || (pending && pending.requestId) || null,
        updatedAt: Date.now(),
      };

      // Persist latest result in chrome.storage.local so ALL app frames receive it via storage.onChanged
      chrome.storage.local.set({ [LAST_RESULT_KEY]: enrichedPayload });

      // Clear pending job once completed
      if (enrichedPayload.final) {
        chrome.storage.local.remove([PENDING_JOB_KEY]);
      }

      if (targetTabId) {
        chrome.tabs.sendMessage(
          targetTabId,
          {
            type: 'FORWARD_ADOBE_RESULT_TO_APP',
            payload: enrichedPayload,
          },
          () => {
            void chrome.runtime.lastError;
            if (enrichedPayload.status === 'results-retrieved') {
              chrome.tabs.update(targetTabId, { active: true });
            }
          }
        );
      }

      sendResponse({ ok: true });
    });
    return true;
  }

  return false;
});
