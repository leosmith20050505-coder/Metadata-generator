import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ExternalLink,
  Lock,
  CheckCircle2,
  Copy,
  Check,
  Camera,
  Sparkles,
  AlertTriangle,
  Info,
  X,
  Layers,
  Globe,
  RefreshCw,
  Database,
  Trash2,
  Upload,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Key,
  ChevronLeft,
  ChevronRight,
  Award,
  BookOpen,
  Puzzle,
  Download,
  Code2,
  ClipboardPaste,
} from 'lucide-react';
import {
  ADOBE_DISTINCT_CONTENT_GUIDELINE_URL,
  AdobeDistinctContentReviewReport,
  AdobeStockVisualSearchResult,
  ContributorSimilarityDecision,
  DirectSimilarImageMatch,
  ImageSimilarityFingerprint,
  MarketplaceSearchSessionRecord,
  MarketplaceSearchStatus,
  SIMILARITY_DETECTION_CATEGORY_LABELS,
  SIMILARITY_MARKETPLACE_SOURCES,
  SIMILARITY_SEARCH_MODES,
  SavedLibraryImageRecord,
  SimilarityMarketplaceSource,
  SimilarityReviewStatus,
  SimilaritySearchMode,
  buildBatchCurationGroups,
  buildFingerprintFromRgbVectors,
  buildMarketplaceSearchUrl,
  buildSimilaritySearchQuery,
  compareCandidateForSimilarity,
  deriveOverallSimilarityReviewStatus,
  evaluateAdobeDistinctContentReview,
} from '../utils/similarityChecker';
import {
  EXTENSION_BRIDGE_APP_SOURCE,
  EXTENSION_BRIDGE_EXT_SOURCE,
  EXTENSION_SOURCE_FILES,
  ExtensionPublicAdobeResultItem,
  ExtensionVisualSearchSession,
  GeminiExtensionComparisonAnalysis,
  buildCompanionExtensionZipBundle,
  buildHeuristicExtensionComparisonAnalysis,
  compressImageDataUrlForExtension,
  mapExtensionItemsToAdobeSimilarItems,
  parseAndValidateExtensionResultsPayload,
} from '../utils/chromeExtensionBridge';
import { formatFileSize } from '../utils/metadataUtils';
import { BatchImageJob } from './BatchQueuePanel';

interface StockSimilarityModalProps {
  isOpen: boolean;
  activeJob: BatchImageJob | null;
  jobs: BatchImageJob[];
  savedLibrary: SavedLibraryImageRecord[];
  isLight: boolean;
  onClose: () => void;
  onSelectJob: (jobId: string) => void;
  onTriggerUpload: () => void;
  onSaveJobToLibrary: (job: BatchImageJob) => void;
  onSaveAllCompletedToLibrary: () => void;
  onRemoveFromLibrary: (libraryId: string) => void;
  onClearLibrary: () => void;
  onCreateTestVariationJob: (
    sourceJob: BatchImageJob,
    variationType: 'color-filter' | 'crop-zoom' | 'flip-horizontal'
  ) => void;
  onUpdateJobSimilarityResults: (
    jobId: string,
    matches: DirectSimilarImageMatch[],
    recommendedStatus: SimilarityReviewStatus,
    adobeReport?: AdobeDistinctContentReviewReport,
    adobeVisualSearch?: AdobeStockVisualSearchResult | null,
    extensionSession?: ExtensionVisualSearchSession | null
  ) => void;
  onUpdateSimilarityReviewStatus: (
    jobId: string,
    status: SimilarityReviewStatus
  ) => void;
  onUpdateContributorDecision: (
    jobId: string,
    decision: ContributorSimilarityDecision
  ) => void;
  onCheckAllImagesSimilarity?: () => Promise<void>;
  isCheckingAllImages?: boolean;
  autoLaunchExtensionTrigger?: number;
}

const DEFAULT_SELECTED_SOURCE_IDS = [
  'adobe-stock',
  'shutterstock',
  'freepik',
  'vecteezy',
  '123rf',
  'depositphotos',
  'dreamstime',
  'istock',
  'getty-images',
  'alamy',
];

const REVIEW_STATUS_OPTIONS: SimilarityReviewStatus[] = [
  'LOW SIMILARITY',
  'POSSIBLY SIMILAR',
  'HIGH SIMILARITY',
];

const DECISION_OPTIONS: ContributorSimilarityDecision[] = [
  'Keep',
  'Review',
  'Exclude',
];

/**
 * Extracts a multi-transform ImageSimilarityFingerprint (full 8x8 RGB + inner 70% center-crop 8x8 RGB +
 * zero-mean luminance + rotated/flipped grids + 12-bin color histogram) in the browser canvas.
 */
export async function extractBrowserImageFingerprint(
  dataUrl: string
): Promise<ImageSimilarityFingerprint> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 8;
        canvas.height = 8;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(buildFingerprintFromRgbVectors(new Array(192).fill(0)));
          return;
        }

        // 1. Full image 8x8 RGB sample
        ctx.drawImage(img, 0, 0, 8, 8);
        const fullData = ctx.getImageData(0, 0, 8, 8).data;
        const fullRgb: number[] = [];
        for (let i = 0; i < fullData.length; i += 4) {
          fullRgb.push(
            fullData[i] / 255,
            fullData[i + 1] / 255,
            fullData[i + 2] / 255
          );
        }

        // 2. Inner 70% center crop 8x8 RGB sample
        const w = img.naturalWidth || 800;
        const h = img.naturalHeight || 600;
        const sx = Math.round(w * 0.15);
        const sy = Math.round(h * 0.15);
        const sw = Math.max(1, Math.round(w * 0.7));
        const sh = Math.max(1, Math.round(h * 0.7));
        ctx.clearRect(0, 0, 8, 8);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 8, 8);
        const cropData = ctx.getImageData(0, 0, 8, 8).data;
        const cropRgb: number[] = [];
        for (let i = 0; i < cropData.length; i += 4) {
          cropRgb.push(
            cropData[i] / 255,
            cropData[i + 1] / 255,
            cropData[i + 2] / 255
          );
        }

        resolve(buildFingerprintFromRgbVectors(fullRgb, cropRgb));
      } catch {
        resolve(buildFingerprintFromRgbVectors(new Array(192).fill(0)));
      }
    };
    img.onerror = () =>
      resolve(buildFingerprintFromRgbVectors(new Array(192).fill(0)));
    img.src = dataUrl;
  });
}

