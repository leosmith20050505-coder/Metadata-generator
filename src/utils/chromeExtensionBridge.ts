import { buildZipArchive } from './exportFormats';
import {
  ADOBE_DISTINCT_CONTENT_GUIDELINE_URL,
  AdobeStockApiSimilarItem,
  ContributorSimilarityDecision,
} from './similarityChecker';
import { StockMetadataResult } from './metadataUtils';

export const EXTENSION_BRIDGE_APP_SOURCE = 'ADOBE_STOCK_METADATA_STUDIO_APP';
export const EXTENSION_BRIDGE_EXT_SOURCE = 'ADOBE_STOCK_METADATA_STUDIO_EXTENSION';
export const ADOBE_VISUAL_SEARCH_URL = 'https://stock.adobe.com/search';

export type ExtensionVisualCheckStatus =
  | 'idle'
  | 'dispatching'
  | 'waiting-on-adobe-tab'
  | 'manual-action-required'
  | 'no-results-or-unparsed'
  | 'results-retrieved'
  | 'extension-not-detected';

export interface ExtensionPublicAdobeResultItem {
  id: string;
  title: string;
  thumbnailUrl: string;
  sourceUrl: string;
  width?: number;
  height?: number;
}

export interface GeminiExtensionComparisonAnalysis {
  similarImagesFoundCount: number;
  overallAssessment: string;
  importantVisualSimilarities: string[];
  compositionDifferences: string[];
  possibleDuplicateConcerns: string[];
  adobeDistinctContentReminders: string[];
  recommendedAction: ContributorSimilarityDecision;
  analyzedBy: string;
  analyzedAt: string;
}

export interface ExtensionVisualSearchSession {
  status: ExtensionVisualCheckStatus;
  requestId: string;
  message: string;
  pageUrl?: string;
  checkedAt: string;
  items: ExtensionPublicAdobeResultItem[];
  geminiAnalysis?: GeminiExtensionComparisonAnalysis | null;
}

export interface ExtensionSourceFileEntry {
  filename: string;
  title: string;
  language: 'json' | 'javascript' | 'markdown';
  description: string;
  content: string;
}

/**
 * Compresses/downscales an uploaded image dataUrl to a lightweight visual search JPEG (~50-100 KB)
 * before sending it across window.postMessage -> chrome.runtime.sendMessage -> chrome.storage.local.
 * This prevents Chrome's 5 MB storage quota (QUOTA_BYTES) from ever rejecting large stock photos
 * in both v1.0.0 and v1.1.0 of the Companion Extension.
 */
