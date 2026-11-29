import React, { useState, useRef, useEffect } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Upload,
  Sparkles,
  RefreshCw,
  Download,
  FileArchive,
  Trash2,
  Sliders,
  Sun,
  Moon,
  Edit3,
  Pause,
  Play,
  Square,
  CheckSquare,
  Monitor,
  FolderOpen,
  Globe,
} from 'lucide-react';
import { SidebarNav } from './components/SidebarNav';
import { PlatformProfileModal } from './components/PlatformProfileModal';
import { BatchImageJob } from './components/BatchQueuePanel';
import { BulkEditModal } from './components/BulkEditModal';
import { ImageResultCard } from './components/ImageResultCard';
import {
  DesktopAppModal,
  DesktopStatusBar,
  usePWAInstall,
} from './components/DesktopAppModal';
import { buildDesktopLauncherZipBundle } from './utils/desktopPackageBuilder';
import {
  AdobeStockCategory,
  ContentType,
  DEFAULT_GENERATOR_SETTINGS,
  GeneratorAdvancedSettings,
  ImageVisualProfile,
  StockMetadataResult,
  applyGeneratorSettingsToMetadata,
  extractExistingXmpMetadataFromText,
  generateLocalHeuristicMetadata,
  isVideoMimeOrFilename,
  validateImageFile,
  normalizeKeywordsToCount,
} from './utils/metadataUtils';
import {
  DEFAULT_PLATFORM_PROFILES,
  PlatformAdaptedMetadata,
  PlatformId,
  PlatformProfile,
  buildPlatformBatchCSV,
} from './utils/platformProfiles';
import {
  BatchExportRecord,
  BulkEditOperation,
  applyBulkMetadataEdit,
  buildAllPlatformsZipBundle,
  computeImageSignature,
  resolveAdaptedMetadata,
} from './utils/exportFormats';
import {
  SAMPLE_STOCK_ASSETS,
  SampleStockAsset,
  createSampleImageFile,
} from './utils/sampleCanvasImage';
import {
  buildXmpPacket,
  dataUrlToUint8Array,
  embedXmpMetadataInImage,
} from './utils/xmpEmbedder';

