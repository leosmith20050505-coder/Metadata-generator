/**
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

  /**
   * Locates Adobe Stock's visual search camera button or file input and attaches
   * the selected image file using both native HTMLInputElement.prototype.files setter
   * and DataTransfer drop events.
   */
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

    // Also dispatch DragEvent('drop') on any visible dropzone container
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
      // After 2+ seconds (or when URL/DOM reflects search results), attempt extraction
      if (attempts >= 2 || isVisualSearchUrl()) {
        readPublicSearchResults(true);
      }
    }, 1500);
  }

  /**
   * Reads publicly visible search result cards on https://stock.adobe.com
   * Supports all regional Adobe Stock paths and ftcdn.net result thumbnails.
   */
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

    // 1. Collect all result cards / links / ftcdn.net thumbnails in the search results grid
    const candidateImgs = Array.from(
      document.querySelectorAll(
        '[data-t*="search-result"] img, .search-result-cell img, .thumb-frame img, [data-content-id] img, img[src*="ftcdn.net"], a[href*="/images/"] img, a[href*="/templates/"] img, a[href*="/video/"] img, a[href*="/3d-assets/"] img'
      )
    );

    for (const imgEl of candidateImgs) {
      // Skip our own companion banner preview thumbnail
      if (bannerEl && bannerEl.contains(imgEl)) continue;

      const thumbUrl =
        imgEl.currentSrc ||
        imgEl.getAttribute('src') ||
        imgEl.getAttribute('data-src') ||
        imgEl.getAttribute('data-lazy-src') ||
        '';

      if (!thumbUrl || !/^https?:\/\//i.test(thumbUrl)) continue;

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

      // Extract Adobe Stock numeric asset ID from card attribute, link href, or ftcdn.net thumbnail URL
      const contentIdAttr =
        (cardContainer &&
          (cardContainer.getAttribute('data-content-id') ||
            cardContainer.getAttribute('data-id'))) ||
        '';
      const hrefIdMatch =
        rawHref.match(/\/(\d{6,12})(?:[/?#]|$)/) ||
        rawHref.match(/[?&](?:asset_id|content_id)=(\d{6,12})/i);
      const thumbIdMatch = thumbUrl.match(/_F_(\d{6,12})_/);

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
      if ((!fullUrl || !/stock\.adobe\.com/i.test(fullUrl)) && assetId) {
        fullUrl = `https://stock.adobe.com/images/id/${assetId}`;
      }

      if (!fullUrl || !/stock\.adobe\.com/i.test(fullUrl)) continue;

      const dedupeKey = assetId || fullUrl;
      if (seenIds.has(dedupeKey)) continue;

      const rawTitle =
        imgEl.getAttribute('alt') ||
        (anchor && (anchor.getAttribute('title') || anchor.getAttribute('aria-label'))) ||
        (cardContainer && cardContainer.getAttribute('aria-label')) ||
        `Adobe Stock Asset #${assetId || extractedItems.length + 1}`;

      seenIds.add(dedupeKey);
      extractedItems.push({
        id: assetId || `adobe-${extractedItems.length + 1}`,
        title: rawTitle.replace(/\s+/g, ' ').trim(),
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
      message: `Retrieved ${extractedItems.length} publicly visible similar result(s) from Adobe Stock Visual Search.`,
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
      `Success! Sent ${extractedItems.length} public Adobe Stock result(s) back to Adobe Stock Metadata Studio.`,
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
    metaDiv.innerHTML = `<div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${job.filename}</div><div style="color:#94A3B8;font-size:11px;">Auto-submitting image (or drag thumbnail into Adobe camera box)</div>`;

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

  // Check if there is a pending visual similarity job from the app
  chrome.runtime.sendMessage({ type: 'GET_PENDING_ADOBE_JOB' }, (response) => {
    if (chrome.runtime.lastError || !response || !response.ok || !response.job) {
      return;
    }
    activeJob = response.job;
    renderExtensionAssistantBanner(activeJob);

    // Automatically attach the image unless user explicitly requested manual approval step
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
})();