export async function compressImageDataUrlForExtension(
  dataUrl: string,
  maxDimension = 800,
  quality = 0.82
): Promise<string> {
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || 800;
        const h = img.naturalHeight || 600;
        const scale = Math.min(1, maxDimension / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed && compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const MANIFEST_JSON_SOURCE = `{
  "manifest_version": 3,
  "name": "Adobe Stock Metadata Studio — Visual Similarity Companion",
  "version": "1.1.0",
  "description": "Personal companion extension for one-click Adobe Stock visual similarity checking without an Adobe API key.",
  "permissions": [
    "storage",
    "unlimitedStorage",
    "tabs",
    "scripting"
  ],
  "host_permissions": [
    "https://stock.adobe.com/*",
    "https://*.stock.adobe.com/*",
    "http://*/*",
    "https://*/*"
  ],
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": [
        "http://*/*",
        "https://*/*"
      ],
      "exclude_matches": [
        "https://stock.adobe.com/*",
        "https://*.stock.adobe.com/*"
      ],
      "js": ["app-bridge.js"],
      "run_at": "document_start",
      "all_frames": true
    },
    {
      "matches": [
        "https://stock.adobe.com/*",
        "https://*.stock.adobe.com/*"
      ],
      "js": ["adobe-content.js"],
      "run_at": "document_idle"
    }
  ]
}`;

export const BACKGROUND_JS_SOURCE = `/**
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
      if (/stock\\.adobe\\.com/i.test(tab.url)) continue;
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
      requestId: String(payload.requestId || \`req-\${Date.now()}\`),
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
          error: \`Extension storage error: \${storageErr.message}\`,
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
});`;

export const APP_BRIDGE_JS_SOURCE = `/**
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

  announceExtensionReady();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', announceExtensionReady, { once: true });
  }
  setTimeout(announceExtensionReady, 600);
  setTimeout(announceExtensionReady, 1800);
})();`;

export const ADOBE_CONTENT_JS_SOURCE = `/**
 * Adobe Stock Metadata Studio — Adobe Stock Search Content Script (adobe-content.js v1.1.0)
 * Runs on https://stock.adobe.com/*
 *
 * SAFETY & COMPLIANCE RULES:
 * - Never requests Adobe API credentials.
 * - Never bypasses login, CAPTCHA, or website security challenges.
 * - Never scrapes restricted/private content; reads only publicly visible search result cards.
 * - Never fabricates search results or claims success unless actual results are retrieved.
 * - Clearly indicates when user approval or manual action is required.
 */

(function initAdobeSearchHelper() {
  if (window.__ADOBE_STOCK_COMPANION_CONTENT_ACTIVE__) return;
  window.__ADOBE_STOCK_COMPANION_CONTENT_ACTIVE__ = true;

  let activeJob = null;
  let bannerEl = null;
  let statusTextEl = null;
  let autoPollTimer = null;
  let hasSentFinalResults = false;

  function detectSecurityOrCaptchaChallenge() {
    const bodyText = (document.body && document.body.innerText) || '';
    const hasCaptchaFrame = Boolean(
      document.querySelector(
        'iframe[src*="captcha"], iframe[src*="recaptcha"], iframe[src*="hcaptcha"], #px-captcha'
      )
    );
    const hasChallengeText =
      /verify you are a human|access denied|security challenge/i.test(bodyText) &&
      document.querySelectorAll('img[src*="ftcdn.net"], a[href*="/images/"]').length === 0;
    return hasCaptchaFrame || hasChallengeText;
  }

  function dataUrlToFile(dataUrl, filename, mimeType) {
    const parts = dataUrl.split(',');
    const byteString = atob(parts[1] || '');
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    return new File([ab], filename || 'stock-check.jpg', {
      type: mimeType || 'image/jpeg',
      lastModified: Date.now(),
    });
  }

  function sendStatusToApp(payload) {
    try {
      chrome.runtime.sendMessage({
        type: 'ADOBE_VISUAL_SEARCH_RESULT',
        payload: {
          jobId: activeJob ? activeJob.jobId : null,
          requestId: activeJob ? activeJob.requestId : null,
          filename: activeJob ? activeJob.filename : null,
          pageUrl: window.location.href,
          checkedAt: new Date().toISOString(),
          ...payload,
        },
      });
    } catch {
      // Ignore runtime messaging errors
    }
  }

  function updateBannerStatus(text, tone) {
    if (!statusTextEl) return;
    statusTextEl.textContent = text;
    statusTextEl.style.color =
      tone === 'error'
        ? '#FCA5A5'
        : tone === 'warning'
        ? '#FCD34D'
        : tone === 'success'
        ? '#6EE7B7'
        : '#E2E8F0';
  }

  function findVisualSearchCameraTrigger() {
    const selectors = [
      '[data-t="search-by-image-tab"]',
      '[data-t*="camera"]',
      '[data-t*="visual"]',
      '[data-t*="image-search"]',
      '[data-t*="find-similar"]',
      'button[aria-label*="camera" i]',
      'button[aria-label*="similar" i]',
      'button[aria-label*="image" i]',
      'button[aria-label*="visual" i]',
      '[role="button"][aria-label*="camera" i]',
      '[role="button"][aria-label*="similar" i]',
      '[role="button"][aria-label*="image" i]',
      '.js-camera-icon',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }

    const candidates = Array.from(
      document.querySelectorAll('button, [role="button"], a, label, span')
    );
    return (
      candidates.find((el) => {
        const label = (
          (el.getAttribute('aria-label') || '') +
          ' ' +
          (el.getAttribute('title') || '') +
          ' ' +
          (el.getAttribute('data-t') || '') +
          ' ' +
          (el.textContent || '')
        ).toLowerCase();
        return (
          label.includes('find similar') ||
          label.includes('search by image') ||
          label.includes('visual search') ||
          label.includes('camera')
        );
      }) || null
    );
  }

  function findBestFileInput() {
    const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
    if (inputs.length === 0) return null;
    const imageInput = inputs.find((inp) => {
      const accept = (inp.getAttribute('accept') || '').toLowerCase();
      return accept.includes('image') || accept.includes('jpg') || accept.includes('png');
    });
    return imageInput || inputs[0];
  }

  async function attachImageToAdobeVisualSearch() {
    if (!activeJob) return;

    if (detectSecurityOrCaptchaChallenge()) {
      updateBannerStatus(
        'Manual Action Required: Adobe Stock presented a CAPTCHA or security verification. Complete it manually, then click "2. Read Public Results".',
        'warning'
      );
      sendStatusToApp({
        status: 'manual-action-required',
        final: false,
        message:
          'Adobe Stock requested human/security verification. The extension never bypasses security challenges.',
        items: [],
      });
      return;
    }

    updateBannerStatus('Opening Adobe Stock Visual Search camera input...', 'info');

    let fileInput = findBestFileInput();
    if (!fileInput) {
      const trigger = findVisualSearchCameraTrigger();
      if (trigger && typeof trigger.click === 'function') {
        trigger.click();
        for (let attempt = 0; attempt < 6; attempt++) {
          await new Promise((r) => setTimeout(r, 350));
          fileInput = findBestFileInput();
          if (fileInput) break;
        }
      }
    }

    const file = dataUrlToFile(
      activeJob.imageDataUrl,
      activeJob.filename,
      activeJob.mimeType
    );
    const dt = new DataTransfer();
    dt.items.add(file);

    let attached = false;

    if (fileInput) {
      try {
        const nativeFilesSetter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'files'
        )?.set;
        if (nativeFilesSetter) {
          nativeFilesSetter.call(fileInput, dt.files);
        } else {
          fileInput.files = dt.files;
        }
        fileInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        fileInput.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        attached = true;
      } catch {
        // Proceed to dropzone fallback
      }
    }

    const dropzone =
      document.querySelector(
        '[data-t*="dropzone"], [data-t*="file-drop"], [data-t*="upload"], [class*="dropzone" i], [class*="file-drop" i]'
      ) || (fileInput ? fileInput.parentElement : null);

    if (dropzone) {
      try {
        ['dragenter', 'dragover', 'drop'].forEach((evtName) => {
          const evt = new DragEvent(evtName, {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt,
          });
          dropzone.dispatchEvent(evt);
        });
        attached = true;
      } catch {
        // Ignore DragEvent errors
      }
    }

    if (!attached) {
      updateBannerStatus(
        'Manual Step Needed: Click the Camera icon in Adobe Stock’s search bar and drag the preview thumbnail below into Adobe’s upload box, then click "2. Read Public Results".',
        'warning'
      );
      sendStatusToApp({
        status: 'manual-action-required',
        final: false,
        message:
          'Could not locate Adobe Stock’s file upload input automatically. Drag the image thumbnail from the bottom-right Companion bar into Adobe Stock’s camera upload box, then click "Read Public Results".',
        items: [],
      });
      startAutoResultPolling();
      return;
    }

    updateBannerStatus(
      'Image submitted to Adobe Visual Search! Automatically watching for public results to load...',
      'success'
    );

    startAutoResultPolling();
  }

  function startAutoResultPolling() {
    if (autoPollTimer) clearInterval(autoPollTimer);
    let attempts = 0;
    const isVisualSearchUrl = () =>
      /similar_content_id|find-similar|visual|search_type=visual|k=/i.test(window.location.href) ||
      document.querySelectorAll('[data-t*="visual"], [class*="visual-search" i]').length > 0;

    autoPollTimer = setInterval(() => {
      attempts++;
      if (hasSentFinalResults || attempts > 25) {
        clearInterval(autoPollTimer);
        return;
      }
      if (attempts >= 2 || isVisualSearchUrl()) {
        readPublicSearchResults(true);
      }
    }, 1500);
  }

  function readPublicSearchResults(isAutoAttempt) {
    if (detectSecurityOrCaptchaChallenge()) {
      updateBannerStatus(
        'Security challenge active on page. Complete verification first before reading results.',
        'warning'
      );
      return;
    }

    const seenIds = new Set();
    const extractedItems = [];

    const candidateImgs = Array.from(
      document.querySelectorAll(
        '[data-t*="search-result"] img, .search-result-cell img, .thumb-frame img, [data-content-id] img, img[src*="ftcdn.net"], a[href*="/images/"] img, a[href*="/templates/"] img, a[href*="/video/"] img, a[href*="/3d-assets/"] img'
      )
    );

    for (const imgEl of candidateImgs) {
      if (bannerEl && bannerEl.contains(imgEl)) continue;

      const thumbUrl =
        imgEl.currentSrc ||
        imgEl.getAttribute('src') ||
        imgEl.getAttribute('data-src') ||
        imgEl.getAttribute('data-lazy-src') ||
        '';

      if (!thumbUrl || !/^https?:\\/\\//i.test(thumbUrl)) continue;

      const anchor =
        imgEl.closest('a[href]') ||
        (imgEl.parentElement && imgEl.parentElement.querySelector('a[href]')) ||
        (imgEl.closest('[data-content-id], .search-result-cell, [data-t*="result"], article, li') &&
          imgEl
            .closest('[data-content-id], .search-result-cell, [data-t*="result"], article, li')
            .querySelector('a[href]'));

      const cardContainer =
        imgEl.closest('[data-content-id], [data-id], [data-t*="result"], .search-result-cell, .thumb-frame, article, li') ||
        anchor ||
        imgEl.parentElement;

      const rawHref = anchor ? anchor.getAttribute('href') || '' : '';

      const contentIdAttr =
        (cardContainer &&
          (cardContainer.getAttribute('data-content-id') ||
            cardContainer.getAttribute('data-id'))) ||
        '';
      const hrefIdMatch =
        rawHref.match(/\\/(\\d{6,12})(?:[/?#]|$)/) ||
        rawHref.match(/[?&](?:asset_id|content_id)=(\\d{6,12})/i);
      const thumbIdMatch = thumbUrl.match(/_F_(\\d{6,12})_/);

      const assetId =
        contentIdAttr ||
        (hrefIdMatch ? hrefIdMatch[1] : '') ||
        (thumbIdMatch ? thumbIdMatch[1] : '');

      let fullUrl = '';
      if (rawHref) {
        try {
          fullUrl = new URL(rawHref, 'https://stock.adobe.com').toString();
        } catch {
          fullUrl = '';
        }
      }
      if ((!fullUrl || !/stock\\.adobe\\.com/i.test(fullUrl)) && assetId) {
        fullUrl = \`https://stock.adobe.com/images/id/\${assetId}\`;
      }

      if (!fullUrl || !/stock\\.adobe\\.com/i.test(fullUrl)) continue;

      const dedupeKey = assetId || fullUrl;
      if (seenIds.has(dedupeKey)) continue;

      const rawTitle =
        imgEl.getAttribute('alt') ||
        (anchor && (anchor.getAttribute('title') || anchor.getAttribute('aria-label'))) ||
        (cardContainer && cardContainer.getAttribute('aria-label')) ||
        \`Adobe Stock Asset #\${assetId || extractedItems.length + 1}\`;

      seenIds.add(dedupeKey);
      extractedItems.push({
        id: assetId || \`adobe-\${extractedItems.length + 1}\`,
        title: rawTitle.replace(/\\s+/g, ' ').trim(),
        thumbnailUrl: thumbUrl,
        sourceUrl: fullUrl,
        width: imgEl.naturalWidth ? imgEl.naturalWidth : undefined,
        height: imgEl.naturalHeight ? imgEl.naturalHeight : undefined,
      });

      if (extractedItems.length >= 16) break;
    }

    if (extractedItems.length === 0) {
      if (isAutoAttempt) {
        return;
      }

      updateBannerStatus(
        'No publicly visible search results were detected on the page yet. Make sure visual search results have finished loading (or drag the preview thumbnail below into Adobe’s camera upload box), then click "2. Read Public Results".',
        'error'
      );
      sendStatusToApp({
        status: 'no-results-or-unparsed',
        final: false,
        message:
          'No public result cards were found on the current Adobe Stock page. Search was not marked successful because zero results were retrieved.',
        items: [],
      });
      return;
    }

    hasSentFinalResults = true;
    if (autoPollTimer) clearInterval(autoPollTimer);

    const payload = {
      status: 'results-retrieved',
      final: true,
      message: \`Retrieved \${extractedItems.length} publicly visible similar result(s) from Adobe Stock Visual Search.\`,
      items: extractedItems,
    };

    try {
      navigator.clipboard.writeText(
        JSON.stringify({
          type: 'ADOBE_EXTENSION_CLIPBOARD_RESULTS',
          ...payload,
        })
      );
    } catch {
      // Clipboard copy is optional fallback
    }

    updateBannerStatus(
      \`Success! Sent \${extractedItems.length} public Adobe Stock result(s) back to Adobe Stock Metadata Studio.\`,
      'success'
    );
    sendStatusToApp(payload);
  }

  function renderExtensionAssistantBanner(job) {
    if (bannerEl) bannerEl.remove();

    bannerEl = document.createElement('div');
    bannerEl.id = 'adobe-stock-studio-companion-bar';
    bannerEl.style.cssText = [
      'position:fixed',
      'bottom:16px',
      'right:16px',
      'z-index:2147483647',
      'width:390px',
      'max-width:calc(100vw - 32px)',
      'background:#0B101B',
      'color:#F1F5F9',
      'border:2px solid #0EA5E9',
      'border-radius:8px',
      'padding:12px',
      'box-shadow:0 20px 25px -5px rgba(0,0,0,0.8)',
      'font-family:system-ui,-apple-system,sans-serif',
      'font-size:12px',
    ].join(';');

    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;border-bottom:1px solid #1E293B;padding-bottom:6px;';
    header.innerHTML =
      '<strong style="color:#38BDF8;font-size:12px;">Adobe Stock Visual Similarity Companion (v1.1.0)</strong>';

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText =
      'background:transparent;border:none;color:#94A3B8;cursor:pointer;font-size:13px;';
    closeBtn.onclick = () => bannerEl.remove();
    header.appendChild(closeBtn);

    const previewRow = document.createElement('div');
    previewRow.style.cssText =
      'display:flex;align-items:center;gap:10px;margin-bottom:8px;background:#070B13;padding:6px;border-radius:6px;border:1px solid #1E293B;';

    const img = document.createElement('img');
    img.src = job.imageDataUrl;
    img.alt = job.filename;
    img.draggable = true;
    img.style.cssText =
      'width:48px;height:48px;object-fit:contain;background:#000;border-radius:4px;flex-shrink:0;cursor:grab;border:1px solid #38BDF8;';
    img.ondragstart = (e) => {
      try {
        const file = dataUrlToFile(job.imageDataUrl, job.filename, job.mimeType);
        if (e.dataTransfer) {
          e.dataTransfer.items.add(file);
          e.dataTransfer.setData('text/uri-list', job.imageDataUrl);
        }
      } catch {
        // Ignore dragstart errors
      }
    };

    const metaDiv = document.createElement('div');
    metaDiv.style.cssText = 'min-width:0;flex:1;';
    metaDiv.innerHTML = \`<div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">\${job.filename}</div><div style="color:#94A3B8;font-size:11px;">Auto-submitting image (or drag thumbnail into Adobe camera box)</div>\`;

    previewRow.appendChild(img);
    previewRow.appendChild(metaDiv);

    statusTextEl = document.createElement('div');
    statusTextEl.style.cssText =
      'font-size:11px;line-height:1.4;margin-bottom:10px;color:#E2E8F0;';
    statusTextEl.textContent =
      'Preparing to attach your image to Adobe Stock Visual Search...';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;flex-direction:column;gap:6px;';

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.textContent = '1. Attach / Retry Image in Adobe Visual Search';
    submitBtn.style.cssText =
      'width:100%;padding:7px 10px;background:#0284C7;color:#FFFFFF;border:none;border-radius:5px;font-weight:600;font-size:11px;cursor:pointer;';
    submitBtn.onclick = () => {
      hasSentFinalResults = false;
      void attachImageToAdobeVisualSearch();
    };

    const readBtn = document.createElement('button');
    readBtn.type = 'button';
    readBtn.textContent = '2. Read Public Results & Return to Metadata Studio Now';
    readBtn.style.cssText =
      'width:100%;padding:7px 10px;background:#059669;color:#FFFFFF;border:none;border-radius:5px;font-weight:600;font-size:11px;cursor:pointer;';
    readBtn.onclick = () => readPublicSearchResults(false);

    btnRow.appendChild(submitBtn);
    btnRow.appendChild(readBtn);

    bannerEl.appendChild(header);
    bannerEl.appendChild(previewRow);
    bannerEl.appendChild(statusTextEl);
    bannerEl.appendChild(btnRow);
    document.body.appendChild(bannerEl);
  }

  chrome.runtime.sendMessage({ type: 'GET_PENDING_ADOBE_JOB' }, (response) => {
    if (chrome.runtime.lastError || !response || !response.ok || !response.job) {
      return;
    }
    activeJob = response.job;
    renderExtensionAssistantBanner(activeJob);

    if (activeJob.requireUserApproval !== true) {
      setTimeout(() => {
        void attachImageToAdobeVisualSearch();
      }, 900);
    } else {
      updateBannerStatus(
        'Click "1. Attach / Retry Image in Adobe Visual Search" below to submit your image, or drag the thumbnail into Adobe Stock’s camera icon.',
        'info'
      );
    }
  });
})();`;

export const EXTENSION_README_SOURCE = `# Adobe Stock Metadata Studio — Companion Chrome Extension (Manifest V3 v1.1.0)

One-click Adobe Stock visual similarity checking on \`https://stock.adobe.com/search\` without requiring an Adobe Stock API key.

## 1. Quick Installation (Chrome / Edge / Brave)
1. Click **"Download Extension (.ZIP)"** inside the app and extract the downloaded \`.zip\` archive into a folder on your computer.
2. Open Chrome and go to \`chrome://extensions\`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** (top-left) and select the extracted folder (the folder directly containing \`manifest.json\`).
5. Return to your **Adobe Stock Metadata Studio** tab (or click **"Reload App Frame"** if your tab was already open). The status badge will show **Extension Connected**.

## 2. How the One-Click Workflow Operates
1. Click **"Check Adobe Similar Content"** on any image card in Adobe Stock Metadata Studio.
2. Your app compresses the visual search preview (~60 KB so it never hits Chrome's 5 MB storage limit), sends it to the extension, and opens \`https://stock.adobe.com/search\`.
3. On Adobe Stock, the extension automatically opens the visual search camera input, attaches your image, and watches for the public search results to load.
4. Once public results appear on Adobe Stock, the extension reads the publicly visible result thumbnails, titles, and \`https://stock.adobe.com/...\` links and sends them back to your app tab (and also copies them to your clipboard as a fallback).
5. Your app runs **Gemini Visual Comparison Analysis** comparing the returned public Adobe Stock results against your original image.
`;

export const EXTENSION_SOURCE_FILES: ExtensionSourceFileEntry[] = [
  {
    filename: 'manifest.json',
    title: 'manifest.json (Manifest V3 Configuration)',
    language: 'json',
    description:
      'Declares Manifest V3 service worker, storage/scripting permissions, and content scripts for your app and https://stock.adobe.com/*.',
    content: MANIFEST_JSON_SOURCE,
  },
  {
    filename: 'background.js',
    title: 'background.js (Service Worker)',
    language: 'javascript',
    description:
      'Auto-injects app-bridge.js into open tabs on install, coordinates image handoff to https://stock.adobe.com/search, and syncs results back to all app frames.',
    content: BACKGROUND_JS_SOURCE,
  },
  {
    filename: 'app-bridge.js',
    title: 'app-bridge.js (App Content Script Bridge)',
    language: 'javascript',
    description:
      'Verifies window.location.origin and relays CHECK_ADOBE_SIMILAR_CONTENT and ADOBE_VISUAL_RESULTS_PAYLOAD messages between your app and the extension.',
    content: APP_BRIDGE_JS_SOURCE,
  },
  {
    filename: 'adobe-content.js',
    title: 'adobe-content.js (Adobe Stock Visual Search Assistant)',
    language: 'javascript',
    description:
      'Runs on https://stock.adobe.com/*, automatically attaches your image to Adobe’s visual search camera input, polls for public ftcdn.net result thumbnails, and sends them back to your app.',
    content: ADOBE_CONTENT_JS_SOURCE,
  },
  {
    filename: 'README.md',
    title: 'README.md (Installation & Integration Guide)',
    language: 'markdown',
    description:
      'Step-by-step installation and usage instructions for loading the unpacked extension in chrome://extensions.',
    content: EXTENSION_README_SOURCE,
  },
];

/**
 * Builds a downloadable .zip bundle containing all 5 companion Chrome Extension files
 * directly at the root of the archive (so extracting the ZIP produces a ready-to-load folder
 * with manifest.json at the top level).
 */
export function buildCompanionExtensionZipBundle(): Uint8Array {
  return buildZipArchive(
    EXTENSION_SOURCE_FILES.map((file) => ({
      name: file.filename,
      content: file.content,
    }))
  );
}

/**
 * Validates and sanitizes raw result items coming from the Chrome Extension or clipboard JSON.
 * Never fabricates results and never marks a search as 'results-retrieved' unless at least 1 valid
 * public Adobe Stock item with a real http(s) thumbnail and stock.adobe.com link is present.
 */
export function parseAndValidateExtensionResultsPayload(
  rawInput: unknown
): {
  valid: boolean;
  status: ExtensionVisualCheckStatus;
  message: string;
  items: ExtensionPublicAdobeResultItem[];
  error?: string;
} {
  let parsedInput: unknown = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsedInput = JSON.parse(rawInput);
    } catch {
      return {
        valid: false,
        status: 'no-results-or-unparsed',
        message: 'Invalid JSON string received from extension.',
        items: [],
        error: 'Could not parse JSON payload.',
      };
    }
  }

  if (!parsedInput || typeof parsedInput !== 'object') {
    return {
      valid: false,
      status: 'no-results-or-unparsed',
      message: 'Invalid payload received from extension.',
      items: [],
      error: 'Expected a JSON object payload.',
    };
  }

  const obj = parsedInput as Record<string, unknown>;
  const rawStatus = String(obj.status || '');
  const rawItems = Array.isArray(obj.items) ? obj.items : [];

  const sanitizedItems: ExtensionPublicAdobeResultItem[] = [];
  const seenUrls = new Set<string>();

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const sourceUrl = String(rec.sourceUrl || rec.detailsUrl || rec.originalUrl || '').trim();
    const thumbnailUrl = String(rec.thumbnailUrl || '').trim();
    const title = String(rec.title || 'Adobe Stock Asset').replace(/\s+/g, ' ').trim();

    if (!/^https?:\/\/([a-z0-9-]+\.)*stock\.adobe\.com\//i.test(sourceUrl)) {
      continue;
    }
    if (!/^https?:\/\//i.test(thumbnailUrl)) {
      continue;
    }
    if (seenUrls.has(sourceUrl)) continue;
    seenUrls.add(sourceUrl);

    const idMatch = sourceUrl.match(/\/(\d{6,12})(?:[/?#]|$)/);
    const id = String(rec.id || (idMatch ? idMatch[1] : `adobe-${sanitizedItems.length + 1}`));

    sanitizedItems.push({
      id,
      title: title || `Adobe Stock Asset #${id}`,
      thumbnailUrl,
      sourceUrl,
      width: typeof rec.width === 'number' && rec.width > 0 ? rec.width : undefined,
      height: typeof rec.height === 'number' && rec.height > 0 ? rec.height : undefined,
    });
  }

  if (rawStatus === 'manual-action-required') {
    return {
      valid: true,
      status: 'manual-action-required',
      message:
        String(obj.message || '') ||
        'Manual action required on Adobe Stock (complete visual upload or security check on the opened tab).',
      items: [],
    };
  }

  if (sanitizedItems.length === 0) {
    return {
      valid: false,
      status: 'no-results-or-unparsed',
      message:
        String(obj.message || '') ||
        'No publicly visible Adobe Stock result items were found in the payload. Search is not marked successful until actual public results are retrieved.',
      items: [],
      error: 'Zero valid public Adobe Stock result items found.',
    };
  }

  return {
    valid: true,
    status: 'results-retrieved',
    message:
      String(obj.message || '') ||
      `Retrieved ${sanitizedItems.length} publicly visible result(s) from Adobe Stock Visual Search.`,
    items: sanitizedItems,
  };
}

/**
 * Converts validated ExtensionPublicAdobeResultItem[] into AdobeStockApiSimilarItem[]
 * so they seamlessly integrate with the existing Adobe Distinct Content Review Report.
 */
export function mapExtensionItemsToAdobeSimilarItems(
  items: ExtensionPublicAdobeResultItem[]
): AdobeStockApiSimilarItem[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    thumbnailUrl: item.thumbnailUrl,
    detailsUrl: item.sourceUrl,
    width: item.width,
    height: item.height,
  }));
}