export const StockSimilarityModal: React.FC<StockSimilarityModalProps> = ({
  isOpen,
  activeJob,
  jobs,
  savedLibrary,
  isLight,
  onClose,
  onSelectJob,
  onTriggerUpload,
  onSaveJobToLibrary,
  onSaveAllCompletedToLibrary,
  onRemoveFromLibrary,
  onClearLibrary,
  onCreateTestVariationJob,
  onUpdateJobSimilarityResults,
  onUpdateSimilarityReviewStatus,
  onUpdateContributorDecision,
  onCheckAllImagesSimilarity,
  isCheckingAllImages = false,
  autoLaunchExtensionTrigger = 0,
}) => {
  const [searchMode, setSearchMode] = useState<SimilaritySearchMode>('visually-similar');
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>(
    DEFAULT_SELECTED_SOURCE_IDS
  );
  const [customQueryOverride, setCustomQueryOverride] = useState<string>('');
  const [copiedUrlId, setCopiedUrlId] = useState<string | null>(null);
  const [showLibraryManager, setShowLibraryManager] = useState<boolean>(false);

  // Adobe API Setup & Visual Search state
  const [showAdobeApiSetup, setShowAdobeApiSetup] = useState<boolean>(false);
  const [adobeApiKeyInput, setAdobeApiKeyInput] = useState<string>('');
  const [adobeProductInput, setAdobeProductInput] = useState<string>(
    'AdobeStockMetadataStudio/1.0'
  );
  const [adobeConfigSaveMessage, setAdobeConfigSaveMessage] = useState<string | null>(null);
  const [isSavingAdobeConfig, setIsSavingAdobeConfig] = useState<boolean>(false);
  const [isRunningAdobeVisualSearch, setIsRunningAdobeVisualSearch] =
    useState<boolean>(false);
  const [adobeVisualLimit, setAdobeVisualLimit] = useState<number>(12);

  // Companion Chrome Extension (Manifest V3 — No API Key) state
  const [extensionDetected, setExtensionDetected] = useState<boolean>(false);
  const [extensionVersion, setExtensionVersion] = useState<string>('1.1.0');
  const [requireExtensionUserApproval, setRequireExtensionUserApproval] =
    useState<boolean>(false);
  const [showExtensionSourceDrawer, setShowExtensionSourceDrawer] =
    useState<boolean>(false);
  const [activeExtensionSourceTab, setActiveExtensionSourceTab] =
    useState<string>('manifest.json');
  const [copiedExtensionFile, setCopiedExtensionFile] = useState<string | null>(null);
  const [showExtensionImportDrawer, setShowExtensionImportDrawer] =
    useState<boolean>(false);
  const [extensionImportJsonText, setExtensionImportJsonText] = useState<string>('');
  const [extensionImportError, setExtensionImportError] = useState<string | null>(null);
  const [isAnalyzingExtensionWithGemini, setIsAnalyzingExtensionWithGemini] =
    useState<boolean>(false);

  const extensionDetectedRef = useRef<boolean>(false);
  const dispatchedRequestsRef = useRef<Set<string>>(new Set());
  const lastHandledAutoTriggerRef = useRef<number>(0);
  const relayPopupRef = useRef<Window | null>(null);

  const DIRECT_RUN_APP_DEV_URL =
    'https://ais-dev-irjsk2epr6mekp777ybzg4-1014282210343.asia-east1.run.app';

  // Per-source search status & results for the currently selected image
  const [sessionRecords, setSessionRecords] = useState<
    Record<string, MarketplaceSearchSessionRecord>
  >({});

  // Server API configuration state
  const [apiConfig, setApiConfig] = useState<{
    adobeStockApiConfigured: boolean;
    adobeStockProductHeader: string;
    shutterstockApiConfigured: boolean;
  }>({
    adobeStockApiConfigured: false,
    adobeStockProductHeader: 'AdobeStockMetadataStudio/1.0',
    shutterstockApiConfigured: false,
  });
  const [isRunningApiSearch, setIsRunningApiSearch] = useState<boolean>(false);

  // Local Batch + Local Saved Library Comparison results
  const [localDetectedMatches, setLocalDetectedMatches] = useState<DirectSimilarImageMatch[]>([]);
  const [hasRunLocalCheck, setHasRunLocalCheck] = useState<boolean>(false);
  const [isRunningLocalCheck, setIsRunningLocalCheck] = useState<boolean>(false);

  const postMessageToExtensionBridges = (message: Record<string, unknown>) => {
    try {
      window.postMessage(message, window.location.origin);
    } catch {
      // Ignore postMessage failure
    }
    try {
      if (relayPopupRef.current && !relayPopupRef.current.closed) {
        relayPopupRef.current.postMessage(message, '*');
      }
    } catch {
      // Ignore cross-window relay postMessage failure
    }
  };

  const checkDomAndPingExtension = () => {
    try {
      const domVer = document.documentElement?.getAttribute(
        'data-adobe-stock-companion-ext'
      );
      if (domVer) {
        extensionDetectedRef.current = true;
        setExtensionDetected(true);
        setExtensionVersion(domVer);
      }
    } catch {
      // Ignore DOM attribute checks
    }

    postMessageToExtensionBridges({
      source: EXTENSION_BRIDGE_APP_SOURCE,
      type: 'PING_EXTENSION',
    });
  };

  useEffect(() => {
    checkDomAndPingExtension();
    const interval = setInterval(() => {
      if (!extensionDetectedRef.current) {
        checkDomAndPingExtension();
      }
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/similarity/config')
      .then((r) => r.json())
      .then((data) => {
        setApiConfig({
          adobeStockApiConfigured: Boolean(data.adobeStockApiConfigured),
          adobeStockProductHeader:
            data.adobeStockProductHeader || 'AdobeStockMetadataStudio/1.0',
          shutterstockApiConfigured: Boolean(data.shutterstockApiConfigured),
        });
        if (data.adobeStockProductHeader) {
          setAdobeProductInput(data.adobeStockProductHeader);
        }
      })
      .catch(() => {});

    checkDomAndPingExtension();
  }, [isOpen]);

  // Listen for origin-verified messages from the Companion Chrome Extension (app-bridge.js or *.run.app relay.html)
  useEffect(() => {
    const isTrustedExtensionOrigin = (event: MessageEvent): boolean => {
      if (event.source === window && event.origin === window.location.origin) {
        return true;
      }
      if (/^https:\/\/[a-z0-9-]+\.asia-east1\.run\.app$/i.test(event.origin)) {
        return true;
      }
      return false;
    };

    const handleBridgeMessage = (event: MessageEvent) => {
      if (!isTrustedExtensionOrigin(event)) return;
      const data = event.data;
      if (!data || data.source !== EXTENSION_BRIDGE_EXT_SOURCE) return;

      if (data.type === 'EXTENSION_READY') {
        extensionDetectedRef.current = true;
        setExtensionDetected(true);
        if (data.version) setExtensionVersion(String(data.version));
        return;
      }

      if (data.type === 'ADOBE_CHECK_DISPATCHED') {
        extensionDetectedRef.current = true;
        setExtensionDetected(true);
        const reqId = String(data.payload?.requestId || '');
        if (reqId) {
          dispatchedRequestsRef.current.add(reqId);
        }
        if (activeJob) {
          const ok = Boolean(data.payload?.ok);
          const sessionUpdate: ExtensionVisualSearchSession = {
            status: ok ? 'waiting-on-adobe-tab' : 'manual-action-required',
            requestId: reqId || `req-${Date.now()}`,
            message: ok
              ? 'Opened https://stock.adobe.com/search via Companion Chrome Extension. The extension is attaching your image and reading public visual search results...'
              : String(
                  data.payload?.error ||
                    'Extension could not open Adobe Stock tab automatically. Please click "Reload App Frame" or use the manual search button.'
                ),
            checkedAt: new Date().toLocaleTimeString(),
            items: activeJob.extensionVisualSession?.items || [],
            geminiAnalysis: activeJob.extensionVisualSession?.geminiAnalysis || null,
          };
          void runLocalAndLibraryComparison(
            activeJob,
            activeJob.adobeVisualSearch || null,
            sessionUpdate
          );
        }
        return;
      }

      if (data.type === 'ADOBE_VISUAL_RESULTS_PAYLOAD' && activeJob) {
        extensionDetectedRef.current = true;
        setExtensionDetected(true);
        void handleProcessIncomingExtensionPayload(data.payload);
      }
    };

    window.addEventListener('message', handleBridgeMessage);
    return () => window.removeEventListener('message', handleBridgeMessage);
  }, [activeJob?.id, jobs.length]);

  // Run local comparison against current batch + saved library automatically whenever activeJob changes while modal is open
  useEffect(() => {
    setSessionRecords({});
    setCustomQueryOverride('');
    if (!isOpen || !activeJob) {
      setLocalDetectedMatches([]);
      setHasRunLocalCheck(false);
      return;
    }
    void runLocalAndLibraryComparison(activeJob, activeJob.adobeVisualSearch || null);
  }, [isOpen, activeJob?.id, jobs.length, savedLibrary.length]);

  const runLocalAndLibraryComparison = async (
    targetJob: BatchImageJob,
    visualSearchOverride?: AdobeStockVisualSearchResult | null,
    extensionSessionOverride?: ExtensionVisualSearchSession | null
  ) => {
    setIsRunningLocalCheck(true);

    const targetFp =
      targetJob.fingerprint || (await extractBrowserImageFingerprint(targetJob.dataUrl));

    const detected: DirectSimilarImageMatch[] = [];

    // 1. Compare against other images in the Current Upload Batch
    const otherJobs = jobs.filter((j) => j.id !== targetJob.id);
    const currentBatchJobIds = new Set(jobs.map((j) => j.id));

    for (const candidate of otherJobs) {
      const candFp =
        candidate.fingerprint || (await extractBrowserImageFingerprint(candidate.dataUrl));
      const match = compareCandidateForSimilarity(
        {
          id: targetJob.id,
          signature: targetJob.signature,
          filename: targetJob.filename,
          width: targetJob.width,
          height: targetJob.height,
          metadata: targetJob.baseMetadata,
          fingerprint: targetFp,
        },
        {
          id: candidate.id,
          signature: candidate.signature,
          filename: candidate.filename,
          thumbnailUrl: candidate.dataUrl,
          width: candidate.width,
          height: candidate.height,
          title: candidate.baseMetadata?.title || candidate.filename,
          keywords: candidate.baseMetadata?.keywords || [],
          category: candidate.baseMetadata?.category,
          isLikelyGenerativeAI:
            candidate.baseMetadata?.generativeAIDisclosure?.isLikelyGenerativeAI,
          fingerprint: candFp,
          origin: 'local-batch',
        }
      );
      if (match) {
        detected.push(match);
      }
    }

    // 2. Compare against Previously Processed & Locally Saved Image Library
    for (const savedItem of savedLibrary) {
      if (currentBatchJobIds.has(savedItem.id)) continue;

      const match = compareCandidateForSimilarity(
        {
          id: targetJob.id,
          signature: targetJob.signature,
          filename: targetJob.filename,
          width: targetJob.width,
          height: targetJob.height,
          metadata: targetJob.baseMetadata,
          fingerprint: targetFp,
        },
        {
          id: savedItem.id,
          signature: savedItem.signature,
          filename: savedItem.filename,
          thumbnailUrl: savedItem.thumbnailDataUrl,
          width: savedItem.width,
          height: savedItem.height,
          title: savedItem.title,
          keywords: savedItem.keywords,
          category: savedItem.category,
          isLikelyGenerativeAI: savedItem.isLikelyGenerativeAI,
          fingerprint: savedItem.fingerprint,
          origin: 'local-saved-library',
        }
      );
      if (match) {
        detected.push(match);
      }
    }

    detected.sort((a, b) => (b.similarityScore || 0) - (a.similarityScore || 0));

    const extSession =
      extensionSessionOverride !== undefined
        ? extensionSessionOverride
        : targetJob.extensionVisualSession || null;

    // Combine API visual search results or Extension public visual search results for the Distinct Content report
    let visualResult =
      visualSearchOverride !== undefined
        ? visualSearchOverride
        : targetJob.adobeVisualSearch || null;

    if (
      (!visualResult || visualResult.items.length === 0) &&
      extSession &&
      extSession.items.length > 0
    ) {
      visualResult = {
        configured: true,
        status: 'api-completed',
        message: extSession.message,
        endpointUsed: 'https://stock.adobe.com/search (Companion Chrome Extension)',
        productHeaderUsed: 'CompanionChromeExtension/1.0.0',
        totalResults: extSession.items.length,
        offset: 0,
        limit: extSession.items.length,
        hasMore: false,
        items: mapExtensionItemsToAdobeSimilarItems(extSession.items),
        checkedAt: extSession.checkedAt,
      };
    }

    const adobeReport = evaluateAdobeDistinctContentReview({
      target: {
        id: targetJob.id,
        filename: targetJob.filename,
        width: targetJob.width,
        height: targetJob.height,
        metadata: targetJob.baseMetadata,
        fingerprint: targetFp,
      },
      localAndLibraryMatches: detected,
      adobeVisualSearch: visualResult,
      otherBatchMetadatas: otherJobs.map((j) => ({
        id: j.id,
        filename: j.filename,
        metadata: j.baseMetadata,
      })),
    });

    const recommendedStatus = deriveOverallSimilarityReviewStatus(detected);
    setLocalDetectedMatches(detected);
    setHasRunLocalCheck(true);
    setIsRunningLocalCheck(false);

    onUpdateJobSimilarityResults(
      targetJob.id,
      detected,
      recommendedStatus,
      adobeReport,
      visualResult,
      extSession
    );
  };

  /**
   * Sends the active image securely to the Companion Chrome Extension via origin-verified window.postMessage
   * and the *.run.app relay iframes (so both v1.0.0 and v1.1.0 unpacked extensions receive it).
   * Compresses the image preview (~60 KB) so chrome.storage.local never hits the 5 MB quota in v1.0.0 or v1.1.0,
   * and waits asynchronously for ADOBE_CHECK_DISPATCHED before concluding the extension is not detected.
   */
  const handleLaunchExtensionAdobeCheck = async (targetJobOverride?: BatchImageJob) => {
    const jobToUse = targetJobOverride || activeJob;
    if (!jobToUse) return;
    const requestId = `ext-${Date.now()}`;

    checkDomAndPingExtension();

    // Compress imageDataUrl to ~60 KB JPEG so chrome.storage.local (5 MB quota) never fails on large stock photos
    const compressedDataUrl = await compressImageDataUrlForExtension(
      jobToUse.dataUrl,
      800,
      0.82
    );

    postMessageToExtensionBridges({
      source: EXTENSION_BRIDGE_APP_SOURCE,
      type: 'CHECK_ADOBE_SIMILAR_CONTENT',
      payload: {
        jobId: jobToUse.id,
        requestId,
        filename: jobToUse.filename,
        mimeType: 'image/jpeg',
        imageDataUrl: compressedDataUrl,
        title: jobToUse.baseMetadata?.title || jobToUse.filename,
        requireUserApproval: requireExtensionUserApproval,
      },
    });

    // Wait up to 550ms for app-bridge.js (or relay.html) to respond with ADOBE_CHECK_DISPATCHED or EXTENSION_READY
    await new Promise((r) => setTimeout(r, 550));

    if (
      !dispatchedRequestsRef.current.has(requestId) &&
      !extensionDetectedRef.current
    ) {
      setShowExtensionSourceDrawer(true);
      const notDetectedSession: ExtensionVisualSearchSession = {
        status: 'extension-not-detected',
        requestId,
        message:
          'Companion Chrome Extension was not detected in this embedded preview frame. Because v1.0.0 matches *.run.app tabs, either click "Open App in Direct Tab (Instant Extension Connection)" above, or download Extension v1.1 (.ZIP) below and click Update/Reload in chrome://extensions. Search is NOT marked successful until actual public results are retrieved.',
        checkedAt: new Date().toLocaleTimeString(),
        items: jobToUse.extensionVisualSession?.items || [],
        geminiAnalysis: jobToUse.extensionVisualSession?.geminiAnalysis || null,
      };
      await runLocalAndLibraryComparison(
        jobToUse,
        jobToUse.adobeVisualSearch || null,
        notDetectedSession
      );
    }
  };

  // Automatically trigger the 1-click extension check when user clicks "Check Adobe Similar Content" on an image card
  useEffect(() => {
    if (
      isOpen &&
      activeJob &&
      autoLaunchExtensionTrigger > 0 &&
      autoLaunchExtensionTrigger !== lastHandledAutoTriggerRef.current
    ) {
      lastHandledAutoTriggerRef.current = autoLaunchExtensionTrigger;
      void handleLaunchExtensionAdobeCheck(activeJob);
    }
  }, [isOpen, activeJob?.id, autoLaunchExtensionTrigger]);

  const handleQuickPasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        setShowExtensionImportDrawer(true);
        setExtensionImportError(
          'Clipboard is empty. Click "2. Read Public Results" on the Adobe Stock tab first, or paste the JSON manually below.'
        );
        return;
      }
      setExtensionImportJsonText(text);
      const parsed = JSON.parse(text);
      await handleProcessIncomingExtensionPayload(parsed);
    } catch {
      setShowExtensionImportDrawer(true);
      setExtensionImportError(
        'Browser requested manual paste permission. Press Ctrl+V / Cmd+V in the box below and click "Validate Public Results & Run Gemini Comparison".'
      );
    }
  };

  const handleRunGeminiAnalysisOnExtensionItems = async (
    targetJob: BatchImageJob,
    items: ExtensionPublicAdobeResultItem[],
    existingSession: ExtensionVisualSearchSession
  ) => {
    if (items.length === 0) return;
    setIsAnalyzingExtensionWithGemini(true);
    try {
      const res = await fetch('/api/adobe/analyze-visual-results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: targetJob.dataUrl,
          mimeType: targetJob.mimeType,
          filename: targetJob.filename,
          currentMetadata: targetJob.baseMetadata,
          adobeResults: items,
        }),
      });
      const data = await res.json();
      let analysis: GeminiExtensionComparisonAnalysis;
      if (res.ok && data.analysis) {
        analysis = data.analysis;
      } else {
        analysis = buildHeuristicExtensionComparisonAnalysis({
          filename: targetJob.filename,
          targetMetadata: targetJob.baseMetadata,
          items,
        });
      }

      const updatedSession: ExtensionVisualSearchSession = {
        ...existingSession,
        geminiAnalysis: analysis,
      };
      await runLocalAndLibraryComparison(
        targetJob,
        targetJob.adobeVisualSearch || null,
        updatedSession
      );
    } catch {
      const fallback = buildHeuristicExtensionComparisonAnalysis({
        filename: targetJob.filename,
        targetMetadata: targetJob.baseMetadata,
        items,
      });
      const updatedSession: ExtensionVisualSearchSession = {
        ...existingSession,
        geminiAnalysis: fallback,
      };
      await runLocalAndLibraryComparison(
        targetJob,
        targetJob.adobeVisualSearch || null,
        updatedSession
      );
    } finally {
      setIsAnalyzingExtensionWithGemini(false);
    }
  };

  const handleProcessIncomingExtensionPayload = async (rawPayload: unknown) => {
    if (!activeJob) return;
    setExtensionImportError(null);
    const parsed = parseAndValidateExtensionResultsPayload(rawPayload);

    const initialAnalysis =
      parsed.items.length > 0
        ? buildHeuristicExtensionComparisonAnalysis({
            filename: activeJob.filename,
            targetMetadata: activeJob.baseMetadata,
            items: parsed.items,
          })
        : null;

    const newSession: ExtensionVisualSearchSession = {
      status: parsed.status,
      requestId: `ext-${Date.now()}`,
      message: parsed.message,
      checkedAt: new Date().toLocaleTimeString(),
      items: parsed.items,
      geminiAnalysis: initialAnalysis,
    };

    if (!parsed.valid && parsed.status !== 'manual-action-required') {
      setExtensionImportError(parsed.error || parsed.message);
      await runLocalAndLibraryComparison(
        activeJob,
        activeJob.adobeVisualSearch || null,
        newSession
      );
      return;
    }

    await runLocalAndLibraryComparison(
      activeJob,
      activeJob.adobeVisualSearch || null,
      newSession
    );

    if (parsed.items.length > 0) {
      void handleRunGeminiAnalysisOnExtensionItems(
        activeJob,
        parsed.items,
        newSession
      );
    }
  };

  const handleDownloadExtensionZip = () => {
    const zipBytes = buildCompanionExtensionZipBundle();
    const blob = new Blob([zipBytes as BlobPart], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'adobe-stock-similarity-companion-extension-mv3.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyExtensionSourceFile = async (filename: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedExtensionFile(filename);
    setTimeout(() => setCopiedExtensionFile(null), 1800);
  };

  const handleSaveAdobeApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingAdobeConfig(true);
    setAdobeConfigSaveMessage(null);
    try {
      const res = await fetch('/api/similarity/adobe-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adobeApiKey: adobeApiKeyInput.trim(),
          adobeProduct: adobeProductInput.trim() || 'AdobeStockMetadataStudio/1.0',
        }),
      });
      const data = await res.json();
      setApiConfig((prev) => ({
        ...prev,
        adobeStockApiConfigured: Boolean(data.adobeStockApiConfigured),
        adobeStockProductHeader:
          data.adobeStockProductHeader || 'AdobeStockMetadataStudio/1.0',
      }));
      setAdobeApiKeyInput('');
      setAdobeConfigSaveMessage(data.message || 'Adobe Stock API configuration updated.');
    } catch (err) {
      setAdobeConfigSaveMessage(
        err instanceof Error ? err.message : 'Failed to update Adobe Stock API configuration.'
      );
    } finally {
      setIsSavingAdobeConfig(false);
    }
  };

  const handleRunAdobeVisualSimilaritySearch = async (newOffset = 0) => {
    if (!activeJob) return;
    setIsRunningAdobeVisualSearch(true);
    try {
      const res = await fetch('/api/adobe/visual-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: activeJob.dataUrl,
          mimeType: activeJob.mimeType,
          filename: activeJob.filename,
          limit: adobeVisualLimit,
          offset: Math.max(0, newOffset),
        }),
      });
      const data: AdobeStockVisualSearchResult = await res.json();
      await runLocalAndLibraryComparison(activeJob, data);
    } catch (err) {
      const fallbackError: AdobeStockVisualSearchResult = {
        configured: apiConfig.adobeStockApiConfigured,
        status: 'api-error',
        endpointUsed: 'https://stock.adobe.io/Rest/Media/1/Search/Files',
        productHeaderUsed: apiConfig.adobeStockProductHeader,
        totalResults: 0,
        items: [],
        offset: newOffset,
        limit: adobeVisualLimit,
        hasMore: false,
        message:
          err instanceof Error
            ? err.message
            : 'Network error calling Adobe Stock Visual Search endpoint.',
        checkedAt: new Date().toLocaleTimeString(),
      };
      await runLocalAndLibraryComparison(activeJob, fallbackError);
    } finally {
      setIsRunningAdobeVisualSearch(false);
    }
  };

  // Compute side-by-side image curation groups across current batch
  const batchCurationGroups = useMemo(() => {
    if (jobs.length < 2) return [];
    return buildBatchCurationGroups(jobs);
  }, [jobs]);

  if (!isOpen) return null;

  const computedQuery = activeJob
    ? buildSimilaritySearchQuery({
        filename: activeJob.filename,
        metadata: activeJob.baseMetadata,
        mode: searchMode,
        customQueryOverride,
      })
    : '';

  const activeModeInfo =
    SIMILARITY_SEARCH_MODES.find((m) => m.id === searchMode) || SIMILARITY_SEARCH_MODES[0];

  const selectedSources = SIMILARITY_MARKETPLACE_SOURCES.filter((s) =>
    selectedSourceIds.includes(s.id)
  );

  const currentReviewStatus: SimilarityReviewStatus =
    activeJob?.similarityReviewStatus ||
    deriveOverallSimilarityReviewStatus(localDetectedMatches);
  const currentDecision: ContributorSimilarityDecision =
    activeJob?.contributorDecision || 'Keep';

  const activeAdobeVisualSearch = activeJob?.adobeVisualSearch || null;
  const activeAdobeGuidelineReport =
    activeJob?.adobeGuidelineReport ||
    (activeJob
      ? evaluateAdobeDistinctContentReview({
          target: {
            id: activeJob.id,
            filename: activeJob.filename,
            width: activeJob.width,
            height: activeJob.height,
            metadata: activeJob.baseMetadata,
            fingerprint: activeJob.fingerprint,
          },
          localAndLibraryMatches: localDetectedMatches,
          adobeVisualSearch: activeAdobeVisualSearch,
          otherBatchMetadatas: jobs
            .filter((j) => j.id !== activeJob.id)
            .map((j) => ({
              id: j.id,
              filename: j.filename,
              metadata: j.baseMetadata,
            })),
        })
      : null);

  const toggleSource = (id: string) => {
    setSelectedSourceIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const markManualSearchOpened = (
    source: SimilarityMarketplaceSource,
    openedType: 'visual' | 'query'
  ) => {
    const urls = buildMarketplaceSearchUrl(source, computedQuery);
    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setSessionRecords((prev) => {
      const existing = prev[source.id];
      return {
        ...prev,
        [source.id]: {
          sourceId: source.id,
          status: 'manual-opened',
          lastMode: searchMode,
          queryUsed: computedQuery,
          searchUrl: urls.searchUrl,
          visualUploadUrl: urls.visualUploadUrl,
          statusDetail:
            openedType === 'visual'
              ? `Manual Visual Search Opened (${now}): Upload "${activeJob?.filename || 'image'}" into ${source.shortName}’s camera icon to inspect visual matches.`
              : `Manual Search Link Opened (${now}): Viewing ${source.shortName} results for "${computedQuery}".`,
          directMatches: existing?.directMatches || [],
          openedAt: now,
        },
      };
    });
  };

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedUrlId(id);
    setTimeout(() => setCopiedUrlId(null), 1800);
  };

  const handleRunAuthorizedApiCheck = async (
    targetMarketplaceId?: 'adobe-stock' | 'shutterstock'
  ) => {
    if (!activeJob) return;
    setIsRunningApiSearch(true);

    const targets: ('adobe-stock' | 'shutterstock')[] = targetMarketplaceId
      ? [targetMarketplaceId]
      : (['adobe-stock', 'shutterstock'].filter((id) =>
          selectedSourceIds.includes(id)
        ) as ('adobe-stock' | 'shutterstock')[]);

    if (targets.length === 0) {
      targets.push('adobe-stock', 'shutterstock');
    }

    for (const mId of targets) {
      const source = SIMILARITY_MARKETPLACE_SOURCES.find((s) => s.id === mId)!;
      const urls = buildMarketplaceSearchUrl(source, computedQuery);
      try {
        const res = await fetch('/api/similarity/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            marketplaceId: mId,
            query: computedQuery,
            mode: searchMode,
          }),
        });
        const data = await res.json();
        const status: MarketplaceSearchStatus =
          data.status === 'api-completed'
            ? 'api-completed'
            : data.status === 'api-unconfigured'
            ? 'api-unconfigured'
            : 'api-error';

        const apiMatches: DirectSimilarImageMatch[] = Array.isArray(data.matches)
          ? data.matches.map((m: Record<string, unknown>) => ({
              id: String(m.id || ''),
              title: String(m.title || 'Stock Asset'),
              thumbnailUrl: String(m.thumbnailUrl || ''),
              sourceMarketplaceId: mId,
              sourceMarketplaceName: source.name,
              originalUrl: String(m.originalUrl || urls.searchUrl),
              resultOrigin: 'direct-api',
              similarityInfo: String(
                m.similarityInfo || `Authorized ${source.name} API Catalog Match`
              ),
              warningReason: `Authorized ${source.name} API returned a catalog match for query "${computedQuery}". Compare visual composition and subject before submitting.`,
              detectionCategories: ['similar-subject'],
              reviewSeverity: 'POSSIBLY SIMILAR',
              dimensions: m.dimensions ? String(m.dimensions) : undefined,
            }))
          : [];

        setSessionRecords((prev) => ({
          ...prev,
          [mId]: {
            sourceId: mId,
            status,
            lastMode: searchMode,
            queryUsed: computedQuery,
            searchUrl: urls.searchUrl,
            visualUploadUrl: urls.visualUploadUrl,
            statusDetail: data.message || 'API check completed.',
            directMatches: apiMatches,
          },
        }));
      } catch (err) {
        setSessionRecords((prev) => ({
          ...prev,
          [mId]: {
            sourceId: mId,
            status: 'api-error',
            lastMode: searchMode,
            queryUsed: computedQuery,
            searchUrl: urls.searchUrl,
            visualUploadUrl: urls.visualUploadUrl,
            statusDetail:
              err instanceof Error
                ? err.message
                : 'Network error calling similarity endpoint.',
            directMatches: [],
          },
        }));
      }
    }

    setIsRunningApiSearch(false);
  };

  const allDirectApiMatches: DirectSimilarImageMatch[] = Object.values(sessionRecords).flatMap(
    (rec) => rec.directMatches || []
  );

  const panelBg = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-[#0B101B] border-[#1B263B] text-slate-100';
  const cardBg = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-900'
    : 'bg-[#0C1220] border-[#1B263B] text-slate-100';
  const subCardBg = isLight
    ? 'bg-white border-slate-200 text-slate-800'
    : 'bg-[#070B13] border-[#1A2436] text-slate-200';

  const statusBannerStyle =
    currentReviewStatus === 'HIGH SIMILARITY'
      ? 'bg-rose-950/60 border-rose-600/80 text-rose-100'
      : currentReviewStatus === 'POSSIBLY SIMILAR'
      ? 'bg-amber-950/60 border-amber-600/80 text-amber-100'
      : 'bg-emerald-950/50 border-emerald-700/70 text-emerald-100';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pre-Upload Stock Similarity Checker"
      data-testid="stock-similarity-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div
        className={`w-full max-w-6xl rounded-md border shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${panelBg}`}
      >
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[#1B263B] bg-[#070B13] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white tracking-tight truncate">
                Adobe Stock Similarity Checker &amp; Distinct Content Review
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Official Adobe Stock Search API (`similar_image=1`) · Distinct Content Guideline Review · Side-by-Side Image Curation
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onCheckAllImagesSimilarity && jobs.length > 0 && (
              <button
                type="button"
                onClick={() => void onCheckAllImagesSimilarity()}
                disabled={isCheckingAllImages}
                data-testid="modal-check-all-images-btn"
                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isCheckingAllImages ? 'animate-spin' : ''}`}
                />
                <span>
                  {isCheckingAllImages
                    ? 'Checking All Images...'
                    : `Check All Images (${jobs.length})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onTriggerUpload}
              className="px-2.5 py-1 rounded bg-[#0284C7] hover:bg-[#0369A1] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Image to Check</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Similarity Checker"
              data-testid="close-similarity-modal-btn"
              className="px-2.5 py-1 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-xs font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-4">
          {/* 1. TARGET IMAGE + 3 REVIEW STATUSES (LOW / POSSIBLY / HIGH SIMILARITY) + KEEP / REVIEW / EXCLUDE DECISION */}
          {activeJob ? (
            <div className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Image Thumbnail & Metadata Summary */}
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={activeJob.dataUrl}
                    alt={activeJob.filename}
                    className="w-16 h-16 object-contain rounded border border-[#1E293B] bg-[#06090F] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold truncate">{activeJob.filename}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#162032] border border-[#26354D] text-[10px] font-mono text-sky-300">
                        {formatFileSize(activeJob.fileSize)}
                        {activeJob.width && activeJob.height
                          ? ` · ${activeJob.width}×${activeJob.height}`
                          : ''}
                      </span>
                      {activeJob.baseMetadata?.generativeAIDisclosure?.isLikelyGenerativeAI && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-950/80 border border-purple-700/60 text-[10px] font-mono text-purple-300">
                          AI Created
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 truncate mt-0.5">
                      {activeJob.baseMetadata?.title ||
                        'Metadata not yet generated — visual fingerprint & filename ready for similarity check.'}
                    </p>
                    {activeJob.baseMetadata && activeJob.baseMetadata.keywords.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        {activeJob.baseMetadata.keywords.slice(0, 6).map((kw, i) => (
                          <span
                            key={`${kw}-${i}`}
                            className="px-2 py-0.2 rounded-full bg-[#0284C7] text-white text-[10px] font-medium"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Image Switcher + Save to Library + Save Image for Visual Upload */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {jobs.length > 1 && (
                    <select
                      aria-label="Switch image for similarity check"
                      value={activeJob.id}
                      onChange={(e) => onSelectJob(e.target.value)}
                      className="rounded border border-[#1E293B] bg-[#070B13] text-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      {jobs.map((j, idx) => (
                        <option key={j.id} value={j.id}>
                          #{idx + 1}: {j.filename} ({j.similarityReviewStatus || 'LOW SIMILARITY'})
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => onSaveJobToLibrary(activeJob)}
                    data-testid="save-active-job-to-library-btn"
                    className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                    title="Save this image's fingerprint and metadata to your personal local library for future pre-upload duplicate checks"
                  >
                    <Database className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Save to Local Library</span>
                  </button>

                  <a
                    href={activeJob.dataUrl}
                    download={activeJob.filename}
                    className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-slate-200 inline-flex items-center gap-1.5"
                    title="Save local image copy to drag into Adobe Stock, Shutterstock, Google Lens, or TinEye reverse image upload"
                  >
                    <Camera className="w-3.5 h-3.5 text-sky-400" />
                    <span>Save Image for Visual Upload</span>
                  </a>
                </div>
              </div>

              {/* PRE-UPLOAD REVIEW STATUS BAR (LOW SIMILARITY / POSSIBLY SIMILAR / HIGH SIMILARITY) & MANUAL DECISION (Keep / Review / Exclude) */}
              <div
                data-testid="modal-similarity-review-bar"
                className={`rounded border p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 ${statusBannerStyle}`}
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {currentReviewStatus === 'HIGH SIMILARITY' ? (
                      <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : currentReviewStatus === 'POSSIBLY SIMILAR' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span className="text-xs font-bold tracking-wide">
                      Review Status: {currentReviewStatus}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/40 border border-white/15 text-[10px] font-mono">
                      Decision: {currentDecision}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90">
                    {localDetectedMatches.length > 0
                      ? `Detected ${localDetectedMatches.length} similar asset(s) in your Local Library or Upload Queue. Top reason: ${localDetectedMatches[0].warningReason}`
                      : 'No local duplicates or variations detected yet. Check Adobe Stock Visual Search below and review your submission decision.'}
                  </p>
                </div>

                {/* Controls to set Review Status (LOW / POSSIBLY / HIGH SIMILARITY) & Manual Decision (Keep / Review / Exclude) */}
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-mono uppercase text-slate-300">
                      Set Similarity Status:
                    </span>
                    <div className="inline-flex rounded border border-slate-700 overflow-hidden bg-[#070B13]">
                      {REVIEW_STATUS_OPTIONS.map((st) => {
                        const active = currentReviewStatus === st;
                        const activeClass =
                          st === 'HIGH SIMILARITY'
                            ? 'bg-rose-700 text-white font-bold'
                            : st === 'POSSIBLY SIMILAR'
                            ? 'bg-amber-600 text-white font-bold'
                            : 'bg-emerald-700 text-white font-bold';
                        return (
                          <button
                            key={st}
                            type="button"
                            data-testid={`modal-status-btn-${st.toLowerCase().replace(/\s+/g, '-')}`}
                            onClick={() => onUpdateSimilarityReviewStatus(activeJob.id, st)}
                            className={`px-2 py-1 text-[10px] font-mono transition-colors cursor-pointer ${
                              active ? activeClass : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-mono uppercase text-slate-300">
                      Mark Image Decision:
                    </span>
                    <div className="inline-flex rounded border border-slate-700 overflow-hidden bg-[#070B13]">
                      {DECISION_OPTIONS.map((dec) => {
                        const active = currentDecision === dec;
                        const activeClass =
                          dec === 'Keep'
                            ? 'bg-emerald-700 text-white font-bold'
                            : dec === 'Review'
                            ? 'bg-amber-600 text-white font-bold'
                            : 'bg-rose-700 text-white font-bold';
                        return (
                          <button
                            key={dec}
                            type="button"
                            data-testid={`modal-decision-btn-${dec.toLowerCase()}`}
                            onClick={() => onUpdateContributorDecision(activeJob.id, dec)}
                            className={`px-2.5 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                              active ? activeClass : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {dec}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className={`rounded border p-6 text-center flex flex-col items-center gap-3 ${cardBg}`}>
              <p className="text-xs text-slate-300 font-semibold">
                No image is currently loaded in the workspace.
              </p>
              <button
                type="button"
                onClick={onTriggerUpload}
                className="px-3.5 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload an Image to Check Similarity</span>
              </button>
            </div>
          )}

          {/* 1A. COMPANION CHROME EXTENSION (MANIFEST V3 — NO ADOBE API KEY REQUIRED) */}
          <div
            data-testid="companion-chrome-extension-panel"
            className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                    <Puzzle className="w-4 h-4 text-emerald-400" />
                    <span>
                      1. Companion Chrome Extension — One-Click Adobe Visual Search (No API Key Required)
                    </span>
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-[#070B13] border border-[#1E293B] text-[10px] font-mono text-slate-300">
                    Manifest V3 · https://stock.adobe.com/search
                  </span>
                  {extensionDetected ? (
                    <span
                      data-testid="extension-bridge-status-badge"
                      className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-600 text-emerald-300 text-[10px] font-mono font-bold"
                    >
                      Extension Connected (v{extensionVersion})
                    </span>
                  ) : (
                    <>
                      <span
                        data-testid="extension-bridge-status-badge"
                        className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700/70 text-amber-300 text-[10px] font-mono"
                      >
                        Extension Added? Connect via Direct Tab or Reload
                      </span>
                      <a
                        href={DIRECT_RUN_APP_DEV_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="open-direct-run-app-tab-btn"
                        className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Opens the app directly on its *.run.app URL in a new tab where v1.0.0 and v1.1.0 extensions connect immediately without iframe restrictions"
                      >
                        <ExternalLink className="w-2.5 h-2.5" />
                        <span>Open App in Direct Tab (Instant v1.0 Connection)</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => window.location.reload()}
                        data-testid="reload-frame-connect-extension-btn"
                        className="px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-600 text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Chrome only injects newly added extensions into open tabs after the frame reloads. Click here to reload this frame and connect your extension."
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        <span>Reload App Frame</span>
                      </button>
                    </>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Sends your selected image (compressed to ~60 KB so it never hits Chrome&rsquo;s 5 MB storage limit) to the companion Manifest V3 extension, opens{' '}
                  <code className="text-sky-300">https://stock.adobe.com/search</code>, auto-attaches your image to Adobe Visual Search, reads publicly visible result thumbnails, titles, and links, and lets Gemini compare them against your image.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeJob && (
                  <button
                    type="button"
                    onClick={() => void handleLaunchExtensionAdobeCheck()}
                    data-testid="launch-extension-adobe-check-btn"
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <Puzzle className="w-3.5 h-3.5" />
                    <span>Check Adobe Similar Content (1-Click Extension)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleQuickPasteFromClipboard()}
                  data-testid="quick-paste-extension-clipboard-btn"
                  className="px-2.5 py-1.5 rounded bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-600/80 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
                  title="One-click import of public Adobe Stock results copied to your clipboard by the Companion Extension"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Paste Clipboard Results</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadExtensionZip}
                  data-testid="download-companion-extension-zip-btn"
                  className="px-2.5 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Extension v1.1 (.ZIP)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowExtensionSourceDrawer((prev) => !prev)}
                  data-testid="toggle-extension-source-drawer-btn"
                  className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>
                    {showExtensionSourceDrawer
                      ? 'Hide Extension Code & Guide'
                      : 'Extension Code & Install Guide'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowExtensionImportDrawer((prev) => !prev)}
                  data-testid="toggle-extension-import-drawer-btn"
                  className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-amber-400" />
                  <span>Manual JSON Box</span>
                </button>
              </div>
            </div>

            {/* User Approval & Safety Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-[#1E293B]">
              <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={requireExtensionUserApproval}
                  onChange={(e) => setRequireExtensionUserApproval(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                />
                <span>
                  Require on-page user approval before submitting image on{' '}
                  <code className="text-sky-300">stock.adobe.com/search</code> (Recommended)
                </span>
              </label>

              <span className="text-[10px] font-mono text-slate-400">
                No Adobe API credentials · Never bypasses login/CAPTCHA · Never fabricates results
              </span>
            </div>

            {/* Extension Source Code, Installation & App Integration Drawer */}
            {showExtensionSourceDrawer && (
              <div
                data-testid="extension-source-code-drawer"
                className={`rounded border p-3.5 flex flex-col gap-3 ${subCardBg}`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded bg-[#0B101B] border border-[#1E293B] p-3 space-y-1.5">
                    <div className="text-xs font-bold text-emerald-300">
                      Chrome Extension Installation Instructions (Personal Use)
                    </div>
                    <ol className="list-decimal list-inside text-[11px] text-slate-300 space-y-1">
                      <li>
                        Click <strong>Download Extension (.ZIP)</strong> above and extract the folder on your computer (or select the <code className="text-sky-300">/public/chrome-extension</code> folder directly).
                      </li>
                      <li>
                        Open Chrome and navigate to <code className="text-sky-300">chrome://extensions</code>.
                      </li>
                      <li>
                        Enable <strong>Developer mode</strong> in the top-right corner.
                      </li>
                      <li>
                        Click <strong>Load unpacked</strong> and choose the extracted extension directory.
                      </li>
                      <li>
                        Reload this app tab — the status badge above will switch to{' '}
                        <span className="text-emerald-300 font-mono">Extension Connected (v1.0.0)</span>.
                      </li>
                    </ol>
                  </div>

                  <div className="rounded bg-[#0B101B] border border-[#1E293B] p-3 space-y-1.5">
                    <div className="text-xs font-bold text-sky-300">
                      App Integration &amp; Security Architecture
                    </div>
                    <ul className="list-disc list-inside text-[11px] text-slate-300 space-y-1">
                      <li>
                        <strong>Origin-Verified Bridge:</strong> Your app sends{' '}
                        <code className="text-sky-300">CHECK_ADOBE_SIMILAR_CONTENT</code> via{' '}
                        <code className="text-sky-300">window.postMessage</code> restricted to{' '}
                        <code className="text-sky-300">window.location.origin</code>.
                      </li>
                      <li>
                        <strong>Minimum Manifest V3 Permissions:</strong> Requests only{' '}
                        <code className="text-sky-300">storage</code> and host access for{' '}
                        <code className="text-sky-300">https://stock.adobe.com/*</code>.
                      </li>
                      <li>
                        <strong>Graceful CAPTCHA &amp; Layout Handling:</strong> If Adobe presents a CAPTCHA or changes its file input DOM, <code className="text-sky-300">adobe-content.js</code> pauses and displays a clear manual action prompt.
                      </li>
                      <li>
                        <strong>Strict Result Verification:</strong> Never claims a successful search unless actual public <code className="text-sky-300">stock.adobe.com</code> result items are retrieved.
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Source Code File Tabs */}
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {EXTENSION_SOURCE_FILES.map((file) => {
                        const isSelected = activeExtensionSourceTab === file.filename;
                        return (
                          <button
                            key={file.filename}
                            type="button"
                            data-testid={`ext-source-tab-${file.filename}`}
                            onClick={() => setActiveExtensionSourceTab(file.filename)}
                            className={`px-2.5 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                              isSelected
                                ? 'bg-[#0284C7] border-[#38BDF8] text-white font-bold'
                                : 'bg-[#0B101B] border-[#1E293B] text-slate-400 hover:text-white'
                            }`}
                          >
                            {file.filename}
                          </button>
                        );
                      })}
                    </div>

                    {EXTENSION_SOURCE_FILES.filter(
                      (f) => f.filename === activeExtensionSourceTab
                    ).map((activeFile) => (
                      <button
                        key={activeFile.filename}
                        type="button"
                        onClick={() =>
                          void handleCopyExtensionSourceFile(
                            activeFile.filename,
                            activeFile.content
                          )
                        }
                        className="px-2.5 py-1 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedExtensionFile === activeFile.filename ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied {activeFile.filename}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy {activeFile.filename}</span>
                          </>
                        )}
                      </button>
                    ))}
                  </div>

                  {EXTENSION_SOURCE_FILES.filter(
                    (f) => f.filename === activeExtensionSourceTab
                  ).map((activeFile) => (
                    <div key={activeFile.filename} className="flex flex-col gap-1">
                      <p className="text-[11px] text-slate-400">{activeFile.description}</p>
                      <pre className="rounded bg-[#05080F] border border-[#1E293B] p-3 text-[11px] font-mono text-sky-200 overflow-x-auto max-h-64 overflow-y-auto leading-relaxed">
                        {activeFile.content}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Import Public Results JSON Drawer (for Clipboard / Iframe Bridge) */}
            {showExtensionImportDrawer && (
              <div
                data-testid="extension-import-json-drawer"
                className={`rounded border p-3.5 flex flex-col gap-2.5 ${subCardBg}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-300">
                    Import Public Adobe Stock Results JSON from Companion Extension Clipboard
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Validated for real https://stock.adobe.com URLs &amp; thumbnails
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  When you click <strong>&ldquo;2. Read Public Results &amp; Return to Metadata Studio&rdquo;</strong> on <code className="text-sky-300">stock.adobe.com/search</code>, the extension sends results directly to your app tab and also copies the JSON payload to your clipboard so you can paste it below if running inside a cross-origin preview iframe.
                </p>
                <textarea
                  rows={4}
                  value={extensionImportJsonText}
                  onChange={(e) => setExtensionImportJsonText(e.target.value)}
                  data-testid="extension-import-json-textarea"
                  placeholder='Paste JSON payload from Companion Extension (e.g. {"status":"results-retrieved","items":[{"id":"501234567","title":"...","thumbnailUrl":"https://as1.ftcdn.net/...","sourceUrl":"https://stock.adobe.com/images/..."}]})'
                  className="w-full rounded border border-[#1E293B] bg-[#0B101B] p-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                />
                {extensionImportError && (
                  <div className="text-[11px] text-rose-400 font-mono">
                    {extensionImportError}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="submit-extension-import-json-btn"
                    onClick={() => {
                      try {
                        const parsed = JSON.parse(extensionImportJsonText);
                        void handleProcessIncomingExtensionPayload(parsed);
                      } catch {
                        setExtensionImportError(
                          'Invalid JSON format. Please paste the exact JSON copied by the Companion Chrome Extension.'
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Validate Public Results &amp; Run Gemini Comparison
                  </button>
                </div>
              </div>
            )}

            {/* Extension Session Status, Public Results Grid & Gemini Visual Comparison Analysis */}
            {activeJob?.extensionVisualSession && (
              <div
                data-testid="extension-session-results-panel"
                className={`rounded border p-3.5 flex flex-col gap-3 ${subCardBg}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-white">
                      Companion Extension Search Status:
                    </span>
                    {activeJob.extensionVisualSession.status === 'results-retrieved' && (
                      <span className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-600 text-emerald-300 text-[10px] font-mono font-bold">
                        {activeJob.extensionVisualSession.items.length} Public Result(s) Retrieved
                      </span>
                    )}
                    {activeJob.extensionVisualSession.status === 'manual-action-required' && (
                      <span className="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-600 text-amber-300 text-[10px] font-mono font-bold">
                        Manual Action Required on Adobe Stock Tab
                      </span>
                    )}
                    {(activeJob.extensionVisualSession.status === 'extension-not-detected' ||
                      activeJob.extensionVisualSession.status === 'no-results-or-unparsed') && (
                      <span className="px-2 py-0.5 rounded bg-rose-950/90 border border-rose-600 text-rose-300 text-[10px] font-mono font-bold">
                        No Results Retrieved Yet (Not Marked Successful)
                      </span>
                    )}
                  </div>

                  {activeJob.extensionVisualSession.items.length > 0 && (
                    <button
                      type="button"
                      disabled={isAnalyzingExtensionWithGemini}
                      data-testid="run-gemini-extension-comparison-btn"
                      onClick={() =>
                        void handleRunGeminiAnalysisOnExtensionItems(
                          activeJob,
                          activeJob.extensionVisualSession!.items,
                          activeJob.extensionVisualSession!
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles
                        className={`w-3 h-3 ${
                          isAnalyzingExtensionWithGemini ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {isAnalyzingExtensionWithGemini
                          ? 'Gemini Analyzing Results...'
                          : 'Re-Run Gemini Comparison Analysis'}
                      </span>
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-300 font-mono">
                  {activeJob.extensionVisualSession.message}
                </p>

                {/* Returned Public Adobe Stock Result Cards */}
                {activeJob.extensionVisualSession.items.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {activeJob.extensionVisualSession.items.map((item) => (
                      <div
                        key={item.id}
                        data-testid={`extension-public-result-${item.id}`}
                        className="rounded border border-[#1E293B] bg-[#0B101B] p-2.5 flex flex-col justify-between gap-2"
                      >
                        <div className="flex flex-col gap-1.5">
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-24 object-cover rounded bg-black border border-slate-800"
                          />
                          <div className="text-[10px] font-mono text-emerald-400">
                            Adobe Stock #{item.id}
                          </div>
                          <div
                            className="text-[11px] font-semibold text-slate-100 line-clamp-2"
                            title={item.title}
                          >
                            {item.title}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {item.sourceUrl}
                          </div>
                        </div>

                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-1 px-2 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <span>Open on Adobe Stock</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {/* Gemini Visual Comparison Report against Returned Public Adobe Stock Results */}
                {activeJob.extensionVisualSession.geminiAnalysis && (
                  <div
                    data-testid="extension-gemini-comparison-report"
                    className="rounded border border-sky-800/70 bg-[#0B101B] p-3.5 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-sky-400" />
                        <span className="text-xs font-bold text-white">
                          Gemini Analysis of Returned Adobe Stock Results (
                          {activeJob.extensionVisualSession.geminiAnalysis.similarImagesFoundCount}{' '}
                          similar image
                          {activeJob.extensionVisualSession.geminiAnalysis.similarImagesFoundCount === 1
                            ? ''
                            : 's'}{' '}
                          found)
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-sky-300">
                        {activeJob.extensionVisualSession.geminiAnalysis.analyzedBy} · Recommended:{' '}
                        <strong>
                          {activeJob.extensionVisualSession.geminiAnalysis.recommendedAction}
                        </strong>
                      </span>
                    </div>

                    <p className="text-xs text-slate-200 leading-relaxed">
                      {activeJob.extensionVisualSession.geminiAnalysis.overallAssessment}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                      <div className="rounded bg-[#070B13] border border-[#1E293B] p-2.5">
                        <div className="font-bold text-sky-300 mb-1">
                          Important Visual Similarities
                        </div>
                        <ul className="list-disc list-inside text-[10px] text-slate-300 space-y-1">
                          {activeJob.extensionVisualSession.geminiAnalysis.importantVisualSimilarities.map(
                            (sim, idx) => (
                              <li key={idx}>{sim}</li>
                            )
                          )}
                        </ul>
                      </div>

                      <div className="rounded bg-[#070B13] border border-[#1E293B] p-2.5">
                        <div className="font-bold text-emerald-300 mb-1">
                          Composition Differences
                        </div>
                        <ul className="list-disc list-inside text-[10px] text-slate-300 space-y-1">
                          {activeJob.extensionVisualSession.geminiAnalysis.compositionDifferences.map(
                            (diff, idx) => (
                              <li key={idx}>{diff}</li>
                            )
                          )}
                        </ul>
                      </div>

                      <div className="rounded bg-[#070B13] border border-amber-800/50 p-2.5">
                        <div className="font-bold text-amber-300 mb-1">
                          Possible Duplicate Concerns
                        </div>
                        <ul className="list-disc list-inside text-[10px] text-slate-300 space-y-1">
                          {activeJob.extensionVisualSession.geminiAnalysis.possibleDuplicateConcerns.map(
                            (concern, idx) => (
                              <li key={idx}>{concern}</li>
                            )
                          )}
                        </ul>
                      </div>

                      <div className="rounded bg-[#070B13] border border-purple-800/50 p-2.5">
                        <div className="font-bold text-purple-300 mb-1">
                          Adobe Distinct Content Guideline Reminders
                        </div>
                        <ul className="list-disc list-inside text-[10px] text-slate-300 space-y-1">
                          {activeJob.extensionVisualSession.geminiAnalysis.adobeDistinctContentReminders.map(
                            (rem, idx) => (
                              <li key={idx}>{rem}</li>
                            )
                          )}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. OFFICIAL ADOBE STOCK VISUAL SIMILARITY SEARCH (POST https://stock.adobe.io/Rest/Media/1/Search/Files) */}
          <div
            data-testid="adobe-visual-similarity-panel"
            className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    2. Official Adobe Stock Visual Similarity API Search (Optional API Key Mode)
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-[#070B13] border border-[#1E293B] text-[10px] font-mono text-slate-300">
                    POST https://stock.adobe.io/Rest/Media/1/Search/Files (similar_image=1)
                  </span>
                  {apiConfig.adobeStockApiConfigured ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[10px] font-mono">
                      x-api-key Configured ({apiConfig.adobeStockProductHeader})
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700/60 text-amber-300 text-[10px] font-mono">
                      Adobe API Key Not Configured
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Sends your uploaded image as <code className="text-sky-300">multipart/form-data</code> field{' '}
                  <code className="text-sky-300">similar_image</code> with headers{' '}
                  <code className="text-sky-300">x-api-key</code> and{' '}
                  <code className="text-sky-300">x-product</code> to retrieve actual visually similar public Adobe Stock results.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeJob && (
                  <button
                    type="button"
                    onClick={() => void handleRunAdobeVisualSimilaritySearch(0)}
                    disabled={isRunningAdobeVisualSearch}
                    data-testid="run-adobe-visual-search-btn"
                    className="px-3 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Search
                      className={`w-3.5 h-3.5 ${
                        isRunningAdobeVisualSearch ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {isRunningAdobeVisualSearch
                        ? 'Searching Adobe Stock...'
                        : 'Check Adobe Similarity (Visual POST)'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowAdobeApiSetup((prev) => !prev)}
                  data-testid="toggle-adobe-api-setup-btn"
                  className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5 text-sky-400" />
                  <span>
                    {showAdobeApiSetup ? 'Hide Adobe API Setup' : 'Adobe API Key Setup'}
                  </span>
                </button>
              </div>
            </div>

            {/* Collapsible Adobe Developer Console Setup & Configuration */}
            {showAdobeApiSetup && (
              <div
                data-testid="adobe-api-setup-drawer"
                className={`rounded border p-3.5 flex flex-col gap-3 ${subCardBg}`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="flex-1 space-y-1.5">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-sky-400" />
                      <span>
                        Configure Adobe Stock API Key (Separate from Gemini API Key)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      How to obtain your official Adobe Stock API key (`x-api-key`) from Adobe Developer Console:
                    </p>
                    <ol className="list-decimal list-inside text-[11px] text-slate-300 space-y-1">
                      <li>
                        Sign in to{' '}
                        <a
                          href="https://developer.adobe.com/console"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:underline font-medium"
                        >
                          Adobe Developer Console (developer.adobe.com/console)
                        </a>{' '}
                        and click <strong>Create new project</strong>.
                      </li>
                      <li>
                        Click <strong>Add API</strong>, select <strong>Adobe Stock</strong>, and choose your integration type (API Key / OAuth).
                      </li>
                      <li>
                        Copy the generated <strong>API Key (Client ID)</strong> and paste it below along with your application product name (<code className="text-sky-300">x-product</code>).
                      </li>
                    </ol>
                  </div>

                  <form
                    onSubmit={handleSaveAdobeApiConfig}
                    className="w-full md:w-80 flex flex-col gap-2 shrink-0 bg-[#0B101B] p-3 rounded border border-[#1E293B]"
                  >
                    <label className="text-[10px] font-semibold text-slate-300 flex flex-col gap-1">
                      <span>Adobe Stock API Key (x-api-key)</span>
                      <input
                        type="password"
                        value={adobeApiKeyInput}
                        onChange={(e) => setAdobeApiKeyInput(e.target.value)}
                        placeholder={
                          apiConfig.adobeStockApiConfigured
                            ? '•••••••••••••••• (Key active on server)'
                            : 'Paste Adobe Developer Console API Key...'
                        }
                        data-testid="adobe-api-key-input"
                        className="rounded border border-[#1E293B] bg-[#070B13] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </label>

                    <label className="text-[10px] font-semibold text-slate-300 flex flex-col gap-1">
                      <span>Application Header (x-product)</span>
                      <input
                        type="text"
                        value={adobeProductInput}
                        onChange={(e) => setAdobeProductInput(e.target.value)}
                        placeholder="AdobeStockMetadataStudio/1.0"
                        data-testid="adobe-product-header-input"
                        className="rounded border border-[#1E293B] bg-[#070B13] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={isSavingAdobeConfig}
                      data-testid="save-adobe-api-config-btn"
                      className="w-full py-1.5 px-2.5 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer"
                    >
                      {isSavingAdobeConfig ? 'Saving...' : 'Save Adobe API Settings'}
                    </button>

                    {adobeConfigSaveMessage && (
                      <div className="text-[10px] font-mono text-emerald-300">
                        {adobeConfigSaveMessage}
                      </div>
                    )}
                  </form>
                </div>
              </div>
            )}

            {/* Adobe Stock Visual Search Results Panel */}
            {activeAdobeVisualSearch && (
              <div
                data-testid="adobe-visual-search-results"
                className={`rounded border p-3 flex flex-col gap-3 ${subCardBg}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-white">
                      Adobe Stock Visual Search Response:
                    </span>
                    {activeAdobeVisualSearch.status === 'api-completed' && (
                      <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[10px] font-mono font-bold">
                        {activeAdobeVisualSearch.totalResults.toLocaleString()} public result(s) returned
                      </span>
                    )}
                    {activeAdobeVisualSearch.status === 'api-unconfigured' && (
                      <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700/60 text-amber-300 text-[10px] font-mono">
                        Setup Required — Click &ldquo;Adobe API Key Setup&rdquo; above
                      </span>
                    )}
                    {activeAdobeVisualSearch.status === 'api-error' && (
                      <span className="px-2 py-0.5 rounded bg-rose-950/80 border border-rose-700/60 text-rose-300 text-[10px] font-mono">
                        API Error
                      </span>
                    )}
                  </div>

                  {/* Pagination Controls */}
                  {activeAdobeVisualSearch.status === 'api-completed' &&
                    activeAdobeVisualSearch.totalResults > activeAdobeVisualSearch.limit && (
                      <div className="flex items-center gap-1.5 text-[10px] font-mono">
                        <button
                          type="button"
                          disabled={
                            isRunningAdobeVisualSearch || activeAdobeVisualSearch.offset <= 0
                          }
                          onClick={() =>
                            void handleRunAdobeVisualSimilaritySearch(
                              Math.max(
                                0,
                                activeAdobeVisualSearch.offset - activeAdobeVisualSearch.limit
                              )
                            )
                          }
                          className="px-2 py-1 rounded bg-[#162032] hover:bg-[#1E2D45] disabled:opacity-40 border border-[#26354D] text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ChevronLeft className="w-3 h-3" />
                          <span>Prev</span>
                        </button>
                        <span className="text-slate-400">
                          Offset {activeAdobeVisualSearch.offset} /{' '}
                          {activeAdobeVisualSearch.totalResults}
                        </span>
                        <button
                          type="button"
                          disabled={
                            isRunningAdobeVisualSearch ||
                            activeAdobeVisualSearch.offset + activeAdobeVisualSearch.limit >=
                              activeAdobeVisualSearch.totalResults
                          }
                          onClick={() =>
                            void handleRunAdobeVisualSimilaritySearch(
                              activeAdobeVisualSearch.offset + activeAdobeVisualSearch.limit
                            )
                          }
                          className="px-2 py-1 rounded bg-[#162032] hover:bg-[#1E2D45] disabled:opacity-40 border border-[#26354D] text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                </div>

                <div className="text-[11px] text-slate-300 font-mono">
                  {activeAdobeVisualSearch.message}
                </div>

                {activeAdobeVisualSearch.status === 'api-completed' &&
                  activeAdobeVisualSearch.items.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {activeAdobeVisualSearch.items.map((item) => (
                        <div
                          key={item.id}
                          data-testid={`adobe-visual-item-${item.id}`}
                          className="rounded border border-[#1E293B] bg-[#0B101B] p-2.5 flex flex-col justify-between gap-2"
                        >
                          <div className="flex flex-col gap-1.5">
                            {item.thumbnailUrl ? (
                              <img
                                src={item.thumbnailUrl}
                                alt={item.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-28 object-cover rounded bg-black border border-slate-800"
                              />
                            ) : (
                              <div className="w-full h-28 rounded bg-black border border-slate-800 flex items-center justify-center text-[10px] text-slate-500">
                                No Thumbnail
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-sky-400">
                              <span>ID #{item.id}</span>
                              {item.width && item.height && (
                                <span>
                                  {item.width}×{item.height}
                                </span>
                              )}
                            </div>
                            <div
                              className="text-[11px] font-semibold text-slate-100 line-clamp-2"
                              title={item.title}
                            >
                              {item.title}
                            </div>
                            <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1.5">
                              {item.categoryName && <span>Cat: {item.categoryName}</span>}
                              {item.creatorName && <span>· By {item.creatorName}</span>}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 truncate">
                              {item.detailsUrl}
                            </div>
                          </div>

                          <a
                            href={item.detailsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-1 px-2 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <span>Open on Adobe Stock</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                <div className="text-[10px] text-amber-300/90 flex items-center gap-1.5 pt-1 border-t border-[#1E293B]">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Note: Uses actual Adobe Stock Search API response fields (no fabricated similarity percentages). Adobe’s public Search API is not Adobe’s internal contributor moderation queue and never guarantees approval.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 3. ADOBE STOCK DISTINCT CONTENT GUIDELINE REVIEW REPORT (AI-ASSISTED ESTIMATE) */}
          {activeAdobeGuidelineReport && (
            <div
              data-testid="adobe-distinct-content-report-panel"
              className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                      <span>
                        2. Adobe Stock Distinct Content Review Report
                      </span>
                    </h3>
                    <span
                      data-testid="adobe-guideline-overall-status"
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${
                        activeAdobeGuidelineReport.riskStatus === 'HIGH SIMILARITY RISK'
                          ? 'bg-rose-950/90 border-rose-600 text-rose-200'
                          : activeAdobeGuidelineReport.riskStatus === 'REVIEW RECOMMENDED'
                          ? 'bg-amber-950/90 border-amber-600 text-amber-200'
                          : 'bg-emerald-950/80 border-emerald-700 text-emerald-300'
                      }`}
                    >
                      {activeAdobeGuidelineReport.riskStatus}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#070B13] border border-[#1E293B] text-[10px] font-mono text-slate-400">
                      AI-Assisted Estimate · Not Official Adobe Rejection Prediction
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Evaluates 9 official Adobe Stock Distinct Content best-practice dimensions across Adobe Visual Search results, your Local Saved Library, and your Current Batch.
                  </p>
                </div>

                <a
                  href={ADOBE_DISTINCT_CONTENT_GUIDELINE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1.5 shrink-0"
                >
                  <span>Official Adobe Distinct Content Guide</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Suggested Action & Warnings */}
              <div
                className={`rounded border p-3 flex flex-col gap-2 ${
                  activeAdobeGuidelineReport.riskStatus === 'HIGH SIMILARITY RISK'
                    ? 'bg-rose-950/25 border-rose-700/70'
                    : activeAdobeGuidelineReport.riskStatus === 'REVIEW RECOMMENDED'
                    ? 'bg-amber-950/20 border-amber-700/60'
                    : 'bg-emerald-950/20 border-emerald-700/60'
                }`}
              >
                <div className="text-xs font-bold text-white">
                  Suggested Contributor Action:{' '}
                  <span className="font-normal text-slate-200">
                    {activeAdobeGuidelineReport.suggestedAction}
                  </span>
                </div>

                {activeAdobeGuidelineReport.warnings.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                    {activeAdobeGuidelineReport.warnings.map((w, idx) => (
                      <div
                        key={`${w.type}-${idx}`}
                        className="rounded bg-[#070B13] border border-[#1E293B] p-2.5 flex flex-col gap-1 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-300">{w.label}</span>
                          <span className="text-[9px] font-mono text-slate-400">
                            {w.severity}
                          </span>
                        </div>
                        <p className="text-slate-300 text-[10px] leading-snug">{w.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 9-Dimension Checklist Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {activeAdobeGuidelineReport.dimensions.map((dim) => (
                  <div
                    key={dim.dimension}
                    className={`rounded border p-2.5 flex flex-col justify-between gap-1 ${subCardBg}`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold text-slate-200">
                        {dim.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold ${
                          dim.status === 'critical'
                            ? 'bg-rose-950 text-rose-300 border border-rose-700'
                            : dim.status === 'warning'
                            ? 'bg-amber-950 text-amber-300 border border-amber-700'
                            : 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                        }`}
                      >
                        {dim.status === 'critical'
                          ? 'HIGH RISK'
                          : dim.status === 'warning'
                          ? 'REVIEW'
                          : 'PASS'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">{dim.finding}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. SIDE-BY-SIDE SIMILAR IMAGE CURATION PANEL */}
          {batchCurationGroups.length > 0 && (
            <div
              data-testid="image-curation-panel"
              className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-400" />
                    <span>
                      3. Side-by-Side Batch Image Curation ({batchCurationGroups.length} similar group
                      {batchCurationGroups.length === 1 ? '' : 's'} detected)
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Identifies the strongest image in each similar cluster, highlights meaningful vs. minor insufficient differences, and lets you manually Keep, Review, or Exclude.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {batchCurationGroups.map((group, gIdx) => (
                  <div
                    key={group.groupId}
                    data-testid={`curation-group-${gIdx}`}
                    className={`rounded border p-3 flex flex-col gap-3 ${subCardBg}`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-[#1E293B] pb-2">
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-2">
                          <span>
                            Group #{gIdx + 1}: {group.groupLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700 text-amber-300 text-[10px] font-mono">
                            {group.members.length} similar images
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-300 mt-0.5">
                          Strongest Image Rationale: {group.strongestReason}
                        </p>
                      </div>
                    </div>

                    {group.isAiGeneratedSeries && group.aiSeriesWarning && (
                      <div className="rounded bg-purple-950/40 border border-purple-700/70 px-3 py-2 text-[11px] text-purple-200 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                        <span>{group.aiSeriesWarning}</span>
                      </div>
                    )}

                    {/* Side-by-Side Member Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {group.members.map((member) => {
                        const jobObj = jobs.find((j) => j.id === member.jobId);
                        const memberDecision =
                          jobObj?.contributorDecision || member.recommendedAction;
                        return (
                          <div
                            key={member.jobId}
                            data-testid={`curation-member-${member.jobId}`}
                            className={`rounded border p-2.5 flex flex-col justify-between gap-2 ${
                              member.isStrongest
                                ? 'border-emerald-500/80 bg-emerald-950/15'
                                : 'border-[#1E293B] bg-[#0B101B]'
                            }`}
                          >
                            <div className="flex flex-col gap-1.5">
                              <div className="relative">
                                <img
                                  src={member.thumbnailUrl}
                                  alt={member.filename}
                                  className="w-full h-28 object-contain rounded bg-black border border-slate-800"
                                />
                                {member.isStrongest && (
                                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-mono font-bold shadow">
                                    ★ STRONGEST ({member.curationScore} pts)
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-bold text-white truncate">
                                {member.filename}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400">
                                {member.width && member.height
                                  ? `${member.width}×${member.height}px`
                                  : 'Standard'}{' '}
                                · Recommended:{' '}
                                <span className="text-sky-300 font-bold">
                                  {member.recommendedAction}
                                </span>
                              </div>
                              {member.meaningfulDifferences.map((diff, i) => (
                                <p key={`m-${i}`} className="text-[10px] text-emerald-300 leading-snug">
                                  ✓ {diff}
                                </p>
                              ))}
                              {member.minorInsufficientDifferences.map((diff, i) => (
                                <p key={`ins-${i}`} className="text-[10px] text-rose-300 leading-snug">
                                  ⚠ {diff}
                                </p>
                              ))}
                            </div>

                            {/* Manual Keep / Review / Exclude buttons */}
                            <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[#1E293B]">
                              {DECISION_OPTIONS.map((dec) => {
                                const active = memberDecision === dec;
                                const btnStyle = active
                                  ? dec === 'Keep'
                                    ? 'bg-emerald-700 border-emerald-500 text-white font-bold'
                                    : dec === 'Review'
                                    ? 'bg-amber-600 border-amber-400 text-white font-bold'
                                    : 'bg-rose-700 border-rose-500 text-white font-bold'
                                  : 'bg-[#070B13] border-[#1E293B] text-slate-400 hover:text-slate-200';
                                return (
                                  <button
                                    key={dec}
                                    type="button"
                                    onClick={() => onUpdateContributorDecision(member.jobId, dec)}
                                    className={`py-1 px-1 rounded border text-[10px] transition-colors cursor-pointer ${btnStyle}`}
                                  >
                                    {dec}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. LOCAL SAVED LIBRARY & CURRENT BATCH DUPLICATE / VARIATION DETECTOR */}
          <div className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    4. Local Saved Library &amp; Batch Similarity Detector
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-[#162032] border border-[#26354D] text-[10px] font-mono text-sky-300">
                    Saved Library: {savedLibrary.length} image(s) · Current Queue: {jobs.length} image(s)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Detects Exact Duplicates, Near Duplicates, Similar Compositions, Similar Subjects, Repeated AI Concepts, and Minor Color/Crop/Rotation/Filter Variations
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeJob && (
                  <button
                    type="button"
                    onClick={() => void runLocalAndLibraryComparison(activeJob)}
                    disabled={isRunningLocalCheck}
                    data-testid="run-local-batch-similarity-btn"
                    className="px-2.5 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      {isRunningLocalCheck ? 'Scanning...' : 'Re-Scan Library & Batch'}
                    </span>
                  </button>
                )}

                {jobs.length > 0 && (
                  <button
                    type="button"
                    onClick={onSaveAllCompletedToLibrary}
                    data-testid="save-all-to-library-btn"
                    className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Save Current Batch to Library ({jobs.length})</span>
                  </button>
                )}

                {activeJob && (
                  <button
                    type="button"
                    onClick={() => onCreateTestVariationJob(activeJob, 'color-filter')}
                    data-testid="create-test-variation-btn"
                    className="px-2.5 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
                    title="Creates a minor color/filter/crop variation of the current image in your queue to verify variation & duplicate detection"
                  >
                    <Sliders className="w-3.5 h-3.5 text-amber-400" />
                    <span>+ Test Color/Filter Variation</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowLibraryManager((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded bg-[#070B13] hover:bg-[#162032] border border-[#1E293B] text-[11px] font-medium text-slate-300 cursor-pointer"
                >
                  {showLibraryManager
                    ? 'Hide Saved Library'
                    : `Manage Library (${savedLibrary.length})`}
                </button>
              </div>
            </div>

            {/* 6 Detection Capabilities Chips */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
              <span className="text-slate-400">Active Checks:</span>
              {Object.entries(SIMILARITY_DETECTION_CATEGORY_LABELS).map(([key, label]) => (
                <span
                  key={key}
                  className="px-2 py-0.5 rounded bg-[#070B13] border border-[#1E293B] text-sky-300"
                >
                  ✓ {label}
                </span>
              ))}
            </div>

            {/* Saved Library Drawer (if toggled open) */}
            {showLibraryManager && (
              <div className={`rounded border p-3 flex flex-col gap-2.5 ${subCardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Previously Processed &amp; Locally Saved Contributor Library ({savedLibrary.length})
                  </span>
                  {savedLibrary.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearLibrary}
                      className="text-[11px] text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear Saved Library</span>
                    </button>
                  )}
                </div>
                {savedLibrary.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    Your local saved library is currently empty. Processed images are automatically saved here (or click &ldquo;Save Current Batch to Library&rdquo;) so future uploads can be checked against your past submissions.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                    {savedLibrary.map((item) => (
                      <div
                        key={item.id}
                        className="rounded border border-[#1E293B] bg-[#0B101B] p-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={item.thumbnailDataUrl}
                            alt={item.filename}
                            className="w-10 h-10 object-cover rounded bg-black border border-slate-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-200 truncate">
                              {item.filename}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {item.title}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveFromLibrary(item.id)}
                          aria-label={`Remove ${item.filename} from saved library`}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Local Batch & Saved Library Detected Match Cards */}
            {hasRunLocalCheck && (
              <div className={`rounded border p-3 ${subCardBg}`}>
                <div className="text-xs font-bold text-sky-300 mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Local Library &amp; Batch Comparison Results ({localDetectedMatches.length} match
                    {localDetectedMatches.length === 1 ? '' : 'es'})
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Real Calculated Multi-Transform Canvas &amp; Metadata Comparison
                  </span>
                </div>

                {localDetectedMatches.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    No duplicates, near-duplicates, repeated AI concepts, or color/crop/rotation/filter variations detected against your {savedLibrary.length} saved library asset(s) and {Math.max(0, jobs.length - 1)} other queued file(s). Note: A search with no results does not guarantee marketplace uniqueness—verify on Adobe Stock &amp; Shutterstock below.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {localDetectedMatches.map((match) => (
                      <div
                        key={match.id}
                        data-testid={`detected-similarity-match-${match.id}`}
                        className={`rounded border p-3 flex items-start gap-3 ${
                          match.reviewSeverity === 'HIGH SIMILARITY'
                            ? 'border-rose-700/80 bg-rose-950/20'
                            : 'border-amber-700/70 bg-amber-950/15'
                        }`}
                      >
                        <img
                          src={match.thumbnailUrl}
                          alt={match.title}
                          className="w-16 h-16 object-contain rounded bg-black border border-slate-800 shrink-0"
                        />
                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                match.reviewSeverity === 'HIGH SIMILARITY'
                                  ? 'bg-rose-900/90 text-rose-100 border border-rose-600'
                                  : 'bg-amber-900/90 text-amber-100 border border-amber-600'
                              }`}
                            >
                              {match.reviewSeverity}
                            </span>

                            {match.similarityScore !== undefined && (
                              <span className="px-2 py-0.5 rounded bg-[#162032] border border-[#26354D] text-[10px] font-mono font-bold text-sky-300">
                                Calculated Score: {match.similarityScore}%
                              </span>
                            )}
                          </div>

                          <div className="text-xs font-bold text-white truncate">
                            {match.title}
                          </div>

                          <div className="text-[10px] font-mono text-sky-400 flex items-center gap-2 flex-wrap">
                            <span>Source: {match.sourceMarketplaceName}</span>
                            <span>·</span>
                            <span>URL: {match.originalUrl}</span>
                          </div>

                          {/* Detection Category Badges */}
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            {match.detectionCategories.map((cat) => (
                              <span
                                key={cat}
                                className="px-1.5 py-0.2 rounded bg-[#0284C7]/30 border border-[#0EA5E9]/50 text-sky-200 text-[10px] font-medium"
                              >
                                {SIMILARITY_DETECTION_CATEGORY_LABELS[cat]}
                              </span>
                            ))}
                          </div>

                          {/* Reason for similarity warning */}
                          <div className="text-[11px] text-amber-200/95 leading-snug mt-1">
                            <span className="font-semibold text-white">Reason for Warning: </span>
                            {match.warningReason}
                          </div>

                          {match.calculationMethod && (
                            <div className="text-[9px] font-mono text-slate-400">
                              Method: {match.calculationMethod}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 6. FOUR SEARCH MODES & QUERY EDITOR */}
          <div className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  5. Select Marketplace Similarity Search Mode
                </h3>
                <p className="text-[11px] text-slate-400">
                  Choose how the similarity query and reverse-image workflow should evaluate existing stock content
                </p>
              </div>
              <span className="text-[11px] font-mono text-sky-400">
                Active Mode: {activeModeInfo.shortLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {SIMILARITY_SEARCH_MODES.map((mode) => {
                const isSelected = searchMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    data-testid={`similarity-mode-${mode.id}`}
                    onClick={() => setSearchMode(mode.id)}
                    className={`text-left p-2.5 rounded border transition-colors flex flex-col justify-between gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#0284C7]/20 border-[#0EA5E9] text-white'
                        : 'bg-[#070B13] border-[#1A2436] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center justify-between gap-1">
                      <span>{mode.shortLabel}</span>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">
                      {mode.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Search Query Preview & Custom Override */}
            <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex-1 flex flex-col gap-1">
                <label
                  htmlFor="similarity-query-input"
                  className="text-[11px] font-semibold text-slate-400 flex items-center justify-between"
                >
                  <span>Active Search Query ({activeModeInfo.label})</span>
                  {customQueryOverride && (
                    <button
                      type="button"
                      onClick={() => setCustomQueryOverride('')}
                      className="text-[10px] text-sky-400 hover:underline cursor-pointer"
                    >
                      Reset to Auto-Generated Query
                    </button>
                  )}
                </label>
                <input
                  id="similarity-query-input"
                  type="text"
                  value={customQueryOverride || computedQuery}
                  onChange={(e) => setCustomQueryOverride(e.target.value)}
                  placeholder="Enter subject, composition, or keywords to search across marketplaces..."
                  className="w-full rounded border border-[#1E293B] bg-[#070B13] px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-[#0EA5E9]"
                />
              </div>
            </div>
          </div>

          {/* 7. AUTHORIZED STOCK API CHECK & MARKETPLACE SELECTOR */}
          <div className={`rounded border p-3.5 flex flex-col gap-3 ${cardBg}`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  6. Adobe Stock, Shutterstock &amp; Stock Marketplace Search ({selectedSourceIds.length} selected)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Clearly distinguishes API-based catalog searches from manual official reverse-image and keyword search workflows
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleRunAuthorizedApiCheck()}
                  disabled={isRunningApiSearch || !activeJob}
                  data-testid="run-authorized-api-similarity-btn"
                  className="px-3 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningApiSearch ? 'animate-spin' : ''}`} />
                  <span>
                    {isRunningApiSearch
                      ? 'Checking Authorized APIs...'
                      : 'Run Authorized API Check (Adobe Stock & Shutterstock)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSourceIds(DEFAULT_SELECTED_SOURCE_IDS)}
                  className="px-2 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[10px] font-medium text-slate-200 cursor-pointer"
                >
                  Core 10 Stock Sites
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSourceIds(SIMILARITY_MARKETPLACE_SOURCES.map((s) => s.id))
                  }
                  className="px-2 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[10px] font-medium text-slate-200 cursor-pointer"
                >
                  Select All ({SIMILARITY_MARKETPLACE_SOURCES.length})
                </button>
              </div>
            </div>

            {/* API Credentials Transparency Status Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
              <div className={`rounded border px-3 py-2 flex items-center justify-between ${subCardBg}`}>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Adobe Stock Search Mode:</span>
                  <span className="text-slate-400 font-mono text-[10px]">(x-api-key)</span>
                </div>
                {apiConfig.adobeStockApiConfigured ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[10px] font-mono">
                    API-Based + Official Visual UI
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700/60 text-amber-300 text-[10px] font-mono">
                    Manual Official Visual Search UI
                  </span>
                )}
              </div>

              <div className={`rounded border px-3 py-2 flex items-center justify-between ${subCardBg}`}>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Shutterstock Search Mode:</span>
                  <span className="text-slate-400 font-mono text-[10px]">(SHUTTERSTOCK_API_TOKEN)</span>
                </div>
                {apiConfig.shutterstockApiConfigured ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[10px] font-mono">
                    API-Based + Official Reverse UI
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700/60 text-amber-300 text-[10px] font-mono">
                    Manual Official Reverse Search UI
                  </span>
                )}
              </div>
            </div>

            {/* Marketplace Toggle Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {SIMILARITY_MARKETPLACE_SOURCES.map((source) => {
                const isSelected = selectedSourceIds.includes(source.id);
                const hasVisualUI =
                  source.capability === 'official-visual-ui-and-api' ||
                  source.capability === 'official-visual-ui-manual';
                return (
                  <button
                    key={source.id}
                    type="button"
                    data-testid={`similarity-source-toggle-${source.id}`}
                    onClick={() => toggleSource(source.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#0284C7] border-[#0EA5E9] text-white font-semibold'
                        : 'bg-[#070B13] border-[#1A2436] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {hasVisualUI ? (
                      <Camera className="w-3 h-3 shrink-0" />
                    ) : (
                      <Globe className="w-3 h-3 shrink-0" />
                    )}
                    <span>{source.shortName}</span>
                  </button>
                );
              })}
            </div>

            {/* Direct Authorized API Results (if any returned) */}
            {allDirectApiMatches.length > 0 && (
              <div className={`rounded border p-3 ${subCardBg}`}>
                <div className="text-xs font-bold text-emerald-300 mb-2 flex items-center justify-between">
                  <span>Authorized Stock API Catalog Matches ({allDirectApiMatches.length})</span>
                  <span className="text-[10px] font-mono text-emerald-400">
                    API-Based Search Results (No fabricated similarity % unless computed)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {allDirectApiMatches.map((match) => (
                    <div
                      key={match.id}
                      className="rounded border border-[#1E293B] bg-[#0B101B] p-2.5 flex flex-col justify-between gap-2"
                    >
                      <div className="flex flex-col gap-1.5">
                        <img
                          src={match.thumbnailUrl}
                          alt={match.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-28 object-cover rounded bg-black border border-slate-800"
                        />
                        <span className="text-[10px] font-mono text-emerald-400">
                          {match.sourceMarketplaceName}
                        </span>
                        <div className="text-[11px] font-medium text-slate-200 line-clamp-2">
                          {match.title}
                        </div>
                        <div className="text-[10px] text-amber-300">
                          Reason: {match.warningReason}
                        </div>
                      </div>
                      <a
                        href={match.originalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-1 px-2 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <span>Open Source Result</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 8. MARKETPLACE SEARCH LAUNCHERS & MANUAL / API EXPLANATION CARDS */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                7. Marketplace Reverse-Image &amp; Manual Search Launchers ({selectedSources.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Each card explains whether search is API-based or manual
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {selectedSources.map((source) => {
                const record = sessionRecords[source.id];
                const status: MarketplaceSearchStatus = record?.status || 'not-run';
                const urls = buildMarketplaceSearchUrl(
                  source,
                  customQueryOverride || computedQuery
                );
                const isApiCapable = source.capability === 'official-visual-ui-and-api';
                const isApiConfigured =
                  (source.id === 'adobe-stock' && apiConfig.adobeStockApiConfigured) ||
                  (source.id === 'shutterstock' && apiConfig.shutterstockApiConfigured);

                return (
                  <div
                    key={source.id}
                    data-testid={`similarity-card-${source.id}`}
                    className={`rounded border p-3.5 flex flex-col justify-between gap-3 ${cardBg}`}
                  >
                    <div className="flex flex-col gap-2">
                      {/* Card Top Row: Marketplace Name + Explicit API vs Manual Method Badge */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold flex items-center gap-1.5">
                            <span>{source.name}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-mono ${
                                isApiCapable && isApiConfigured
                                  ? 'bg-emerald-950/80 border border-emerald-700 text-emerald-300'
                                  : 'bg-slate-800 border border-slate-700 text-sky-300'
                              }`}
                            >
                              {isApiCapable && isApiConfigured
                                ? 'API + Manual Reverse UI'
                                : 'Manual Search Workflow'}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-sky-400 mt-0.5">
                            {source.capabilityLabel}
                          </div>
                        </div>

                        {/* Search Status Badge */}
                        <div>
                          {status === 'not-run' && (
                            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-mono">
                              Status: Not Run
                            </span>
                          )}
                          {status === 'manual-opened' && (
                            <span className="px-2 py-0.5 rounded bg-sky-950/80 border border-sky-700/70 text-sky-300 text-[10px] font-mono inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Manual Search Opened</span>
                            </span>
                          )}
                          {status === 'api-completed' && (
                            <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/70 text-emerald-300 text-[10px] font-mono inline-flex items-center gap-1">
                              <Sparkles className="w-3 h-3" />
                              <span>Direct API Completed</span>
                            </span>
                          )}
                          {status === 'api-unconfigured' && (
                            <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700/70 text-amber-300 text-[10px] font-mono">
                              API Unconfigured · Manual Ready
                            </span>
                          )}
                          {status === 'api-error' && (
                            <span className="px-2 py-0.5 rounded bg-rose-950/80 border border-rose-700/70 text-rose-300 text-[10px] font-mono">
                              API Error · Use Manual Search
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Workflow Instructions */}
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {source.workflowInstructions}
                      </p>

                      {/* Source URL preview */}
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        Source URL: {urls.searchUrl}
                      </div>

                      {/* Status Detail Message if triggered */}
                      {record?.statusDetail && (
                        <div className="rounded bg-[#070B13] border border-[#1E293B] px-2.5 py-1.5 text-[10px] text-sky-300 font-mono">
                          {record.statusDetail}
                        </div>
                      )}

                      {/* Privacy Notice */}
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Info className="w-3 h-3 text-slate-500 shrink-0" />
                        <span>{source.privacyNote}</span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="pt-2 border-t border-[#1B263B] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {urls.supportsVisualUpload && (
                          <a
                            href={urls.visualUploadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markManualSearchOpened(source, 'visual')}
                            data-testid={`open-visual-search-${source.id}`}
                            className="px-2.5 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-2xs"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Open Official Visual Search</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}

                        <a
                          href={urls.searchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markManualSearchOpened(source, 'query')}
                          data-testid={`open-query-search-${source.id}`}
                          className={`px-2.5 py-1.5 rounded text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                            urls.supportsVisualUpload
                              ? 'bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-slate-200'
                              : 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
                          }`}
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>Open Manual Search Link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyUrl(source.id, urls.searchUrl)}
                        className="px-2 py-1 rounded bg-[#070B13] hover:bg-[#162032] border border-[#1E293B] text-[10px] font-medium text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                        title="Copy marketplace search URL to clipboard"
                      >
                        {copiedUrlId === source.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied URL</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy URL</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 9. TRANSPARENCY, PRIVACY & CONTRIBUTOR SAFEGUARDS */}
          <div className="rounded border border-amber-800/60 bg-amber-950/25 p-3.5 text-[11px] text-amber-200/90 flex flex-col gap-1.5">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Important Transparency &amp; Pre-Upload Similarity Guidelines</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-300 text-[11px]">
              <li>
                <span className="font-semibold text-white">No Private Collection Access or Scraping:</span>{' '}
                This checker uses Adobe’s official public Search API (<code className="text-sky-300">POST https://stock.adobe.io/Rest/Media/1/Search/Files</code> with <code className="text-sky-300">search_parameters[similar_image]=1</code>), never accesses private internal moderation databases, never scrapes protected stock websites, and never fabricates search results or similarity scores.
              </li>
              <li>
                <span className="font-semibold text-white">A search with no results does not guarantee approval:</span>{' '}
                Stock marketplaces ingest millions of assets daily. All risk badges (<span className="font-mono text-white">LOW RISK</span>, <span className="font-mono text-white">REVIEW RECOMMENDED</span>, <span className="font-mono text-white">HIGH SIMILARITY RISK</span>) are AI-assisted estimates to help you curate distinct submissions.
              </li>
              <li>
                <span className="font-semibold text-white">You retain 100% control:</span>{' '}
                Images are never automatically deleted or rejected. Use <span className="font-mono text-white">Keep</span>, <span className="font-mono text-white">Review</span>, or <span className="font-mono text-white">Exclude</span> to manage your batch, and a pre-export warning will alert you before exporting metadata for any image marked <span className="font-mono text-rose-300">HIGH SIMILARITY</span>.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