const LOCAL_METADATA_CACHE_KEY = 'adobe_stock_studio_metadata_cache_v4';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const { isInstallable, isInstalled, isIOS, install: installPWA } = usePWAInstall();

  // Theme & Layout state
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isDesktopModalOpen, setIsDesktopModalOpen] = useState<boolean>(false);

  // Local Metadata Cache keyed by image signature so identical images are not re-sent repeatedly
  const [metadataCache, setMetadataCache] = useState<Record<string, StockMetadataResult>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_METADATA_CACHE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_METADATA_CACHE_KEY, JSON.stringify(metadataCache));
    } catch {
      // Ignore storage quota errors
    }
  }, [metadataCache]);

  // 19 Platform Profiles state (user-configurable)
  const [profiles, setProfiles] = useState<PlatformProfile[]>(DEFAULT_PLATFORM_PROFILES);
  const [selectedPlatformIds, setSelectedPlatformIds] = useState<PlatformId[]>([
    'adobe-stock',
    'shutterstock',
    'freepik',
    'vecteezy',
    'zedge',
    'universal',
  ]);
  const [activePlatformTab, setActivePlatformTab] = useState<PlatformId>('adobe-stock');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [configTargetPlatformId, setConfigTargetPlatformId] = useState<PlatformId>('adobe-stock');

  // Generator Configuration state
  const [generatorSettings, setGeneratorSettings] = useState<GeneratorAdvancedSettings>(
    DEFAULT_GENERATOR_SETTINGS
  );
  const [defaultCategory, setDefaultCategory] = useState<string>('Auto');
  const [defaultContentType, setDefaultContentType] = useState<string>('Auto');

  // Batch Image Queue state
  const [jobs, setJobs] = useState<BatchImageJob[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [concurrency, setConcurrency] = useState<number>(2);
  const [isBatchRunning, setIsBatchRunning] = useState<boolean>(false);
  const [isBatchPaused, setIsBatchPaused] = useState<boolean>(false);
  const [isBulkEditOpen, setIsBulkEditOpen] = useState<boolean>(false);

  const pauseRef = useRef<boolean>(false);
  const cancelRef = useRef<boolean>(false);
  const jobsRef = useRef<BatchImageJob[]>([]);
  jobsRef.current = jobs;

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3800);
  };

  const selectedProfiles = profiles.filter((p) => selectedPlatformIds.includes(p.id));
  const effectiveProfiles = selectedProfiles.length > 0 ? selectedProfiles : [profiles[0]];
  const activeProfile =
    effectiveProfiles.find((p) => p.id === activePlatformTab) || effectiveProfiles[0];

  const maxTargetKeywords = Math.max(
    generatorSettings.customKeywordCount || 49,
    ...effectiveProfiles.map((p) => p.keywordRules.maxCount)
  );

  // Extract poster frame for video files (.mp4, .webm, .mov)
  const extractVideoPosterJob = (file: File): Promise<BatchImageJob> => {
    return new Promise((resolve) => {
      const objectUrl = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;

      const finalizeWithFallback = () => {
        URL.revokeObjectURL(objectUrl);
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#0D1322';
          ctx.fillRect(0, 0, 1280, 720);
          ctx.fillStyle = '#0EA5E9';
          ctx.font = 'bold 28px sans-serif';
          ctx.fillText(`VIDEO CLIP: ${file.name}`, 60, 360);
        }
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const signature = computeImageSignature(
          { name: file.name, size: file.size, type: file.type },
          dataUrl
        );
        resolve({
          id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          signature,
          file,
          dataUrl,
          filename: file.name,
          fileSize: file.size,
          mimeType: 'image/jpeg',
          width: 1920,
          height: 1080,
          status: 'pending',
          progress: 0,
          selected: true,
          baseMetadata: null,
        });
      };

      video.onloadeddata = () => {
        video.currentTime = Math.min(0.2, (video.duration || 1) * 0.1);
      };

      video.onseeked = () => {
        try {
          const vw = video.videoWidth || 1920;
          const vh = video.videoHeight || 1080;
          const canvas = document.createElement('canvas');
          canvas.width = vw;
          canvas.height = vh;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, vw, vh);
          }
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          URL.revokeObjectURL(objectUrl);
          const signature = computeImageSignature(
            { name: file.name, size: file.size, type: file.type },
            dataUrl
          );
          resolve({
            id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            signature,
            file,
            dataUrl,
            filename: file.name,
            fileSize: file.size,
            mimeType: 'image/jpeg',
            width: vw,
            height: vh,
            status: 'pending',
            progress: 0,
            selected: true,
            baseMetadata: null,
          });
        } catch {
          finalizeWithFallback();
        }
      };

      video.onerror = finalizeWithFallback;
      video.src = objectUrl;
    });
  };

  // Read file into dataUrl + dimensions
  const readFileToJob = (file: File): Promise<BatchImageJob> => {
    if (isVideoMimeOrFilename(file.type, file.name)) {
      return extractVideoPosterJob(file);
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const signature = computeImageSignature(
          { name: file.name, size: file.size, type: file.type },
          dataUrl
        );
        const imgEl = new Image();
        imgEl.onload = () => {
          resolve({
            id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            signature,
            file,
            dataUrl,
            filename: file.name,
            fileSize: file.size,
            mimeType: file.type || 'image/jpeg',
            width: imgEl.naturalWidth,
            height: imgEl.naturalHeight,
            status: 'pending',
            progress: 0,
            selected: true,
            baseMetadata: null,
          });
        };
        imgEl.onerror = () => {
          resolve({
            id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            signature,
            file,
            dataUrl,
            filename: file.name,
            fileSize: file.size,
            mimeType: file.type || 'image/jpeg',
            status: 'pending',
            progress: 0,
            selected: true,
            baseMetadata: null,
          });
        };
        imgEl.src = dataUrl;
      };
      reader.onerror = () => reject(new Error(`Failed to read file "${file.name}"`));
      reader.readAsDataURL(file);
    });
  };

  const handleFilesSelect = async (incomingFiles: File[]) => {
    setUploadError(null);
    setApiError(null);

    const validFiles: File[] = [];
    const errors: string[] = [];

    for (const file of incomingFiles) {
      const validation = validateImageFile({
        name: file.name,
        type: file.type,
        size: file.size,
      });
      if (!validation.valid) {
        errors.push(`${file.name}: ${validation.error}`);
      } else {
        validFiles.push(file);
      }
    }

    if (errors.length > 0) {
      setUploadError(errors.join(' | '));
    }

    if (validFiles.length === 0) return;

    try {
      const loadedJobs = await Promise.all(validFiles.map((f) => readFileToJob(f)));
      let duplicateCount = 0;

      setJobs((prev) => {
        const existingSignatures = new Set(prev.map((j) => j.signature));
        const uniqueNew: BatchImageJob[] = [];
        for (const job of loadedJobs) {
          if (existingSignatures.has(job.signature)) {
            duplicateCount++;
            continue;
          }
          existingSignatures.add(job.signature);
          uniqueNew.push(job);
        }
        const next = [...prev, ...uniqueNew];
        if (!activeJobId && next.length > 0) {
          setActiveJobId(uniqueNew[0]?.id || next[0].id);
        } else if (uniqueNew.length === 1) {
          setActiveJobId(uniqueNew[0].id);
        }
        return next;
      });

      if (duplicateCount > 0) {
        showToast(
          `Added ${loadedJobs.length - duplicateCount} file(s); skipped ${duplicateCount} duplicate file(s).`
        );
      } else if (loadedJobs.length > 0) {
        showToast(`Queued ${loadedJobs.length} file(s) ready for metadata generation.`);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load files.');
    }
  };

  const handleLoadSampleAsset = async (sample: SampleStockAsset) => {
    setUploadError(null);
    setApiError(null);
    try {
      const { file, dataUrl, width, height } = await createSampleImageFile(sample);
      const signature = computeImageSignature(
        { name: file.name, size: file.size, type: file.type },
        dataUrl
      );
      const existing = jobs.find((j) => j.signature === signature);
      if (existing) {
        setActiveJobId(existing.id);
        showToast(`Selected existing asset "${sample.label}" in queue.`);
        return;
      }

      const newJob: BatchImageJob = {
        id: `job-${Date.now()}-${sample.id}`,
        signature,
        file,
        dataUrl,
        filename: sample.filename,
        fileSize: file.size,
        mimeType: file.type,
        width,
        height,
        status: 'pending',
        progress: 0,
        selected: true,
        baseMetadata: null,
      };

      setJobs((prev) => [...prev, newJob]);
      setActiveJobId(newJob.id);
      showToast(`Loaded sample asset "${sample.label}" ready for analysis.`);
    } catch {
      setUploadError('Could not load sample image.');
    }
  };

  const handleLoadSampleBatch = async () => {
    setUploadError(null);
    setApiError(null);
    try {
      const createdJobs: BatchImageJob[] = [];
      for (const sample of SAMPLE_STOCK_ASSETS) {
        const { file, dataUrl, width, height } = await createSampleImageFile(sample);
        const signature = computeImageSignature(
          { name: file.name, size: file.size, type: file.type },
          dataUrl
        );
        if (jobsRef.current.some((j) => j.signature === signature)) continue;
        createdJobs.push({
          id: `job-${Date.now()}-${sample.id}-${Math.random().toString(36).slice(2, 5)}`,
          signature,
          file,
          dataUrl,
          filename: sample.filename,
          fileSize: file.size,
          mimeType: file.type,
          width,
          height,
          status: 'pending',
          progress: 0,
          selected: true,
          baseMetadata: null,
        });
      }

      if (createdJobs.length > 0) {
        setJobs((prev) => [...prev, ...createdJobs]);
        setActiveJobId(createdJobs[0].id);
        showToast(`Loaded ${createdJobs.length} sample assets into workspace.`);
      } else {
        showToast('All 3 sample assets are already in your workspace.');
      }
    } catch {
      setUploadError('Could not load sample batch.');
    }
  };

  const inspectExistingEmbeddedMetadata = (job: BatchImageJob) => {
    try {
      const bytes = dataUrlToUint8Array(job.dataUrl);
      const rawText = new TextDecoder().decode(bytes);
      return extractExistingXmpMetadataFromText(rawText);
    } catch {
      return { keywords: [] };
    }
  };

  const applyCategoryAndContentOverrides = (
    meta: StockMetadataResult
  ): StockMetadataResult => {
    const updated = { ...meta };
    if (defaultCategory !== 'Auto') {
      updated.category = defaultCategory as AdobeStockCategory;
    }
    if (defaultContentType !== 'Auto') {
      updated.contentType = defaultContentType as ContentType;
    }
    return updated;
  };

  // Extract real pixel color palette, lighting mood, edge detail & subject traits from image canvas in browser
  const extractImageVisualProfile = (
    dataUrl: string,
    width?: number,
    height?: number
  ): Promise<ImageVisualProfile> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 24;
          canvas.height = 24;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            resolve({});
            return;
          }
          ctx.drawImage(img, 0, 0, 24, 24);
          const { data } = ctx.getImageData(0, 0, 24, 24);

          let rSum = 0;
          let gSum = 0;
          let bSum = 0;
          let lumSum = 0;
          let warmCount = 0;
          let coolCount = 0;
          let greenCount = 0;
          let skyBlueCount = 0;
          let highSatCount = 0;
          const pixels = data.length / 4;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            rSum += r;
            gSum += g;
            bSum += b;
            lumSum += 0.299 * r + 0.587 * g + 0.114 * b;
            if (r > b + 25) warmCount++;
            if (b > r + 25) coolCount++;
            if (g > r + 15 && g > b + 10) greenCount++;
            if (b > 135 && g > 110 && b > r + 25) skyBlueCount++;
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            if (maxC - minC > 65) highSatCount++;
          }

          const avgR = rSum / pixels;
          const avgG = gSum / pixels;
          const avgB = bSum / pixels;
          const avgLum = lumSum / pixels;

          const dominantColors: string[] = [];
          if (avgR > 140 && avgG > 100 && avgB < 95) {
            dominantColors.push('Golden Amber', 'Warm Orange');
          } else if (skyBlueCount > pixels * 0.22 && greenCount > pixels * 0.15) {
            dominantColors.push('Alpine Blue', 'Emerald Green');
          } else if (avgB > avgR + 20 && avgG > 100) {
            dominantColors.push('Luminous Teal', 'Deep Indigo');
          } else if (avgR > avgB + 20 && avgLum < 115) {
            dominantColors.push('Warm Espresso Brown', 'Earthy Oak');
          } else if (avgG > avgR + 15 && avgG > avgB + 15) {
            dominantColors.push('Emerald Green', 'Natural Foliage');
          } else if (warmCount > coolCount * 1.3) {
            dominantColors.push('Warm Golden', 'Amber');
          } else if (coolCount > warmCount * 1.3) {
            dominantColors.push('Deep Navy', 'Cool Cobalt');
          } else if (highSatCount > pixels * 0.45) {
            dominantColors.push('Vibrant Multi-Color', 'Rich Chromatic');
          } else {
            dominantColors.push('Balanced Neutral', 'Natural Earth');
          }

          const lightingDescriptor =
            avgLum < 85
              ? 'Dramatic Low-Key Contrast'
              : avgLum > 175
              ? 'Soft Diffused High-Key Daylight'
              : warmCount > coolCount
              ? 'Warm Golden-Hour Illumination'
              : 'Balanced Studio Key Lighting';

          const w = width || img.naturalWidth || 1920;
          const h = height || img.naturalHeight || 1080;
          const compositionDescriptor =
            w > h * 1.25
              ? 'Wide Horizontal Framing with Negative Copy Space'
              : h > w * 1.25
              ? 'Vertical Portrait Composition'
              : 'Balanced Center-Weighted Framing';

          resolve({
            dominantColors,
            lightingDescriptor,
            compositionDescriptor,
          });
        } catch {
          resolve({});
        }
      };
      img.onerror = () => resolve({});
      img.src = dataUrl;
    });
  };

  // Resize large images in the browser while preserving full-frame visual detail for Gemini Vision
  const resizeImageForAnalysis = (
    dataUrl: string,
    mimeType: string,
    maxDim: number
  ): Promise<{ dataUrl: string; mimeType: string }> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || 1536;
          const h = img.naturalHeight || 1536;
          if (w <= maxDim && h <= maxDim && dataUrl.length < 3_500_000) {
            resolve({ dataUrl, mimeType });
            return;
          }
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const targetW = Math.max(64, Math.round(w * scale));
          const targetH = Math.max(64, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ dataUrl, mimeType });
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const resizedUrl = canvas.toDataURL('image/jpeg', 0.92);
          resolve({ dataUrl: resizedUrl, mimeType: 'image/jpeg' });
        } catch {
          resolve({ dataUrl, mimeType });
        }
      };
      img.onerror = () => resolve({ dataUrl, mimeType });
      img.src = dataUrl;
    });
  };

  // Single job analysis helper (reads full image via Cloud Gemini Vision)
  const analyzeSingleJobById = async (
    jobId: string,
    forceRefresh = false
  ): Promise<boolean> => {
    const targetJob = jobsRef.current.find((j) => j.id === jobId);
    if (!targetJob) return false;
    const startedAt = Date.now();

    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId ? { ...j, status: 'processing', progress: 15, error: undefined } : j
      )
    );

    const existingEmbedded = generatorSettings.useExistingMetadata
      ? inspectExistingEmbeddedMetadata(targetJob)
      : undefined;

    const matchedSample = SAMPLE_STOCK_ASSETS.find(
      (s) => s.filename.toLowerCase() === targetJob.filename.toLowerCase()
    );
    const visualProfile = await extractImageVisualProfile(
      targetJob.dataUrl,
      targetJob.width,
      targetJob.height
    );
    const contextNotes = matchedSample?.notesHint || '';

    // 1. Check local metadata cache only when not forcing a fresh visual scan
    if (
      !forceRefresh &&
      generatorSettings.enableLocalMetadataCache &&
      metadataCache[targetJob.signature] &&
      generatorSettings.processingMode === 'cloud-ai' &&
      !generatorSettings.filenameOnlyMode
    ) {
      const cachedRaw = metadataCache[targetJob.signature];
      const postCached = applyCategoryAndContentOverrides(
        applyGeneratorSettingsToMetadata(
          cachedRaw,
          generatorSettings,
          targetJob.filename,
          existingEmbedded
        )
      );
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'completed',
                progress: 100,
                baseMetadata: postCached,
                fromLocalCache: true,
                generationDurationMs: Date.now() - startedAt,
              }
            : j
        )
      );
      return true;
    }

    const apiBaseUrl = ((import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
    const isStaticGitHubHost =
      typeof window !== 'undefined' &&
      !apiBaseUrl &&
      (window.location.hostname.endsWith('github.io') || window.location.protocol === 'file:');

    if (
      generatorSettings.processingMode === 'local-ai' ||
      generatorSettings.filenameOnlyMode ||
      isStaticGitHubHost
    ) {
      const localMetadata = applyCategoryAndContentOverrides(
        generateLocalHeuristicMetadata({
          filename: targetJob.filename,
          mimeType: targetJob.mimeType,
          width: targetJob.width,
          height: targetJob.height,
          contributorNotes: contextNotes,
          settings: generatorSettings,
          existingEmbedded,
          visualProfile,
        })
      );

      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'completed',
                progress: 100,
                baseMetadata: localMetadata,
                fromLocalCache: false,
                generationDurationMs: Date.now() - startedAt,
                modelUsed: 'local-browser-engine',
              }
            : j
        )
      );
      return true;
    }

    try {
      // 2. Prepare high-clarity full-frame image for Gemini Vision
      const resizedPayload = await resizeImageForAnalysis(
        targetJob.dataUrl,
        targetJob.mimeType,
        generatorSettings.resizeMaxDimension || 1536
      );

      setJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, progress: 45 } : j))
      );

      const response = await fetch(`${apiBaseUrl}/api/metadata/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: resizedPayload.dataUrl,
          mimeType: resizedPayload.mimeType,
          filename: targetJob.filename,
          keywordStyle: 'descriptive',
          contributorNotes: '',
          customSystemPrompt: generatorSettings.customSystemPrompt,
          targetKeywordCount: maxTargetKeywords,
          model: generatorSettings.cloudModel || 'gemini-3.5-flash-lite',
          compactPrompt: false,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      setJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, progress: 85 } : j))
      );

      const rawMeta: StockMetadataResult = data.metadata;
      const ensuredKeywords = normalizeKeywordsToCount(
        rawMeta.keywords,
        maxTargetKeywords,
        {
          title: rawMeta.title,
          description: rawMeta.description,
          category: rawMeta.category,
          contentType: rawMeta.contentType,
        }
      );

      const normalizedRaw: StockMetadataResult = {
        ...rawMeta,
        keywords: ensuredKeywords,
      };

      // Cache ONLY real Gemini Vision full-image results
      if (generatorSettings.enableLocalMetadataCache) {
        setMetadataCache((prev) => ({
          ...prev,
          [targetJob.signature]: normalizedRaw,
        }));
      }

      const postProcessedMetadata = applyCategoryAndContentOverrides(
        applyGeneratorSettingsToMetadata(
          normalizedRaw,
          generatorSettings,
          targetJob.filename,
          existingEmbedded
        )
      );

      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'completed',
                progress: 100,
                baseMetadata: postProcessedMetadata,
                fromLocalCache: false,
                generationDurationMs: Date.now() - startedAt,
                modelUsed: data.modelUsed || generatorSettings.cloudModel,
              }
            : j
        )
      );
      return true;
    } catch {
      // Fallback only if all cloud vision models are unreachable; never cache fallback results
      const fallbackMetadata = applyCategoryAndContentOverrides(
        generateLocalHeuristicMetadata({
          filename: targetJob.filename,
          mimeType: targetJob.mimeType,
          width: targetJob.width,
          height: targetJob.height,
          contributorNotes: contextNotes,
          settings: generatorSettings,
          existingEmbedded,
          visualProfile,
        })
      );

      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'completed',
                progress: 100,
                baseMetadata: fallbackMetadata,
                fromLocalCache: false,
                generationDurationMs: Date.now() - startedAt,
                modelUsed: 'local-browser-fallback',
                error: undefined,
              }
            : j
        )
      );
      return true;
    }
  };

  // Concurrent Batch Queue Runner with Pause / Resume / Cancel support
  const runQueue = async (mode: 'pending' | 'selected' | 'failed' = 'pending') => {
    if (jobsRef.current.length === 0) {
      setUploadError('Please upload or load sample images first.');
      return;
    }

    setApiError(null);
    setUploadError(null);
    cancelRef.current = false;
    pauseRef.current = false;
    setIsBatchPaused(false);
    setIsBatchRunning(true);

    let forceFreshScan = mode === 'selected';

    if (mode === 'failed') {
      setJobs((prev) =>
        prev.map((j) => (j.status === 'failed' ? { ...j, status: 'pending', error: undefined } : j))
      );
      await new Promise((r) => setTimeout(r, 50));
    } else if (mode === 'selected') {
      const anySelected = jobsRef.current.some((j) => j.selected);
      setJobs((prev) =>
        prev.map((j) =>
          (anySelected ? j.selected : true)
            ? { ...j, status: 'pending', error: undefined }
            : j
        )
      );
      await new Promise((r) => setTimeout(r, 50));
    } else {
      const hasPending = jobsRef.current.some(
        (j) => j.status === 'pending' || j.status === 'failed'
      );
      if (!hasPending) {
        forceFreshScan = true;
        setJobs((prev) => prev.map((j) => ({ ...j, status: 'pending', error: undefined })));
        await new Promise((r) => setTimeout(r, 50));
      }
    }

    const getNextPendingJob = (): BatchImageJob | undefined => {
      return jobsRef.current.find((j) => j.status === 'pending');
    };

    const worker = async () => {
      while (!cancelRef.current) {
        while (pauseRef.current && !cancelRef.current) {
          await new Promise((r) => setTimeout(r, 200));
        }
        if (cancelRef.current) break;

        const nextJob = getNextPendingJob();
        if (!nextJob) break;

        nextJob.status = 'processing';
        await analyzeSingleJobById(nextJob.id, forceFreshScan);
      }
    };

    const workerCount = Math.max(1, Math.min(5, concurrency));
    const workers = Array.from({ length: workerCount }, () => worker());
    await Promise.all(workers);

    setIsBatchRunning(false);
    setIsBatchPaused(false);
    if (!cancelRef.current) {
      const done = jobsRef.current.filter((j) => j.status === 'completed').length;
      showToast(`Metadata generation finished (${done}/${jobsRef.current.length} completed).`);
    }
  };

  const handlePauseBatch = () => {
    pauseRef.current = true;
    setIsBatchPaused(true);
    showToast('Batch processing paused.');
  };

  const handleResumeBatch = () => {
    pauseRef.current = false;
    setIsBatchPaused(false);
    showToast('Resumed batch processing.');
  };

  const handleCancelBatch = () => {
    cancelRef.current = true;
    pauseRef.current = false;
    setIsBatchRunning(false);
    setIsBatchPaused(false);
    showToast('Cancelled remaining pending jobs. Completed metadata is preserved.');
  };

  const handleUpdateJobBaseMetadata = (jobId: string, updated: StockMetadataResult) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, status: 'completed', baseMetadata: updated } : j))
    );
  };

  const handleUpdateJobPlatformOverride = (
    jobId: string,
    platformId: PlatformId,
    override: Partial<PlatformAdaptedMetadata>
  ) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.id !== jobId) return j;
        const prevOverrides = j.platformOverrides || {};
        const prevPlatformOverride = prevOverrides[platformId] || {};
        return {
          ...j,
          platformOverrides: {
            ...prevOverrides,
            [platformId]: {
              ...prevPlatformOverride,
              ...override,
            },
          },
        };
      })
    );
  };

  const handleApplyBulkEdit = (op: BulkEditOperation) => {
    const hasSelectedCompleted = jobs.some((j) => j.selected && j.baseMetadata);
    let editedCount = 0;

    setJobs((prev) =>
      prev.map((job) => {
        if (!job.baseMetadata) return job;
        if (hasSelectedCompleted && !job.selected) return job;
        editedCount++;
        return {
          ...job,
          baseMetadata: applyBulkMetadataEdit(job.baseMetadata, op),
        };
      })
    );

    showToast(`Applied bulk metadata changes to ${editedCount} image(s).`);
  };

  const getCandidateExportJobs = (): BatchImageJob[] => {
    const completed = jobs.filter((j) => j.status === 'completed' && j.baseMetadata);
    const selectedCompleted = completed.filter((j) => j.selected);
    return selectedCompleted.length > 0 ? selectedCompleted : completed;
  };

  const mapJobsToExportRecords = (targetJobs: BatchImageJob[]): BatchExportRecord[] => {
    return targetJobs.map((j) => ({
      filename: j.filename,
      fileSize: j.fileSize,
      mimeType: j.mimeType,
      width: j.width,
      height: j.height,
      baseMetadata: j.baseMetadata!,
      platformOverrides: j.platformOverrides,
    }));
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPlatformCSV = (profile: PlatformProfile) => {
    const targetJobs = getCandidateExportJobs();
    const records = mapJobsToExportRecords(targetJobs);
    if (records.length === 0) {
      showToast('Generate metadata for at least 1 image before exporting CSV.');
      return;
    }

    const items = records.map((rec) => ({
      filename: rec.filename,
      adapted: resolveAdaptedMetadata(rec, profile),
    }));
    const csvContent = buildPlatformBatchCSV(items, profile);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const suffix = profile.verificationStatus === 'provisional' ? '-provisional' : '';
    downloadBlob(blob, `${profile.id}${suffix}-metadata-${records.length}-assets.csv`);
    showToast(`Exported ${profile.name} CSV for ${records.length} asset(s).`);
  };

  const handleExportAllPlatformsZip = () => {
    const targetJobs = getCandidateExportJobs();
    const records = mapJobsToExportRecords(targetJobs);
    if (records.length === 0) {
      showToast('Generate metadata for at least 1 image before exporting ZIP.');
      return;
    }
    const zipBytes = buildAllPlatformsZipBundle(records, effectiveProfiles);
    const blob = new Blob([zipBytes as BlobPart], { type: 'application/zip' });
    downloadBlob(
      blob,
      `universal-stock-metadata-${effectiveProfiles.length}-platforms-${records.length}-assets.zip`
    );
    showToast(
      `Exported ZIP archive containing ${effectiveProfiles.length} platform CSVs, Excel workbook, and JSON.`
    );
  };

  const handleExportSingleEmbeddedImage = (targetJob: BatchImageJob) => {
    if (!targetJob.baseMetadata) return;
    const adapted = resolveAdaptedMetadata(
      {
        filename: targetJob.filename,
        fileSize: targetJob.fileSize,
        mimeType: targetJob.mimeType,
        width: targetJob.width,
        height: targetJob.height,
        baseMetadata: targetJob.baseMetadata,
        platformOverrides: targetJob.platformOverrides,
      },
      activeProfile
    );
    const rawBytes = dataUrlToUint8Array(targetJob.dataUrl);
    const xmpInput = {
      title: adapted.title,
      description: adapted.description,
      keywords: adapted.keywords,
      category: adapted.category,
      aiGenerated: adapted.aiDisclosureRequired,
      aiPrompt: adapted.aiPrompt,
    };
    const embedResult = embedXmpMetadataInImage(rawBytes, targetJob.mimeType, xmpInput);
    if (embedResult.embedded) {
      const blob = new Blob([embedResult.bytes as BlobPart], { type: targetJob.mimeType });
      downloadBlob(blob, `seo-xmp-${targetJob.filename}`);
      showToast(
        `Downloaded "${targetJob.filename}" with embedded EXIF/IPTC/XMP Title, Description & ${adapted.keywords.length} Keywords.`
      );
    } else {
      const xmpXml = buildXmpPacket(xmpInput);
      const blob = new Blob([xmpXml], { type: 'application/rdf+xml;charset=utf-8;' });
      downloadBlob(blob, `${targetJob.filename.replace(/\.[^/.]+$/, '')}.xmp`);
      showToast(`Exported Adobe XMP sidecar metadata file for "${targetJob.filename}".`);
    }
  };

  const completedJobsCount = jobs.filter((j) => j.status === 'completed' && j.baseMetadata).length;
  const failedJobsCount = jobs.filter((j) => j.status === 'failed').length;
  const pendingJobsCount = jobs.filter(
    (j) => j.status === 'pending' || j.status === 'processing'
  ).length;
  const selectedCompletedCount = jobs.filter(
    (j) => j.selected && j.status === 'completed' && j.baseMetadata
  ).length;
  const allSelected = jobs.length > 0 && jobs.every((j) => j.selected);

  const isLight = theme === 'light';
  const appBg = isLight
    ? 'bg-slate-50 text-slate-900'
    : 'bg-[#06090F] text-slate-100';
  const topNavBg = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-[#080D17] border-[#1A2333] text-slate-100';
  const workspaceCardBg = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-[#0B101B] border-[#1B263B] text-slate-100';

  const handleDownloadDesktopBundle = () => {
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const zipBytes = buildDesktopLauncherZipBundle(appOrigin);
    const blob = new Blob([zipBytes as BlobPart], { type: 'application/zip' });
    downloadBlob(blob, 'Adobe-Stock-Metadata-Studio-Desktop-App.zip');
    showToast(
      'Downloaded Desktop App Package (.zip) with Windows .bat, macOS/Linux .command launcher, and Electron wrapper.'
    );
  };

  // Global Desktop Keyboard Shortcuts & Electron Native Menu Event Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && !isInputFocused) {
        const key = e.key.toLowerCase();
        if (key === 'o' && e.shiftKey) {
          e.preventDefault();
          folderInputRef.current?.click();
        } else if (key === 'o' && !e.shiftKey) {
          e.preventDefault();
          fileInputRef.current?.click();
        } else if (key === 'g' && !e.shiftKey) {
          e.preventDefault();
          runQueue('pending');
        } else if (key === 'e' && e.shiftKey) {
          e.preventDefault();
          handleExportAllPlatformsZip();
        } else if (key === 'e' && !e.shiftKey) {
          e.preventDefault();
          handleExportPlatformCSV(activeProfile);
        }
      }
    };

    const onOpenFiles = () => fileInputRef.current?.click();
    const onOpenFolder = () => folderInputRef.current?.click();
    const onGenerate = () => runQueue('pending');
    const onExportCsv = () => handleExportPlatformCSV(activeProfile);
    const onExportZip = () => handleExportAllPlatformsZip();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('desktop:open-files', onOpenFiles);
    window.addEventListener('desktop:open-folder', onOpenFolder);
    window.addEventListener('desktop:generate', onGenerate);
    window.addEventListener('desktop:export-csv', onExportCsv);
    window.addEventListener('desktop:export-zip', onExportZip);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('desktop:open-files', onOpenFiles);
      window.removeEventListener('desktop:open-folder', onOpenFolder);
      window.removeEventListener('desktop:generate', onGenerate);
      window.removeEventListener('desktop:export-csv', onExportCsv);
      window.removeEventListener('desktop:export-zip', onExportZip);
    };
  });

  return (
    <div data-theme={theme} className={`min-h-screen flex flex-col ${appBg}`}>
      {/* Hidden File Input for Drag & Drop and Upload Buttons */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,.svg,.avif,.gif,.bmp,.tif,.tiff,.mp4,.webm,.mov,image/*,video/*"
        onChange={(e) => {
          const selectedFiles = Array.from(e.target.files || []);
          if (selectedFiles.length > 0) handleFilesSelect(selectedFiles);
          e.target.value = '';
        }}
        className="sr-only"
        aria-label="Upload stock image files"
      />

      {/* Hidden Folder Input for Desktop Folder Batch Import */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => {
          const folderFiles = Array.from(e.target.files || []);
          if (folderFiles.length > 0) handleFilesSelect(folderFiles);
          e.target.value = '';
        }}
        className="sr-only"
        aria-label="Import desktop image folder"
      />

      {/* 1. DESKTOP APPLICATION TITLEBAR & MENU BAR */}
      <header
        className={`h-11 border-b px-3 sm:px-4 sticky top-0 z-40 flex items-center justify-between gap-2 ${topNavBg}`}
      >
        {/* Left: Mobile Sidebar Toggle + Logo + App Name + Desktop Menu Actions */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            aria-label="Open Configuration Sidebar"
            className="lg:hidden p-1.5 rounded bg-[#0D1422] border border-[#1E2A3D] text-slate-300 hover:text-white cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-2 min-w-0 text-left">
            <div className="w-6 h-6 rounded bg-[#0284C7] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
              AS
            </div>
            <span className="text-xs sm:text-sm font-bold tracking-tight truncate">
              Adobe Stock Metadata Studio
            </span>
            <span className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-950/80 border border-sky-700/60 text-sky-300 font-mono text-[10px]">
              <Monitor className="w-2.5 h-2.5" />
              <span>DESKTOP</span>
            </span>
          </div>

          {/* Desktop Quick File Menu Actions */}
          <div className="hidden xl:flex items-center gap-1 pl-2 border-l border-[#1E2A3D]">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Open Images (Ctrl+O)"
              className="px-2 py-1 rounded hover:bg-[#162238] text-[11px] text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3 h-3 text-sky-400" />
              <span>Open Files</span>
              <kbd className="text-[9px] font-mono text-slate-500">Ctrl+O</kbd>
            </button>

            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              title="Import Local Folder (Ctrl+Shift+O)"
              className="px-2 py-1 rounded hover:bg-[#162238] text-[11px] text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <FolderOpen className="w-3 h-3 text-amber-400" />
              <span>Import Folder</span>
              <kbd className="text-[9px] font-mono text-slate-500">Ctrl+Shift+O</kbd>
            </button>
          </div>
        </div>

        {/* Right: Metadata Generator, Install/Download Desktop App & Theme Toggle */}
        <nav
          aria-label="Top Studio Navigation"
          className="flex items-center gap-1.5 overflow-x-auto"
        >
          <span className="px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 bg-[#0284C7] text-white">
            <Sparkles className="w-3 h-3" />
            <span>Metadata Generator</span>
          </span>

          <button
            type="button"
            data-testid="open-github-host-modal-btn"
            onClick={() => setIsDesktopModalOpen(true)}
            title="Push project to GitHub & auto-host on GitHub Pages"
            className="px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white shadow-2xs cursor-pointer"
          >
            <Globe className="w-3 h-3" />
            <span>GitHub Host</span>
          </button>

          <button
            type="button"
            data-testid="open-desktop-app-modal-btn"
            onClick={() => setIsDesktopModalOpen(true)}
            title="Install or download standalone Desktop Application for Windows, macOS, and Linux"
            className="px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs cursor-pointer"
          >
            <Monitor className="w-3 h-3" />
            <span>{isInstalled ? 'Desktop App Active' : 'Get Desktop App'}</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            className="p-1.5 rounded bg-[#0D1422] hover:bg-[#162238] border border-[#1E2A3D] text-slate-300 hover:text-white cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </nav>
      </header>

      {/* 2. BODY: LEFT FIXED CONFIGURATION SIDEBAR + MAIN CONTENT AREA */}
      <div className="flex-1 flex min-w-0">
        <SidebarNav
          generatorSettings={generatorSettings}
          defaultCategory={defaultCategory}
          defaultContentType={defaultContentType}
          concurrency={concurrency}
          cachedMetadataCount={Object.keys(metadataCache).length}
          isLight={isLight}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onChangeGeneratorSettings={setGeneratorSettings}
          onChangeDefaultCategory={setDefaultCategory}
          onChangeDefaultContentType={setDefaultContentType}
          onChangeConcurrency={setConcurrency}
          onClearMetadataCache={() => {
            setMetadataCache({});
            localStorage.removeItem(LOCAL_METADATA_CACHE_KEY);
            showToast('Cleared local metadata cache.');
          }}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onResetDefaults={() => {
            setDefaultCategory('Auto');
            setDefaultContentType('Auto');
            setConcurrency(2);
            showToast('Reset sidebar configuration to default settings.');
          }}
        />

        {/* MAIN CONTENT AREA */}
        <main
          id="workspace"
          className="flex-1 min-w-0 px-3 sm:px-6 py-5 max-w-[1320px] mx-auto w-full"
        >
          {/* Status Toast or API Error Banner */}
          {apiError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded border border-rose-800 bg-rose-950/70 text-rose-200 text-xs flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-rose-100">Image Analysis Notice: </span>
                  <span>{apiError}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApiError(null)}
                className="text-xs text-rose-300 hover:text-white underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded border border-amber-800 bg-amber-950/70 text-amber-200 text-xs flex items-start justify-between gap-3"
            >
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="text-xs text-amber-300 hover:text-white underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {statusMessage && !apiError && (
            <div
              role="status"
              className="mb-4 px-3.5 py-2.5 rounded border border-sky-800/70 bg-sky-950/50 text-sky-200 text-xs flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* WORKSPACE: AI STOCK METADATA GENERATOR */}
          <div className="flex flex-col gap-4">
            {/* Main Heading */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                  AI Stock Metadata Generator
                </h1>
                <p className="text-[11px] text-slate-400">
                  Generate SEO titles, descriptions, and ordered keywords across 19 stock marketplaces
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfigTargetPlatformId(activeProfile.id);
                    setIsProfileModalOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded bg-[#0D1422] hover:bg-[#162238] border border-[#1E2A3D] text-[11px] font-medium text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5 text-slate-400" />
                  <span>Platform Rules ({activeProfile.shortName})</span>
                </button>
              </div>
            </div>

            {/* UPLOAD WORKSPACE CARD (19 Marketplace Selector Buttons + Bordered Drag & Drop Box) */}
            <section
              aria-label="Upload Workspace and Marketplace Selector"
              className={`rounded-md border p-4 flex flex-col gap-3.5 ${workspaceCardBg}`}
            >
              {/* Top Row: Upload Workspace Title + Active Platform Preview Dropdown + Preset Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-200">Upload Workspace</span>
                  <span className="px-2 py-0.5 rounded bg-[#11192A] border border-[#1E2A3D] text-[10px] font-mono text-sky-400">
                    {selectedPlatformIds.length} / 19 Platforms Active
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-400">Card Rule Preview:</span>
                  <select
                    aria-label="Active Marketplace Rule Preview"
                    value={activeProfile.id}
                    onChange={(e) => {
                      const nextId = e.target.value as PlatformId;
                      setActivePlatformTab(nextId);
                      if (!selectedPlatformIds.includes(nextId)) {
                        setSelectedPlatformIds((prev) => [...prev, nextId]);
                      }
                    }}
                    className="rounded border border-[#1E2A3D] bg-[#070B13] text-sky-300 font-semibold px-2 py-1 text-[11px]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.keywordRules.maxCount} kw · {p.titleRules.maxLength}c)
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setSelectedPlatformIds(profiles.map((p) => p.id))}
                    className="px-2 py-1 rounded bg-[#0D1422] hover:bg-[#162238] border border-[#1E2A3D] text-[10px] font-medium text-slate-300 cursor-pointer"
                  >
                    All 19
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlatformIds(['universal']);
                      setActivePlatformTab('universal');
                    }}
                    className="px-2 py-1 rounded bg-[#0D1422] hover:bg-[#162238] border border-[#1E2A3D] text-[10px] font-medium text-slate-300 cursor-pointer"
                  >
                    General / Universal
                  </button>
                </div>
              </div>

              {/* 19 Marketplace Selector Pill Buttons */}
              <div
                role="group"
                aria-label="Select Target Stock Marketplaces"
                className="flex flex-wrap items-center gap-1.5"
              >
                {profiles.map((profile) => {
                  const isSelected = selectedPlatformIds.includes(profile.id);
                  const isActiveTab = activeProfile.id === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => {
                        setActivePlatformTab(profile.id);
                        setSelectedPlatformIds((prev) => {
                          if (prev.includes(profile.id)) {
                            if (prev.length === 1) return prev;
                            if (isActiveTab) {
                              return prev.filter((id) => id !== profile.id);
                            }
                            return prev;
                          }
                          return [...prev, profile.id];
                        });
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? isActiveTab
                            ? 'bg-[#0284C7] border-[#38BDF8] text-white font-semibold shadow-2xs'
                            : 'bg-[#0284C7]/25 border-[#0284C7]/70 text-sky-200'
                          : 'bg-[#070B13] border-[#1A2333] text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <span>{profile.shortName}</span>
                    </button>
                  );
                })}
              </div>

              {/* Large Bordered Drag-and-Drop Upload Panel (#dropZone) */}
              <div
                id="dropZone"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  const droppedFiles = Array.from(e.dataTransfer.files || []);
                  if (droppedFiles.length > 0) handleFilesSelect(droppedFiles);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-md border-2 border-dashed p-6 sm:p-8 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-2.5 ${
                  isDragOver
                    ? 'border-[#0EA5E9] bg-[#0284C7]/10'
                    : isLight
                    ? 'border-slate-300 bg-slate-50 hover:border-sky-500'
                    : 'border-[#1E2D45] bg-[#070B13]/90 hover:border-[#0284C7]'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-[#0284C7]/15 border border-[#0284C7]/40 text-[#0EA5E9] flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>

                <div>
                  <div className="text-xs sm:text-sm font-semibold">
                    Drop your files here, or{' '}
                    <span className="text-[#0EA5E9] underline">click to browse</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Supports bulk upload (10, 50, 100+ files). Each image gets its own metadata editor card below.
                  </p>
                </div>

                {/* Supported Formats Pills */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {['JPG', 'PNG', 'WEBP', 'SVG', 'TIFF', 'AVIF', 'MP4', 'WEBM', 'MOV'].map(
                    (fmt) => (
                      <span
                        key={fmt}
                        className="px-2 py-0.5 rounded bg-[#0D1422] border border-[#1E2A3D] text-[10px] font-mono text-slate-300"
                      >
                        {fmt}
                      </span>
                    )
                  )}
                </div>

                {/* Action Buttons inside DropZone */}
                <div
                  className="flex flex-wrap items-center justify-center gap-2 pt-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Images</span>
                  </button>

                  <button
                    type="button"
                    data-testid="import-desktop-folder-btn"
                    onClick={() => folderInputRef.current?.click()}
                    className="px-3 py-1.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Import Folder</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadSampleBatch}
                    className="px-3 py-1.5 rounded bg-[#11192A] hover:bg-[#18233A] border border-[#24324D] text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>+ Load Sample Batch (3 Images)</span>
                  </button>

                  {SAMPLE_STOCK_ASSETS.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => handleLoadSampleAsset(sample)}
                      className="px-2.5 py-1 rounded bg-[#0B101B] hover:bg-[#152036] border border-[#1B263B] text-[11px] text-slate-300 cursor-pointer"
                    >
                      + {sample.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* COMPACT HORIZONTAL BULK ACTION BAR */}
            <section
              aria-label="Bulk Action Bar"
              className={`rounded-md border px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${workspaceCardBg}`}
            >
              {/* Left Status Counters & Select All */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setJobs((prev) => prev.map((j) => ({ ...j, selected: !allSelected })))
                  }
                  disabled={jobs.length === 0}
                  className="px-2 py-1 rounded bg-[#0D1422] hover:bg-[#162238] border border-[#1E2A3D] text-[11px] font-medium text-slate-300 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-sky-400" />
                  <span>{allSelected ? 'Deselect All' : 'Select All'}</span>
                </button>

                <span className="px-2 py-0.5 rounded bg-[#070B13] border border-[#1A2333] font-mono text-[11px] text-slate-200 font-semibold">
                  FILES: {jobs.length}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-800/60 font-mono text-[11px] text-emerald-300">
                  Done: {completedJobsCount}
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-950/70 border border-rose-800/60 font-mono text-[11px] text-rose-300">
                  Failed: {failedJobsCount}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-800/60 font-mono text-[11px] text-amber-300">
                  Pending: {pendingJobsCount}
                </span>

                {/* Active Queue Controls when running */}
                {isBatchRunning && (
                  <div className="inline-flex items-center gap-1.5 pl-1">
                    {!isBatchPaused ? (
                      <button
                        type="button"
                        onClick={handlePauseBatch}
                        className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pause className="w-3 h-3" />
                        <span>Pause</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResumeBatch}
                        className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Resume</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCancelBatch}
                      className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>Cancel</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Right Bulk Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    cancelRef.current = true;
                    setIsBatchRunning(false);
                    setJobs([]);
                    setActiveJobId(null);
                  }}
                  disabled={jobs.length === 0}
                  className="px-2.5 py-1.5 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-800/70 text-rose-200 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>

                {completedJobsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsBulkEditOpen(true)}
                    className="px-2.5 py-1.5 rounded bg-[#0D1422] hover:bg-[#162238] border border-[#1E2A3D] text-slate-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                    <span>Bulk Edit</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => runQueue('selected')}
                  disabled={jobs.length === 0 || isBatchRunning}
                  className="px-2.5 py-1.5 rounded bg-[#0D1422] hover:bg-[#162238] border border-[#1E2A3D] text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  <span>Regenerate Selected</span>
                </button>

                <button
                  type="button"
                  data-testid="bulk-generate-metadata-btn"
                  onClick={() => runQueue('pending')}
                  disabled={jobs.length === 0 || isBatchRunning}
                  className="px-3.5 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isBatchRunning ? 'Generating...' : 'Generate Metadata'}</span>
                </button>

                <button
                  type="button"
                  data-testid="export-csv-btn"
                  onClick={() => handleExportPlatformCSV(activeProfile)}
                  disabled={completedJobsCount === 0}
                  className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  data-testid="export-zip-btn"
                  onClick={handleExportAllPlatformsZip}
                  disabled={completedJobsCount === 0}
                  className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <FileArchive className="w-3.5 h-3.5" />
                  <span>Export ZIP</span>
                </button>
              </div>
            </section>

            {/* VERTICALLY STACKED HORIZONTAL IMAGE RESULT CARDS */}
            {jobs.length > 0 ? (
              <section
                aria-label="Uploaded Image Metadata Cards"
                className="flex flex-col gap-3"
              >
                {jobs.map((job, idx) => {
                  const adapted = job.baseMetadata
                    ? resolveAdaptedMetadata(
                        {
                          filename: job.filename,
                          fileSize: job.fileSize,
                          mimeType: job.mimeType,
                          width: job.width,
                          height: job.height,
                          baseMetadata: job.baseMetadata,
                          platformOverrides: job.platformOverrides,
                        },
                        activeProfile
                      )
                    : null;

                  return (
                    <ImageResultCard
                      key={job.id}
                      job={job}
                      index={idx}
                      activeProfile={activeProfile}
                      adaptedMetadata={adapted}
                      isLight={isLight}
                      onToggleSelect={(id) =>
                        setJobs((prev) =>
                          prev.map((j) =>
                            j.id === id ? { ...j, selected: !j.selected } : j
                          )
                        )
                      }
                      onRemoveJob={(id) =>
                        setJobs((prev) => {
                          const next = prev.filter((j) => j.id !== id);
                          if (activeJobId === id) {
                            setActiveJobId(next[0]?.id || null);
                          }
                          return next;
                        })
                      }
                      onRegenerateJob={(id) => analyzeSingleJobById(id, true)}
                      onUpdateJobBaseMetadata={handleUpdateJobBaseMetadata}
                      onUpdateJobPlatformOverride={handleUpdateJobPlatformOverride}
                      onExportSingleEmbeddedImage={handleExportSingleEmbeddedImage}
                    />
                  );
                })}
              </section>
            ) : (
              <div
                className={`rounded-md border p-8 text-center flex flex-col items-center justify-center gap-2 ${workspaceCardBg}`}
              >
                <p className="text-xs font-semibold text-slate-300">
                  No images uploaded yet
                </p>
                <p className="text-[11px] text-slate-400 max-w-md">
                  Drag and drop images into the upload panel above or click &ldquo;+ Load Sample Batch (3 Images)&rdquo; to generate SEO titles, descriptions, and ordered keywords.
                </p>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Bottom Desktop Status Bar */}
      <DesktopStatusBar
        filesCount={jobs.length}
        completedCount={completedJobsCount}
        pendingCount={pendingJobsCount}
        activeModel={generatorSettings.cloudModel}
        activePlatformName={activeProfile.name}
        isLight={isLight}
        onOpenDesktopModal={() => setIsDesktopModalOpen(true)}
      />

      {/* Desktop App Setup & Shortcuts Modal */}
      <DesktopAppModal
        isOpen={isDesktopModalOpen}
        onClose={() => setIsDesktopModalOpen(false)}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstallPWA={installPWA}
        onDownloadDesktopBundle={handleDownloadDesktopBundle}
      />

      {/* Platform Rules Configuration Modal */}
      <PlatformProfileModal
        isOpen={isProfileModalOpen}
        profiles={profiles}
        initialPlatformId={configTargetPlatformId}
        onClose={() => setIsProfileModalOpen(false)}
        onSaveProfile={(updatedProfile) => {
          setProfiles((prev) =>
            prev.map((p) => (p.id === updatedProfile.id ? updatedProfile : p))
          );
          showToast(`Updated metadata rules for ${updatedProfile.name}.`);
        }}
        onResetAllProfiles={() => {
          setProfiles(DEFAULT_PLATFORM_PROFILES);
          setIsProfileModalOpen(false);
          showToast('Reset all 19 platform metadata profiles to default rules.');
        }}
      />

      {/* Bulk Metadata Editor Modal */}
      <BulkEditModal
        isOpen={isBulkEditOpen}
        targetCount={selectedCompletedCount > 0 ? selectedCompletedCount : completedJobsCount}
        onClose={() => setIsBulkEditOpen(false)}
        onApplyBulkEdit={handleApplyBulkEdit}
      />
    </div>
  );
}