/**
 * Deterministic fallback analysis comparing returned public Adobe Stock results against
 * the contributor's uploaded image metadata when offline or if Gemini API is unavailable.
 */
export function buildHeuristicExtensionComparisonAnalysis(input: {
  filename: string;
  targetMetadata?: StockMetadataResult | null;
  items: ExtensionPublicAdobeResultItem[];
}): GeminiExtensionComparisonAnalysis {
  const { filename, targetMetadata, items } = input;
  const targetTitle = targetMetadata?.title || filename;
  const targetKeywords = (targetMetadata?.keywords || []).map((k) => k.toLowerCase());
  const titleWords = targetTitle
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  let highOverlapCount = 0;
  const overlappingTitles: string[] = [];

  for (const item of items) {
    const itemLower = item.title.toLowerCase();
    const shared = titleWords.filter((w) => itemLower.includes(w));
    const kwHits = targetKeywords.slice(0, 10).filter((kw) => itemLower.includes(kw));
    if (shared.length >= 3 || kwHits.length >= 2) {
      highOverlapCount++;
      overlappingTitles.push(`"${item.title}" (#${item.id})`);
    }
  }

  const recommendedAction: ContributorSimilarityDecision =
    highOverlapCount >= 3 ? 'Review' : 'Keep';

  return {
    similarImagesFoundCount: items.length,
    overallAssessment:
      items.length === 0
        ? 'No public visual search results were returned to compare.'
        : highOverlapCount > 0
        ? `Compared "${targetTitle}" against ${items.length} actual public Adobe Stock result(s). Found ${highOverlapCount} closely related catalog asset(s) sharing primary subject and descriptive terms.`
        : `Compared "${targetTitle}" against ${items.length} public Adobe Stock visual search result(s). Returned assets share broad aesthetic themes but differ in specific title subjects.`,
    importantVisualSimilarities:
      overlappingTitles.length > 0
        ? [
            `Primary subject & keyword overlap detected with ${overlappingTitles.slice(0, 3).join(', ')}.`,
            `Shared commercial stock category (${targetMetadata?.category || 'General'}) and visual search cluster on Adobe Stock.`,
          ]
        : [
            `Returned ${items.length} visually proximate public result(s) from Adobe Stock’s reverse-image index.`,
            'Broad color palette and general subject category align with existing public catalog assets.',
          ],
    compositionDifferences: [
      'Verify that your framing, camera angle, focal length, and negative copy-space placement differ clearly from the top returned thumbnails.',
      'Ensure lighting direction, foreground/background depth, and subject arrangement tell a distinct visual story.',
    ],
    possibleDuplicateConcerns:
      highOverlapCount >= 2
        ? [
            `${highOverlapCount} public Adobe Stock result(s) closely match your subject phrasing. Inspect the returned thumbnails carefully to ensure your upload is not a near-duplicate or common AI prompt concept.`,
            'If your image is part of a batch or AI generation series, submit only the single strongest frame.',
          ]
        : [
            'No exact title duplicates detected among the returned public results, but always visually inspect the top thumbnails for composition redundancy.',
          ],
    adobeDistinctContentReminders: [
      'Adobe Stock Distinct Content Rule: Do not submit multiple images with minor color, filter, crop, flip, or slight angle variations.',
      'For Generative AI content, curate aggressively and submit only the most distinct, highest-utility variation per concept.',
      `Official Guideline: ${ADOBE_DISTINCT_CONTENT_GUIDELINE_URL}`,
    ],
    recommendedAction,
    analyzedBy: 'Local Heuristic Comparison Engine',
    analyzedAt: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}
