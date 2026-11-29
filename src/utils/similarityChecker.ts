import { ContentType, StockMetadataResult } from './metadataUtils';

export type SimilaritySearchMode =
  | 'exact-duplicate'
  | 'visually-similar'
  | 'composition-subject'
  | 'keyword-based';

export type ReverseSearchCapability =
  | 'official-visual-ui-and-api'
  | 'official-visual-ui-manual'
  | 'keyword-search-only';

export type MarketplaceSearchStatus =
  | 'not-run'
  | 'manual-ready'
  | 'manual-opened'
  | 'api-completed'
  | 'api-unconfigured'
  | 'api-error';

export type SimilarityReviewStatus =
  | 'LOW SIMILARITY'
  | 'POSSIBLY SIMILAR'
  | 'HIGH SIMILARITY';

export type ContributorSimilarityDecision = 'Keep' | 'Review' | 'Exclude';

export type SimilarityDetectionCategory =
  | 'exact-duplicate'
  | 'near-duplicate'
  | 'similar-composition'
  | 'similar-subject'
  | 'repeated-ai-concept'
  | 'variation-color-crop-rotation-filter';

export const SIMILARITY_DETECTION_CATEGORY_LABELS: Record<
  SimilarityDetectionCategory,
  string
> = {
  'exact-duplicate': 'Exact Duplicate',
  'near-duplicate': 'Near Duplicate',
  'variation-color-crop-rotation-filter':
    'Minor Color, Crop, Rotation or Filter Variation',
  'repeated-ai-concept': 'Repeated AI-Generated Concept',
  'similar-composition': 'Similar Composition',
  'similar-subject': 'Similar Subject',
};

export interface ImageSimilarityFingerprint {
  /** 8x8 RGB normalized vector (192 values in 0..1) */
  rgbVector: number[];
  /** 8x8 zero-mean unit-variance luminance vector (64 values) - exposure/tint/filter invariant */
  lumaVector: number[];
  /** Horizontally mirrored 8x8 normalized luminance vector (64 values) */
  flippedLumaVector: number[];
  /** 90-degree clockwise rotated 8x8 normalized luminance vector (64 values) */
  rot90LumaVector: number[];
  /** 180-degree rotated 8x8 normalized luminance vector (64 values) */
  rot180LumaVector: number[];
  /** Inner 70% center-crop 8x8 normalized luminance vector (64 values) */
  centerCropLumaVector: number[];
  /** 12-bin normalized RGB color histogram */
  colorHistogram: number[];
}

export interface SavedLibraryImageRecord {
  id: string;
  signature: string;
  filename: string;
  thumbnailDataUrl: string;
  width?: number;
  height?: number;
  savedAt: string;
  title: string;
  description: string;
  keywords: string[];
  category: string;
  contentType: ContentType;
  isLikelyGenerativeAI: boolean;
  fingerprint: ImageSimilarityFingerprint;
}

export interface SimilarityMarketplaceSource {
  id: string;
  name: string;
  shortName: string;
  group: 'core-stock' | 'extended-stock' | 'web-discovery';
  capability: ReverseSearchCapability;
  capabilityLabel: string;
  visualSearchHomeUrl: string;
  searchUrlTemplate: string; // uses {query} placeholder
  workflowInstructions: string;
  apiEnvVarName?: string;
  privacyNote: string;
}

export interface DirectSimilarImageMatch {
  id: string;
  title: string;
  thumbnailUrl: string;
  sourceMarketplaceId: string;
  sourceMarketplaceName: string;
  originalUrl: string;
  resultOrigin: 'direct-api' | 'local-batch' | 'local-saved-library';
  /** Populated ONLY when calculated by a real comparison method */
  similarityScore?: number;
  calculationMethod?: string;
  similarityInfo?: string;
  warningReason: string;
  detectionCategories: SimilarityDetectionCategory[];
  reviewSeverity: SimilarityReviewStatus;
  dimensions?: string;
}

export interface MarketplaceSearchSessionRecord {
  sourceId: string;
  status: MarketplaceSearchStatus;
  lastMode: SimilaritySearchMode;
  queryUsed: string;
  searchUrl: string;
  visualUploadUrl: string;
  statusDetail: string;
  directMatches: DirectSimilarImageMatch[];
  openedAt?: string;
}

export const SIMILARITY_SEARCH_MODES: {
  id: SimilaritySearchMode;
  label: string;
  shortLabel: string;
  description: string;
  recommendedAction: string;
}[] = [
  {
    id: 'exact-duplicate',
    label: 'Exact or Near-Duplicate Search',
    shortLabel: 'Exact / Near-Duplicate',
    description:
      'Detects identical uploads, near-duplicates, or minor crop/color/rotation/filter variations across your local library, current batch, and official reverse-image portals.',
    recommendedAction:
      'Use official Reverse Image Upload (Adobe Stock Camera Icon, Shutterstock Search by Image, TinEye, or Google Lens) + Local Library & Batch Fingerprint check.',
  },
  {
    id: 'visually-similar',
    label: 'Visually Similar Image Search',
    shortLabel: 'Visually Similar',
    description:
      'Searches for existing stock assets sharing similar visual aesthetics, lighting, color palette, and primary subject to prevent Adobe Stock "Similar Content" rejections.',
    recommendedAction:
      'Combines primary visual subject with aesthetic & lighting attributes, or use Adobe Stock / Shutterstock Visual Search.',
  },
  {
    id: 'composition-subject',
    label: 'Similar Composition & Subject Search',
    shortLabel: 'Composition & Subject',
    description:
      'Focuses on subject arrangement, camera angle, framing, and repeated AI concepts to evaluate oversupply or collection redundancy before submission.',
    recommendedAction:
      'Searches subject + composition traits (framing, viewpoint, copy space, orientation) on target marketplaces.',
  },
  {
    id: 'keyword-based',
    label: 'Keyword-Based Similar Content Search',
    shortLabel: 'Keyword-Based',
    description:
      'Uses top ordered stock keywords (#1–#7) to inspect competing stock content ranking for the same search tags.',
    recommendedAction:
      'Directly opens marketplace search results using your highest-priority ordered keywords.',
  },
];

export const SIMILARITY_MARKETPLACE_SOURCES: SimilarityMarketplaceSource[] = [
  {
    id: 'adobe-stock',
    name: 'Adobe Stock',
    shortName: 'Adobe Stock',
    group: 'core-stock',
    capability: 'official-visual-ui-and-api',
    capabilityLabel: 'Official Visual Search UI + Authorized API',
    visualSearchHomeUrl: 'https://stock.adobe.com/',
    searchUrlTemplate: 'https://stock.adobe.com/search?k={query}',
    workflowInstructions:
      'Official Reverse Image Workflow: Click "Open Official Visual Search", click the Camera icon in the Adobe Stock search bar ("Find Similar"), and drag or upload your image file to check for visually similar assets already in Adobe Stock’s collection.',
    apiEnvVarName: 'ADOBE_STOCK_API_KEY',
    privacyNote:
      'Manual search opens stock.adobe.com in a new tab without uploading your image automatically. Direct API search runs only when ADOBE_STOCK_API_KEY is configured.',
  },
  {
    id: 'shutterstock',
    name: 'Shutterstock',
    shortName: 'Shutterstock',
    group: 'core-stock',
    capability: 'official-visual-ui-and-api',
    capabilityLabel: 'Official Reverse Search UI + Authorized API',
    visualSearchHomeUrl: 'https://www.shutterstock.com/images',
    searchUrlTemplate: 'https://www.shutterstock.com/search/{query_slug}?kw={query}',
    workflowInstructions:
      'Official Reverse Image Workflow: Open Shutterstock Images, click the "Search by image" camera button in the search bar, and upload your image to inspect visually similar Shutterstock catalog assets.',
    apiEnvVarName: 'SHUTTERSTOCK_API_TOKEN',
    privacyNote:
      'Direct API search runs only if an authorized SHUTTERSTOCK_API_TOKEN is configured and you explicitly click Run API Check. Manual search opens in a new browser tab.',
  },
  {
    id: 'freepik',
    name: 'Freepik',
    shortName: 'Freepik',
    group: 'core-stock',
    capability: 'keyword-search-only',
    capabilityLabel: 'Manual Keyword & Subject Search (No Public Reverse-Image API)',
    visualSearchHomeUrl: 'https://www.freepik.com/',
    searchUrlTemplate: 'https://www.freepik.com/search?format=search&query={query}',
    workflowInstructions:
      'Manual Search Instructions: Freepik does not offer a public reverse-image API. Click "Open Source Search Page" to inspect competing Freepik photos, vectors, and AI illustrations using your image subject and composition tags.',
    privacyNote: 'Manual search link only — only the text search query is passed in the URL.',
  },
  {
    id: 'vecteezy',
    name: 'Vecteezy',
    shortName: 'Vecteezy',
    group: 'core-stock',
    capability: 'keyword-search-only',
    capabilityLabel: 'Manual Keyword & Subject Search (No Public Reverse-Image API)',
    visualSearchHomeUrl: 'https://www.vecteezy.com/',
    searchUrlTemplate: 'https://www.vecteezy.com/free-photos/{query_slug}?q={query}',
    workflowInstructions:
      'Manual Search Instructions: Vecteezy does not provide a public reverse-image API. Open the pre-filled Vecteezy search page to review similar subject and composition submissions.',
    privacyNote: 'Manual search link only — only the text search query is passed in the URL.',
  },
  {
    id: '123rf',
    name: '123RF',
    shortName: '123RF',
    group: 'core-stock',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Official Reverse Search UI (Manual Image Upload)',
    visualSearchHomeUrl: 'https://www.123rf.com/',
    searchUrlTemplate: 'https://www.123rf.com/stock-photo/{query_underscore}.html?q={query}',
    workflowInstructions:
      'Manual Reverse Search Instructions: Open 123RF and click the Camera icon inside the search bar to upload your image for 123RF visual reverse search, or use the pre-filled keyword/composition search link.',
    privacyNote:
      'Your image is never uploaded automatically. Upload manually via 123RF’s camera icon if desired.',
  },
  {
    id: 'depositphotos',
    name: 'Depositphotos',
    shortName: 'Depositphotos',
    group: 'core-stock',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Official Reverse Search UI (Manual Image Upload)',
    visualSearchHomeUrl: 'https://depositphotos.com/',
    searchUrlTemplate: 'https://depositphotos.com/stock-photos/{query_slug}.html?q={query}',
    workflowInstructions:
      'Manual Reverse Search Instructions: Open Depositphotos and click the "Search by image" camera icon in the search input to upload your image manually, or use the direct subject/keyword search link.',
    privacyNote:
      'No automatic external image upload occurs. You control whether to upload on Depositphotos.',
  },
  {
    id: 'dreamstime',
    name: 'Dreamstime',
    shortName: 'Dreamstime',
    group: 'core-stock',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Official Reverse Search UI (Manual Image Upload)',
    visualSearchHomeUrl: 'https://www.dreamstime.com/',
    searchUrlTemplate: 'https://www.dreamstime.com/photos-images/{query_slug}.html',
    workflowInstructions:
      'Manual Reverse Search Instructions: Open Dreamstime and click the camera icon in the search bar ("Search by image") to test visual similarity, or open the pre-filled keyword/subject search URL.',
    privacyNote: 'No automatic external image upload occurs.',
  },
  {
    id: 'istock',
    name: 'iStock',
    shortName: 'iStock',
    group: 'core-stock',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Official Reverse Search UI (Manual Image Upload)',
    visualSearchHomeUrl: 'https://www.istockphoto.com/',
    searchUrlTemplate: 'https://www.istockphoto.com/search/2/image?phrase={query}',
    workflowInstructions:
      'Manual Reverse Search Instructions: Open iStock and click "Search by image or video" (camera icon) in the search bar to upload your file for visual matching, or launch the phrase search link.',
    privacyNote: 'No automatic external image upload occurs.',
  },
  {
    id: 'getty-images',
    name: 'Getty Images',
    shortName: 'Getty Images',
    group: 'core-stock',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Official Reverse Search UI (Manual Image Upload)',
    visualSearchHomeUrl: 'https://www.gettyimages.com/',
    searchUrlTemplate: 'https://www.gettyimages.com/search/2/image?phrase={query}',
    workflowInstructions:
      'Manual Reverse Search Instructions: Open Getty Images and click the camera icon ("Search by image or video") in the search bar to upload your local file, or inspect the phrase search page.',
    privacyNote: 'No automatic external image upload occurs.',
  },
  {
    id: 'alamy',
    name: 'Alamy',
    shortName: 'Alamy',
    group: 'core-stock',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Manual Visual & Keyword Search UI',
    visualSearchHomeUrl: 'https://www.alamy.com/',
    searchUrlTemplate: 'https://www.alamy.com/stock-photo/{query_slug}.html',
    workflowInstructions:
      'Manual Search Instructions: Open Alamy search to inspect similar editorial or commercial photography using the generated subject/composition query or Alamy image search bar.',
    privacyNote: 'Only the search query URL is opened in your browser.',
  },
  // Extended stock sources
  {
    id: 'pond5',
    name: 'Pond5',
    shortName: 'Pond5',
    group: 'extended-stock',
    capability: 'keyword-search-only',
    capabilityLabel: 'Manual Keyword & Subject Search',
    visualSearchHomeUrl: 'https://www.pond5.com/',
    searchUrlTemplate: 'https://www.pond5.com/search?kw={query}',
    workflowInstructions: 'Manual Search: Opens Pond5 marketplace search with your image subject and keywords.',
    privacyNote: 'Only the text query is included in the opened search URL.',
  },
  {
    id: 'envato',
    name: 'Envato Elements',
    shortName: 'Envato',
    group: 'extended-stock',
    capability: 'keyword-search-only',
    capabilityLabel: 'Manual Keyword & Subject Search',
    visualSearchHomeUrl: 'https://elements.envato.com/photos',
    searchUrlTemplate: 'https://elements.envato.com/photos/{query_slug}',
    workflowInstructions: 'Manual Search: Opens Envato Elements photo catalog search for the generated query.',
    privacyNote: 'Only the text query is included in the opened search URL.',
  },
  {
    id: 'zedge',
    name: 'Zedge Wallpapers',
    shortName: 'Zedge',
    group: 'extended-stock',
    capability: 'keyword-search-only',
    capabilityLabel: 'Manual Wallpaper Tag Search',
    visualSearchHomeUrl: 'https://www.zedge.net/wallpapers',
    searchUrlTemplate: 'https://www.zedge.net/find/{query}',
    workflowInstructions: 'Manual Search: Searches Zedge mobile wallpapers for similar tags and themes.',
    privacyNote: 'Only the text query is included in the opened search URL.',
  },
  {
    id: 'canva',
    name: 'Canva Library',
    shortName: 'Canva',
    group: 'extended-stock',
    capability: 'keyword-search-only',
    capabilityLabel: 'Manual Keyword & Template Search',
    visualSearchHomeUrl: 'https://www.canva.com/photos/search/',
    searchUrlTemplate: 'https://www.canva.com/photos/search/{query_slug}/',
    workflowInstructions: 'Manual Search: Opens Canva stock photo search for your subject and keywords.',
    privacyNote: 'Only the text query is included in the opened search URL.',
  },
  // Web-wide Reverse Image Discovery Tools
  {
    id: 'google-lens',
    name: 'Google Lens (Web-Wide Reverse Search)',
    shortName: 'Google Lens',
    group: 'web-discovery',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Web-Wide Visual Reverse Search (Manual Upload)',
    visualSearchHomeUrl: 'https://lens.google.com/',
    searchUrlTemplate: 'https://www.google.com/search?tbm=isch&q={query}',
    workflowInstructions:
      'Manual Reverse Search: Click "Open Official Visual Search" and drag your image into Google Lens to find exact duplicates or visually similar images across stock sites and the public web.',
    privacyNote:
      'Your image is not uploaded automatically. If you upload it on lens.google.com, Google processes the image under Google Privacy Policy.',
  },
  {
    id: 'tineye',
    name: 'TinEye (Exact & Modified Duplicate Finder)',
    shortName: 'TinEye',
    group: 'web-discovery',
    capability: 'official-visual-ui-manual',
    capabilityLabel: 'Web-Wide Exact Duplicate Reverse Search (Manual Upload)',
    visualSearchHomeUrl: 'https://tineye.com/',
    searchUrlTemplate: 'https://tineye.com/',
    workflowInstructions:
      'Manual Reverse Search: Click "Open Official Visual Search" and upload your image file on tineye.com to detect exact or cropped/modified copies indexed across stock agencies and websites.',
    privacyNote:
      'Your image is never sent to TinEye without your manual upload on tineye.com.',
  },
];

const COMPOSITION_TERMS = new Set([
  'close up',
  'closeup',
  'macro',
  'copy space',
  'copyspace',
  'aerial',
  'top view',
  'flat lay',
  'flatlay',
  'portrait',
  'landscape',
  'vertical',
  'horizontal',
  'panoramic',
  'wide angle',
  'silhouette',
  'isolated',
  'minimalist',
  'minimal',
  'isometric',
  'background',
  'wallpaper',
  'no people',
  'nobody',
  'studio shot',
  'outdoor',
  'indoor',
  'bokeh',
  'depth of field',
]);

const VISUAL_AESTHETIC_TERMS = new Set([
  'cinematic',
  'golden hour',
  'neon',
  'pastel',
  'vibrant',
  'dark',
  'bright',
  'moody',
  'warm',
  'cool',
  'monochrome',
  'vintage',
  'retro',
  'modern',
  'futuristic',
  'abstract',
  '3d render',
  'watercolor',
  'vector',
  'illustration',
  'natural light',
  'soft light',
  'dramatic lighting',
  'reflection',
  'glowing',
]);

export function cleanFilenameToSubjectWords(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\b(img|dsc|photo|image|stock|final|v\d+|\d{3,})\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'commercial stock image';
}

/**
 * Pure function that constructs a mode-specific search query from an image's metadata or filename.
 */
export function buildSimilaritySearchQuery(input: {
  filename: string;
  metadata?: StockMetadataResult | null;
  mode: SimilaritySearchMode;
  customQueryOverride?: string;
}): string {
  if (input.customQueryOverride && input.customQueryOverride.trim().length > 0) {
    return input.customQueryOverride.trim();
  }

  const meta = input.metadata;
  const fallbackSubject = cleanFilenameToSubjectWords(input.filename);

  if (!meta) {
    return fallbackSubject;
  }

  const title = (meta.title || '').trim();
  const kws = (meta.keywords || []).map((k) => k.trim()).filter(Boolean);
  const contentType: ContentType = meta.contentType || 'Photo';

  switch (input.mode) {
    case 'exact-duplicate': {
      if (title.length > 0) {
        const conciseTitle = title
          .split(/\s+/)
          .slice(0, 9)
          .join(' ')
          .replace(/[.,;:!?]+$/, '');
        return conciseTitle;
      }
      return kws.slice(0, 5).join(' ') || fallbackSubject;
    }

    case 'visually-similar': {
      const primary = kws.slice(0, 3);
      const visualMatches = kws
        .slice(3)
        .filter((k) => VISUAL_AESTHETIC_TERMS.has(k.toLowerCase()))
        .slice(0, 3);
      const extra = visualMatches.length > 0 ? visualMatches : kws.slice(3, 5);
      const combined = Array.from(new Set([...primary, ...extra]));
      if (combined.length === 0) return title || fallbackSubject;
      return `${combined.join(' ')} ${contentType.toLowerCase()}`.trim();
    }

    case 'composition-subject': {
      const primary = kws.slice(0, 3);
      const compMatches = kws
        .slice(3)
        .filter((k) => COMPOSITION_TERMS.has(k.toLowerCase()))
        .slice(0, 3);
      const extraComp =
        compMatches.length > 0
          ? compMatches
          : [meta.category?.toLowerCase() || 'composition'].filter(Boolean);
      const combined = Array.from(new Set([...primary, ...extraComp]));
      return combined.join(' ').trim() || title || fallbackSubject;
    }

    case 'keyword-based':
    default: {
      if (kws.length > 0) {
        return kws.slice(0, 6).join(' ');
      }
      return title || fallbackSubject;
    }
  }
}

/**
 * Pure function that builds the target search URL and visual upload URL for a given marketplace source.
 */
export function buildMarketplaceSearchUrl(
  source: SimilarityMarketplaceSource,
  rawQuery: string
): {
  searchUrl: string;
  visualUploadUrl: string;
  supportsVisualUpload: boolean;
} {
  const cleanQuery = (rawQuery || '').trim() || 'stock photo';
  const encodedQuery = encodeURIComponent(cleanQuery);
  const slug = encodeURIComponent(
    cleanQuery
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'stock-photo'
  );
  const underscore = encodeURIComponent(
    cleanQuery
      .toLowerCase()
      .replace(/[^a-z0-9\s_]/g, '')
      .trim()
      .replace(/\s+/g, '_') || 'stock_photo'
  );

  const searchUrl = source.searchUrlTemplate
    .replace(/\{query\}/g, encodedQuery)
    .replace(/\{query_slug\}/g, slug)
    .replace(/\{query_underscore\}/g, underscore);

  return {
    searchUrl,
    visualUploadUrl: source.visualSearchHomeUrl,
    supportsVisualUpload:
      source.capability === 'official-visual-ui-and-api' ||
      source.capability === 'official-visual-ui-manual',
  };
}

/**
 * Pure mathematical cosine similarity between two numeric feature vectors.
 * Used ONLY for real local batch / saved-library similarity calculations.
 */
export function computeFeatureVectorSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA.length || !vecB.length || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0;
  const sim = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(0, Math.min(1, Number(sim.toFixed(4))));
}

/**
 * Normalizes a 64-element 8x8 luminance grid to true zero-mean unit-variance.
 * Cosine similarity between two zero-mean grids equals their Pearson structural correlation (-1..1, clamped to 0..1),
 * ensuring unrelated scenes have ~0 similarity while exposure, brightness, contrast, and color-tint filter
 * variations of the same scene have >0.88 structural correlation.
 */
export function normalizeLuminanceGrid(lumaGrid: number[]): number[] {
  if (lumaGrid.length === 0) return [];
  const mean = lumaGrid.reduce((acc, v) => acc + v, 0) / lumaGrid.length;
  let variance = 0;
  for (const v of lumaGrid) {
    variance += (v - mean) * (v - mean);
  }
  const std = Math.sqrt(variance / lumaGrid.length);
  if (std < 1e-5) {
    return lumaGrid.map(() => 0);
  }
  return lumaGrid.map((v) => Number(((v - mean) / std).toFixed(5)));
}

/**
 * Rotates an 8x8 grid (length 64) 90 degrees clockwise.
 */
export function rotate8x8Grid90(grid: number[]): number[] {
  if (grid.length !== 64) return grid;
  const out = new Array<number>(64);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const newR = c;
      const newC = 7 - r;
      out[newR * 8 + newC] = grid[r * 8 + c];
    }
  }
  return out;
}

/**
 * Horizontally flips an 8x8 grid (length 64).
 */
export function flip8x8GridHorizontal(grid: number[]): number[] {
  if (grid.length !== 64) return grid;
  const out = new Array<number>(64);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      out[r * 8 + (7 - c)] = grid[r * 8 + c];
    }
  }
  return out;
}

/**
 * Builds a complete multi-transform ImageSimilarityFingerprint from an 8x8 RGB vector (192 values)
 * and optional inner 70% center-crop 8x8 RGB vector (192 values).
 */
export function buildFingerprintFromRgbVectors(
  rgbVector: number[],
  centerCropRgbVector?: number[]
): ImageSimilarityFingerprint {
  const rawLuma: number[] = [];
  const hist = new Array<number>(12).fill(0);

  for (let i = 0; i < rgbVector.length; i += 3) {
    const r = rgbVector[i] ?? 0;
    const g = rgbVector[i + 1] ?? 0;
    const b = rgbVector[i + 2] ?? 0;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    rawLuma.push(luma);

    const rBin = Math.min(3, Math.floor(r * 4));
    const gBin = Math.min(3, Math.floor(g * 4));
    const bBin = Math.min(3, Math.floor(b * 4));
    hist[rBin] += 1;
    hist[4 + gBin] += 1;
    hist[8 + bBin] += 1;
  }

  const pixelCount = Math.max(1, rawLuma.length);
  const colorHistogram = hist.map((v) => Number((v / pixelCount).toFixed(4)));

  const lumaVector = normalizeLuminanceGrid(rawLuma);
  const flippedLumaVector = flip8x8GridHorizontal(lumaVector);
  const rot90LumaVector = rotate8x8Grid90(lumaVector);
  const rot180LumaVector = rotate8x8Grid90(rot90LumaVector);

  let centerCropLumaVector = lumaVector;
  if (centerCropRgbVector && centerCropRgbVector.length === 192) {
    const cropLuma: number[] = [];
    for (let i = 0; i < centerCropRgbVector.length; i += 3) {
      const r = centerCropRgbVector[i] ?? 0;
      const g = centerCropRgbVector[i + 1] ?? 0;
      const b = centerCropRgbVector[i + 2] ?? 0;
      cropLuma.push(0.299 * r + 0.587 * g + 0.114 * b);
    }
    centerCropLumaVector = normalizeLuminanceGrid(cropLuma);
  }

  return {
    rgbVector,
    lumaVector,
    flippedLumaVector,
    rot90LumaVector,
    rot180LumaVector,
    centerCropLumaVector,
    colorHistogram,
  };
}

export interface ImageComparisonCandidateInput {
  id: string;
  signature?: string;
  filename: string;
  thumbnailUrl: string;
  width?: number;
  height?: number;
  title?: string;
  keywords?: string[];
  category?: string;
  isLikelyGenerativeAI?: boolean;
  fingerprint: ImageSimilarityFingerprint;
  origin: 'local-batch' | 'local-saved-library';
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'across',
  'over',
  'under',
  'into',
  'from',
  'that',
  'this',
  'image',
  'photo',
  'background',
  'copy',
  'space',
]);

function extractMeaningfulTokens(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Pure comparison engine that detects:
 * - Exact duplicates
 * - Near duplicates
 * - Minor color, crop, rotation and filter variations
 * - Repeated AI-generated concepts
 * - Similar compositions
 * - Similar subjects
 *
 * Returns a DirectSimilarImageMatch ONLY if a genuine threshold is met, with a real calculated similarity score
 * and an explicit reason for the similarity warning.
 */
export function compareCandidateForSimilarity(
  target: {
    id: string;
    signature?: string;
    filename: string;
    width?: number;
    height?: number;
    metadata?: StockMetadataResult | null;
    fingerprint: ImageSimilarityFingerprint;
  },
  candidate: ImageComparisonCandidateInput
): DirectSimilarImageMatch | null {
  if (target.id === candidate.id) return null;

  const fpA = target.fingerprint;
  const fpB = candidate.fingerprint;

  // 1. Visual vector comparisons (real mathematical cosine similarities)
  const rawRgbSim = computeFeatureVectorSimilarity(fpA.rgbVector, fpB.rgbVector);
  const lumaSim = computeFeatureVectorSimilarity(fpA.lumaVector, fpB.lumaVector);
  const flipSim = computeFeatureVectorSimilarity(fpA.lumaVector, fpB.flippedLumaVector);
  const rot90Sim = computeFeatureVectorSimilarity(fpA.lumaVector, fpB.rot90LumaVector);
  const rot180Sim = computeFeatureVectorSimilarity(fpA.lumaVector, fpB.rot180LumaVector);
  const cropABSim = computeFeatureVectorSimilarity(fpA.lumaVector, fpB.centerCropLumaVector);
  const cropBASim = computeFeatureVectorSimilarity(fpA.centerCropLumaVector, fpB.lumaVector);
  const colorHistSim = computeFeatureVectorSimilarity(fpA.colorHistogram, fpB.colorHistogram);

  const maxRotationFlipSim = Math.max(flipSim, rot90Sim, rot180Sim);
  const maxCropSim = Math.max(cropABSim, cropBASim);

  // 2. Metadata & Semantic Subject / Composition / AI Concept overlap
  const targetKws = (target.metadata?.keywords || []).map((k) => k.toLowerCase().trim());
  const candKws = (candidate.keywords || []).map((k) => k.toLowerCase().trim());
  const targetKwSet = new Set(targetKws);
  const sharedKws = candKws.filter((k) => targetKwSet.has(k));

  const targetPrimaryKws = new Set(targetKws.slice(0, 8));
  const sharedPrimaryKws = candKws.slice(0, 10).filter((k) => targetPrimaryKws.has(k));

  const targetTitleTokens = extractMeaningfulTokens(
    target.metadata?.title || cleanFilenameToSubjectWords(target.filename)
  );
  const candTitleTokens = extractMeaningfulTokens(
    candidate.title || cleanFilenameToSubjectWords(candidate.filename)
  );
  const targetTitleSet = new Set(targetTitleTokens);
  const sharedTitleTokens = candTitleTokens.filter((t) => targetTitleSet.has(t));
  const titleOverlapRatio =
    targetTitleTokens.length > 0 && candTitleTokens.length > 0
      ? sharedTitleTokens.length /
        Math.min(targetTitleTokens.length, candTitleTokens.length)
      : 0;

  const sharedCompTerms = sharedKws.filter((k) => COMPOSITION_TERMS.has(k));
  const bothAiGenerated =
    Boolean(target.metadata?.generativeAIDisclosure?.isLikelyGenerativeAI) &&
    Boolean(candidate.isLikelyGenerativeAI);

  const detectedCategories: SimilarityDetectionCategory[] = [];
  const reasons: string[] = [];

  // Check A: Exact Duplicate
  const isExactSignature =
    Boolean(target.signature && candidate.signature && target.signature === candidate.signature);
  if (isExactSignature || rawRgbSim >= 0.992) {
    detectedCategories.push('exact-duplicate');
    reasons.push(
      `Exact Duplicate detected (${Math.round(Math.max(rawRgbSim, 0.99) * 100)}% identical pixel fingerprint with "${candidate.filename}")`
    );
  } else if (rawRgbSim >= 0.93) {
    // Check B: Near Duplicate
    detectedCategories.push('near-duplicate');
    reasons.push(
      `Near-Duplicate visual match (${Math.round(rawRgbSim * 100)}% RGB canvas similarity with "${candidate.filename}")`
    );
  }

  // Check C: Minor Color, Crop, Rotation or Filter Variations
  // 1) Color/Filter variation: structural luminance matches strongly (>=0.88) while raw RGB differs
  const isColorOrFilterVariation =
    !detectedCategories.includes('exact-duplicate') &&
    lumaSim >= 0.88 &&
    rawRgbSim < 0.96 &&
    rawRgbSim >= 0.65;
  // 2) Rotation/Flip variation: rotated or flipped luminance matches strongly (>=0.89) and better than upright
  const isRotationOrFlipVariation =
    !detectedCategories.includes('exact-duplicate') &&
    maxRotationFlipSim >= 0.89 &&
    maxRotationFlipSim > lumaSim + 0.03;
  // 3) Crop variation: center-crop luminance matches full luminance strongly (>=0.89)
  const isCropVariation =
    !detectedCategories.includes('exact-duplicate') &&
    maxCropSim >= 0.89 &&
    maxCropSim > rawRgbSim + 0.02;

  if (isColorOrFilterVariation || isRotationOrFlipVariation || isCropVariation) {
    detectedCategories.push('variation-color-crop-rotation-filter');
    if (isRotationOrFlipVariation) {
      reasons.push(
        `Rotation / Flip Variation detected (${Math.round(maxRotationFlipSim * 100)}% transformed structural match with "${candidate.filename}")`
      );
    } else if (isCropVariation) {
      reasons.push(
        `Cropped Framing Variation detected (${Math.round(maxCropSim * 100)}% inner-crop structural match with "${candidate.filename}")`
      );
    } else {
      reasons.push(
        `Minor Color / Exposure / Filter Variation detected (${Math.round(lumaSim * 100)}% structural luminance match with "${candidate.filename}")`
      );
    }
  }

  // Check D: Repeated AI-Generated Concepts
  if (
    bothAiGenerated &&
    (sharedPrimaryKws.length >= 2 || sharedKws.length >= 5 || titleOverlapRatio >= 0.45)
  ) {
    detectedCategories.push('repeated-ai-concept');
    reasons.push(
      `Repeated AI-Generated Concept (Both marked AI Created with ${
        sharedKws.length > 0
          ? `${sharedKws.length} shared keywords (${sharedKws.slice(0, 4).join(', ')})`
          : `${Math.round(titleOverlapRatio * 100)}% title concept overlap`
      })`
    );
  }

  // Check E: Similar Composition
  const sameAspectOrientation =
    target.width &&
    target.height &&
    candidate.width &&
    candidate.height &&
    Math.sign(target.width - target.height) === Math.sign(candidate.width - candidate.height);

  if (
    (lumaSim >= 0.84 && sameAspectOrientation && (sharedCompTerms.length >= 1 || sharedPrimaryKws.length >= 1)) ||
    (sharedCompTerms.length >= 2 && sharedPrimaryKws.length >= 2)
  ) {
    detectedCategories.push('similar-composition');
    reasons.push(
      `Similar Composition & Framing (${Math.round(lumaSim * 100)}% spatial layout similarity${
        sharedCompTerms.length > 0 ? ` · shared framing: ${sharedCompTerms.slice(0, 3).join(', ')}` : ''
      })`
    );
  }

  // Check F: Similar Subject
  if (
    sharedPrimaryKws.length >= 2 ||
    sharedKws.length >= 5 ||
    titleOverlapRatio >= 0.5
  ) {
    detectedCategories.push('similar-subject');
    const sampleTags = (sharedPrimaryKws.length > 0 ? sharedPrimaryKws : sharedKws).slice(0, 4);
    reasons.push(
      `Similar Subject (${
        sampleTags.length > 0
          ? `shared primary subject tags: ${sampleTags.join(', ')}`
          : `${Math.round(titleOverlapRatio * 100)}% subject title overlap`
      })`
    );
  }

  if (detectedCategories.length === 0) {
    return null;
  }

  // Compute genuine combined similarity score (0..100) from the real measured signals
  const bestVisualScore = Math.max(
    rawRgbSim,
    lumaSim * 0.96,
    maxRotationFlipSim * 0.95,
    maxCropSim * 0.95
  );
  const keywordOverlapScore =
    targetKws.length > 0 && candKws.length > 0
      ? sharedKws.length / Math.min(15, Math.min(targetKws.length, candKws.length))
      : titleOverlapRatio;

  const effectiveScoreRaw = detectedCategories.includes('exact-duplicate')
    ? Math.max(0.99, rawRgbSim)
    : detectedCategories.includes('near-duplicate') ||
      detectedCategories.includes('variation-color-crop-rotation-filter')
    ? bestVisualScore
    : Math.max(bestVisualScore * 0.85, bestVisualScore * 0.55 + Math.min(1, keywordOverlapScore) * 0.45);

  const similarityScore = Math.max(1, Math.min(100, Math.round(effectiveScoreRaw * 100)));

  // Determine 3-level review severity: HIGH SIMILARITY, POSSIBLY SIMILAR, LOW SIMILARITY
  let reviewSeverity: SimilarityReviewStatus = 'LOW SIMILARITY';
  if (
    detectedCategories.includes('exact-duplicate') ||
    detectedCategories.includes('near-duplicate') ||
    detectedCategories.includes('variation-color-crop-rotation-filter') ||
    (detectedCategories.includes('repeated-ai-concept') && similarityScore >= 75) ||
    similarityScore >= 85
  ) {
    reviewSeverity = 'HIGH SIMILARITY';
  } else if (
    detectedCategories.includes('repeated-ai-concept') ||
    detectedCategories.includes('similar-composition') ||
    detectedCategories.includes('similar-subject') ||
    similarityScore >= 65
  ) {
    reviewSeverity = 'POSSIBLY SIMILAR';
  }

  const sourceName =
    candidate.origin === 'local-saved-library'
      ? 'Local Saved Contributor Library'
      : 'Current Upload Batch Queue';

  const calculationMethod =
    '8×8 RGB Cosine + Zero-Mean Luminance + Crop/Rotation Invariant & Keyword Overlap';

  return {
    id: `${candidate.origin}-${candidate.id}`,
    title: candidate.title || candidate.filename,
    thumbnailUrl: candidate.thumbnailUrl,
    sourceMarketplaceId: candidate.origin,
    sourceMarketplaceName: sourceName,
    originalUrl:
      candidate.origin === 'local-batch'
        ? `#card-${candidate.id}`
        : `#library-${candidate.id}`,
    resultOrigin: candidate.origin,
    similarityScore,
    calculationMethod,
    similarityInfo: `${similarityScore}% Calculated Similarity (${calculationMethod})`,
    warningReason: reasons.join(' · '),
    detectionCategories: detectedCategories,
    reviewSeverity,
    dimensions:
      candidate.width && candidate.height
        ? `${candidate.width}×${candidate.height}`
        : undefined,
  };
}

/**
 * Derives the overall 3-level review status (LOW SIMILARITY, POSSIBLY SIMILAR, HIGH SIMILARITY)
 * from a list of detected matches.
 */
export function deriveOverallSimilarityReviewStatus(
  matches: DirectSimilarImageMatch[]
): SimilarityReviewStatus {
  if (!matches || matches.length === 0) {
    return 'LOW SIMILARITY';
  }
  if (matches.some((m) => m.reviewSeverity === 'HIGH SIMILARITY')) {
    return 'HIGH SIMILARITY';
  }
  if (matches.some((m) => m.reviewSeverity === 'POSSIBLY SIMILAR')) {
    return 'POSSIBLY SIMILAR';
  }
  return 'LOW SIMILARITY';
}

// ============================================================================
// ADOBE STOCK OFFICIAL VISUAL SIMILARITY SEARCH & DISTINCT CONTENT REVIEW
// ============================================================================

export type AdobeGuidelineRiskStatus =
  | 'LOW RISK'
  | 'REVIEW RECOMMENDED'
  | 'HIGH SIMILARITY RISK';

export interface AdobeStockApiSimilarItem {
  id: number | string;
  title: string;
  thumbnailUrl: string;
  detailsUrl: string;
  width?: number;
  height?: number;
  creatorName?: string;
  categoryName?: string;
  mediaType?: string;
  nbResults?: number;
}

export interface AdobeStockVisualSearchResult {
  configured: boolean;
  status: 'api-completed' | 'api-unconfigured' | 'api-error';
  message: string;
  endpointUsed: string;
  productHeaderUsed: string;
  totalResults: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  items: AdobeStockApiSimilarItem[];
  checkedAt: string;
}

export type AdobeDistinctCheckDimension =
  | 'subject-similarity'
  | 'composition-similarity'
  | 'creative-treatment'
  | 'story-scenario-differences'
  | 'buyer-use-case'
  | 'repeated-metadata-patterns'
  | 'ai-generated-variations'
  | 'repetitive-angles-poses-framing'
  | 'minor-color-filter-crop-background';

export interface AdobeDistinctDimensionAssessment {
  dimension: AdobeDistinctCheckDimension;
  label: string;
  status: 'pass' | 'warning' | 'critical';
  finding: string;
}

export interface AdobeDistinctContentWarning {
  type:
    | 'exact-duplicate'
    | 'near-duplicate'
    | 'similar-composition'
    | 'similar-concept'
    | 'metadata-repetition'
    | 'ai-series-variation';
  label: string;
  severity: AdobeGuidelineRiskStatus;
  detail: string;
  comparedAgainst: 'adobe-stock-api' | 'local-saved-library' | 'current-batch';
  referenceTitle?: string;
}

export interface AdobeDistinctContentReviewReport {
  riskStatus: AdobeGuidelineRiskStatus;
  isAiAssistedEstimate: true;
  guidelineUrl: string;
  summary: string;
  suggestedAction: string;
  recommendedDecision: ContributorSimilarityDecision;
  warnings: AdobeDistinctContentWarning[];
  dimensions: AdobeDistinctDimensionAssessment[];
  evaluatedAt: string;
}

export interface SimilarGroupCurationMember {
  jobId: string;
  filename: string;
  thumbnailUrl: string;
  title: string;
  width?: number;
  height?: number;
  keywordCount: number;
  isLikelyGenerativeAI: boolean;
  curationScore: number;
  isStrongest: boolean;
  recommendedAction: ContributorSimilarityDecision;
  meaningfulDifferences: string[];
  minorInsufficientDifferences: string[];
}

export interface SimilarImageCurationGroup {
  groupId: string;
  groupLabel: string;
  isAiGeneratedSeries: boolean;
  aiSeriesWarning?: string;
  strongestJobId: string;
  strongestFilename: string;
  strongestReason: string;
  members: SimilarGroupCurationMember[];
}

export const ADOBE_DISTINCT_CONTENT_GUIDELINE_URL =
  'https://helpx.adobe.com/sa_en/stock/contributor/submit-your-content/submit-distinct-content/distinct-content-submission-best-practices.html';

/**
 * Evaluates an image against Adobe Stock's Distinct Content Submission Best Practices:
 * https://helpx.adobe.com/sa_en/stock/contributor/submit-your-content/submit-distinct-content/distinct-content-submission-best-practices.html
 *
 * Compares against:
 * A. Actual Adobe Stock visual search results (if executed)
 * B. Previously processed and locally saved image collection
 * C. Other images in the current batch
 */
export function evaluateAdobeDistinctContentReview(input: {
  target: {
    id: string;
    filename: string;
    width?: number;
    height?: number;
    metadata?: StockMetadataResult | null;
    fingerprint?: ImageSimilarityFingerprint;
  };
  localAndLibraryMatches: DirectSimilarImageMatch[];
  adobeVisualSearch?: AdobeStockVisualSearchResult | null;
  otherBatchMetadatas?: Array<{
    id: string;
    filename: string;
    metadata?: StockMetadataResult | null;
  }>;
}): AdobeDistinctContentReviewReport {
  const warnings: AdobeDistinctContentWarning[] = [];
  const meta = input.target.metadata;
  const isAiAsset = Boolean(meta?.generativeAIDisclosure?.isLikelyGenerativeAI);
  const matches = input.localAndLibraryMatches || [];
  const adobeItems = input.adobeVisualSearch?.items || [];

  // 1. Check local batch & saved library matches for Exact / Near Duplicate, Composition, Concept, and Minor Variations
  const exactMatches = matches.filter((m) =>
    m.detectionCategories.includes('exact-duplicate')
  );
  const nearMatches = matches.filter((m) =>
    m.detectionCategories.includes('near-duplicate')
  );
  const variationMatches = matches.filter((m) =>
    m.detectionCategories.includes('variation-color-crop-rotation-filter')
  );
  const aiConceptMatches = matches.filter((m) =>
    m.detectionCategories.includes('repeated-ai-concept')
  );
  const compMatches = matches.filter((m) =>
    m.detectionCategories.includes('similar-composition')
  );
  const subjectMatches = matches.filter((m) =>
    m.detectionCategories.includes('similar-subject')
  );

  for (const m of exactMatches) {
    warnings.push({
      type: 'exact-duplicate',
      label: 'Exact Duplicate Warning',
      severity: 'HIGH SIMILARITY RISK',
      detail: `Exact duplicate of "${m.title}" (${m.sourceMarketplaceName}). Submitting identical files violates Adobe Stock Distinct Content rules.`,
      comparedAgainst:
        m.resultOrigin === 'local-saved-library' ? 'local-saved-library' : 'current-batch',
      referenceTitle: m.title,
    });
  }

  for (const m of nearMatches) {
    warnings.push({
      type: 'near-duplicate',
      label: 'Near Duplicate Warning',
      severity: 'HIGH SIMILARITY RISK',
      detail: `Near-duplicate visual match (${m.similarityScore ?? 94}% similarity) with "${m.title}". Select only the single strongest frame.`,
      comparedAgainst:
        m.resultOrigin === 'local-saved-library' ? 'local-saved-library' : 'current-batch',
      referenceTitle: m.title,
    });
  }

  for (const m of variationMatches) {
    warnings.push({
      type: 'near-duplicate',
      label: 'Minor Color, Filter, Crop or Rotation Variation Warning',
      severity: 'HIGH SIMILARITY RISK',
      detail: `${m.warningReason}. Adobe Stock guidelines state that minor post-processing changes (color grading, filters, crops, flips, or slight background tweaks) do not make an image distinct.`,
      comparedAgainst:
        m.resultOrigin === 'local-saved-library' ? 'local-saved-library' : 'current-batch',
      referenceTitle: m.title,
    });
  }

  for (const m of compMatches) {
    if (
      !exactMatches.includes(m) &&
      !nearMatches.includes(m) &&
      !variationMatches.includes(m)
    ) {
      warnings.push({
        type: 'similar-composition',
        label: 'Similar Composition & Framing Warning',
        severity: 'REVIEW RECOMMENDED',
        detail: `Shares framing and spatial layout with "${m.title}". Ensure camera angle, pose, or visual story offers a genuinely different buyer use case.`,
        comparedAgainst:
          m.resultOrigin === 'local-saved-library' ? 'local-saved-library' : 'current-batch',
        referenceTitle: m.title,
      });
    }
  }

  for (const m of aiConceptMatches) {
    warnings.push({
      type: 'ai-series-variation',
      label: 'Generative AI Concept Variation Warning',
      severity:
        (m.similarityScore || 0) >= 75 ? 'HIGH SIMILARITY RISK' : 'REVIEW RECOMMENDED',
      detail: `Both "${input.target.filename}" and "${m.title}" are AI-generated with overlapping subject/concept tags. Adobe requires picking only the single best variation from a prompt run.`,
      comparedAgainst:
        m.resultOrigin === 'local-saved-library' ? 'local-saved-library' : 'current-batch',
      referenceTitle: m.title,
    });
  }

  for (const m of subjectMatches) {
    if (
      !exactMatches.includes(m) &&
      !nearMatches.includes(m) &&
      !variationMatches.includes(m) &&
      !aiConceptMatches.includes(m)
    ) {
      warnings.push({
        type: 'similar-concept',
        label: 'Similar Subject & Concept Warning',
        severity: 'REVIEW RECOMMENDED',
        detail: `Overlapping primary subject and scenario with "${m.title}". Verify that each submission serves a distinct customer need or story.`,
        comparedAgainst:
          m.resultOrigin === 'local-saved-library' ? 'local-saved-library' : 'current-batch',
        referenceTitle: m.title,
      });
    }
  }

  // 2. Check Metadata Repetition across Current Batch
  const targetTitle = (meta?.title || '').trim().toLowerCase();
  const targetKws = (meta?.keywords || []).map((k) => k.toLowerCase().trim());
  let metadataRepetitionDetail = '';

  if (targetTitle && input.otherBatchMetadatas && input.otherBatchMetadatas.length > 0) {
    for (const other of input.otherBatchMetadatas) {
      if (other.id === input.target.id || !other.metadata) continue;
      const otherTitle = (other.metadata.title || '').trim().toLowerCase();
      const otherKws = (other.metadata.keywords || []).map((k) => k.toLowerCase().trim());

      const targetTop10 = new Set(targetKws.slice(0, 10));
      const sharedTop10 = otherKws.slice(0, 10).filter((k) => targetTop10.has(k));

      if (otherTitle === targetTitle && targetTitle.length > 10) {
        metadataRepetitionDetail = `Identical title shared with "${other.filename}". Adobe Stock advises avoiding copy-pasted titles across batch submissions.`;
        break;
      } else if (sharedTop10.length >= 8 && targetKws.length >= 10) {
        metadataRepetitionDetail = `8+ of the top 10 priority keywords are identical to "${other.filename}" (${sharedTop10.slice(0, 5).join(', ')}). Customize titles and lead keywords to reflect what is unique in each frame.`;
        break;
      }
    }
  }

  if (metadataRepetitionDetail) {
    warnings.push({
      type: 'metadata-repetition',
      label: 'Metadata Repetition Warning',
      severity: 'REVIEW RECOMMENDED',
      detail: metadataRepetitionDetail,
      comparedAgainst: 'current-batch',
    });
  }

  // 3. Check Actual Adobe Stock Visual Search Results (A)
  const targetTitleTokens = extractMeaningfulTokens(
    meta?.title || cleanFilenameToSubjectWords(input.target.filename)
  );
  const targetTokenSet = new Set(targetTitleTokens);
  let closeAdobeCatalogOverlapCount = 0;
  let sampleAdobeMatchTitle = '';

  for (const item of adobeItems) {
    const itemTokens = extractMeaningfulTokens(item.title || '');
    const shared = itemTokens.filter((t) => targetTokenSet.has(t));
    if (shared.length >= 3 || (targetTitleTokens.length > 0 && shared.length / targetTitleTokens.length >= 0.5)) {
      closeAdobeCatalogOverlapCount++;
      if (!sampleAdobeMatchTitle) sampleAdobeMatchTitle = item.title;
    }
  }

  if (adobeItems.length > 0 && closeAdobeCatalogOverlapCount >= 3) {
    warnings.push({
      type: 'similar-concept',
      label: 'Adobe Stock Public Catalog Visual & Subject Overlap',
      severity: 'REVIEW RECOMMENDED',
      detail: `Adobe Stock Search API returned ${adobeItems.length} visually similar public assets (${closeAdobeCatalogOverlapCount} closely matching "${sampleAdobeMatchTitle}"). Inspect returned thumbnails to ensure your creative treatment and buyer use case stand out.`,
      comparedAgainst: 'adobe-stock-api',
      referenceTitle: sampleAdobeMatchTitle,
    });
  }

  // 4. Build the 9 Official Guideline Dimension Assessments
  const dimensions: AdobeDistinctDimensionAssessment[] = [
    {
      dimension: 'subject-similarity',
      label: 'Subject Similarity',
      status:
        exactMatches.length > 0 || nearMatches.length > 0
          ? 'critical'
          : subjectMatches.length > 0
          ? 'warning'
          : 'pass',
      finding:
        exactMatches.length > 0 || nearMatches.length > 0
          ? `Identical subject detected in local batch/library (${(exactMatches[0] || nearMatches[0]).title}).`
          : subjectMatches.length > 0
          ? `Similar primary subject shared with "${subjectMatches[0].title}".`
          : 'Primary subject is distinct within your current batch and saved library.',
    },
    {
      dimension: 'composition-similarity',
      label: 'Composition Similarity',
      status:
        exactMatches.length > 0 || nearMatches.length > 0
          ? 'critical'
          : compMatches.length > 0
          ? 'warning'
          : 'pass',
      finding:
        compMatches.length > 0
          ? `Similar spatial framing detected against "${compMatches[0].title}".`
          : 'Spatial layout and framing are distinct.',
    },
    {
      dimension: 'creative-treatment',
      label: 'Creative Treatment',
      status: variationMatches.length > 0 ? 'critical' : 'pass',
      finding:
        variationMatches.length > 0
          ? 'Detected minor post-processing or filter/color variation of an existing asset.'
          : 'Lighting, styling, and visual execution show independent creative treatment.',
    },
    {
      dimension: 'story-scenario-differences',
      label: 'Story & Scenario Differences',
      status:
        exactMatches.length > 0 || nearMatches.length > 0
          ? 'critical'
          : subjectMatches.length > 0 && compMatches.length > 0
          ? 'warning'
          : 'pass',
      finding:
        subjectMatches.length > 0 && compMatches.length > 0
          ? 'Both subject and composition overlap; ensure the narrative or action tells a different story.'
          : 'Visual narrative and scenario are well-differentiated.',
    },
    {
      dimension: 'buyer-use-case',
      label: 'Buyer Use Case',
      status:
        exactMatches.length > 0 || nearMatches.length > 0 || variationMatches.length > 0
          ? 'critical'
          : closeAdobeCatalogOverlapCount >= 3
          ? 'warning'
          : 'pass',
      finding:
        exactMatches.length > 0 || nearMatches.length > 0 || variationMatches.length > 0
          ? 'Duplicate or minor variant serves the exact same buyer use case as an existing file.'
          : closeAdobeCatalogOverlapCount >= 3
          ? `Competing public Adobe Stock assets found (${adobeItems.length} returned); verify unique commercial value.`
          : 'Offers a clear, standalone commercial buyer use case.',
    },
    {
      dimension: 'repeated-metadata-patterns',
      label: 'Repeated Metadata Patterns',
      status: metadataRepetitionDetail ? 'warning' : 'pass',
      finding:
        metadataRepetitionDetail ||
        'Title and top-10 priority keywords reflect unique visual details without boilerplate repetition.',
    },
    {
      dimension: 'ai-generated-variations',
      label: 'AI-Generated Image Variations',
      status:
        aiConceptMatches.length > 0
          ? (aiConceptMatches[0].similarityScore || 0) >= 75
            ? 'critical'
            : 'warning'
          : 'pass',
      finding:
        aiConceptMatches.length > 0
          ? `Detected multiple AI-generated assets from a similar concept ("${aiConceptMatches[0].title}"). Submit only the single strongest generation.`
          : isAiAsset
          ? 'AI-generated disclosure is enabled; no duplicate AI prompt variations detected in batch.'
          : 'Not flagged as a repetitive AI-generated variation series.',
    },
    {
      dimension: 'repetitive-angles-poses-framing',
      label: 'Repetitive Angles, Poses & Framing',
      status:
        nearMatches.length > 0
          ? 'critical'
          : compMatches.length > 0
          ? 'warning'
          : 'pass',
      finding:
        nearMatches.length > 0 || compMatches.length > 0
          ? 'Check that camera angle, focal length, and subject pose differ meaningfully from neighboring shots.'
          : 'No repetitive angle or pose redundancy detected in batch.',
    },
    {
      dimension: 'minor-color-filter-crop-background',
      label: 'Minor Color, Filter, Crop & Background Changes',
      status: variationMatches.length > 0 ? 'critical' : 'pass',
      finding:
        variationMatches.length > 0
          ? variationMatches[0].warningReason
          : 'No minor color tint, exposure filter, flip, rotation, or tight crop variations detected.',
    },
  ];

  // 5. Derive Overall Adobe Guideline Risk Status (AI-Assisted Estimate)
  let riskStatus: AdobeGuidelineRiskStatus = 'LOW RISK';
  if (warnings.some((w) => w.severity === 'HIGH SIMILARITY RISK')) {
    riskStatus = 'HIGH SIMILARITY RISK';
  } else if (warnings.some((w) => w.severity === 'REVIEW RECOMMENDED')) {
    riskStatus = 'REVIEW RECOMMENDED';
  }

  const recommendedDecision: ContributorSimilarityDecision =
    riskStatus === 'HIGH SIMILARITY RISK'
      ? 'Exclude'
      : riskStatus === 'REVIEW RECOMMENDED'
      ? 'Review'
      : 'Keep';

  const suggestedAction =
    riskStatus === 'HIGH SIMILARITY RISK'
      ? 'Exclude this duplicate/variation or keep only the single strongest image from the group before exporting your Adobe Stock CSV.'
      : riskStatus === 'REVIEW RECOMMENDED'
      ? 'Compare side-by-side in the Image Curation panel below, differentiate repeated metadata tags, and confirm this image offers a distinct buyer use case.'
      : 'Asset passes pre-submission distinct content checks. Verify visual search results and proceed with submission.';

  const summary =
    riskStatus === 'HIGH SIMILARITY RISK'
      ? `AI-Assisted Estimate: HIGH SIMILARITY RISK (${warnings.length} guideline warning${warnings.length === 1 ? '' : 's'}). High likelihood of Adobe Stock "Similar Content in Our Collection" rejection if submitted alongside similar variants.`
      : riskStatus === 'REVIEW RECOMMENDED'
      ? `AI-Assisted Estimate: REVIEW RECOMMENDED (${warnings.length} guideline notice${warnings.length === 1 ? '' : 's'}). Review subject/composition overlap and metadata distinctiveness before uploading.`
      : 'AI-Assisted Estimate: LOW RISK. No local duplicates, minor filter/crop variations, or repeated metadata patterns detected.';

  return {
    riskStatus,
    isAiAssistedEstimate: true,
    guidelineUrl: ADOBE_DISTINCT_CONTENT_GUIDELINE_URL,
    summary,
    suggestedAction,
    recommendedDecision,
    warnings,
    dimensions,
    evaluatedAt: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}

/**
 * Groups similar images in the current batch for Side-by-Side Image Curation,
 * identifies the strongest image in each group, explains meaningful vs. minor differences,
 * and recommends which image to Keep vs. Review/Exclude.
 */
export function buildBatchCurationGroups(
  jobs: Array<{
    id: string;
    signature: string;
    filename: string;
    dataUrl: string;
    width?: number;
    height?: number;
    baseMetadata: StockMetadataResult | null;
    fingerprint?: ImageSimilarityFingerprint;
    similarityMatches?: DirectSimilarImageMatch[];
  }>
): SimilarImageCurationGroup[] {
  if (jobs.length < 2) return [];

  // Build adjacency list of batch jobs that match each other
  const jobMap = new Map(jobs.map((j) => [j.id, j]));
  const adj = new Map<string, Set<string>>();
  for (const j of jobs) {
    adj.set(j.id, new Set());
  }

  for (let i = 0; i < jobs.length; i++) {
    for (let k = i + 1; k < jobs.length; k++) {
      const a = jobs[i];
      const b = jobs[k];
      if (!a.fingerprint || !b.fingerprint) continue;

      const match = compareCandidateForSimilarity(
        {
          id: a.id,
          signature: a.signature,
          filename: a.filename,
          width: a.width,
          height: a.height,
          metadata: a.baseMetadata,
          fingerprint: a.fingerprint,
        },
        {
          id: b.id,
          signature: b.signature,
          filename: b.filename,
          thumbnailUrl: b.dataUrl,
          width: b.width,
          height: b.height,
          title: b.baseMetadata?.title || b.filename,
          keywords: b.baseMetadata?.keywords || [],
          category: b.baseMetadata?.category,
          isLikelyGenerativeAI:
            b.baseMetadata?.generativeAIDisclosure?.isLikelyGenerativeAI,
          fingerprint: b.fingerprint,
          origin: 'local-batch',
        }
      );

      if (match) {
        adj.get(a.id)?.add(b.id);
        adj.get(b.id)?.add(a.id);
      }
    }
  }

  const visited = new Set<string>();
  const groups: SimilarImageCurationGroup[] = [];

  for (const job of jobs) {
    if (visited.has(job.id)) continue;
    const neighbors = adj.get(job.id);
    if (!neighbors || neighbors.size === 0) continue;

    // BFS connected component
    const componentIds: string[] = [];
    const queue = [job.id];
    visited.add(job.id);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      componentIds.push(curr);
      for (const nxt of adj.get(curr) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    if (componentIds.length < 2) continue;

    const groupJobs = componentIds
      .map((id) => jobMap.get(id)!)
      .filter(Boolean);

    // Score each member on resolution, metadata completeness, and original vs variant filename
    const scored = groupJobs.map((gj) => {
      const pixels = (gj.width || 1000) * (gj.height || 1000);
      const resScore = Math.min(40, Math.round(pixels / 60000));
      const kwCount = gj.baseMetadata?.keywords?.length || 0;
      const metaScore = gj.baseMetadata
        ? Math.min(35, Math.round((kwCount / 49) * 25) + (gj.baseMetadata.title.length >= 50 ? 10 : 5))
        : 10;
      const isVariantName = /variant|filter|crop|copy|dup|v2|v3/i.test(gj.filename);
      const originalityBonus = isVariantName ? 0 : 25;
      const totalScore = Math.min(100, resScore + metaScore + originalityBonus);
      return {
        job: gj,
        score: totalScore,
        isVariantName,
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const strongest = scored[0].job;
    const isAiSeries = groupJobs.filter((g) =>
      Boolean(g.baseMetadata?.generativeAIDisclosure?.isLikelyGenerativeAI)
    ).length >= 2;

    const members: SimilarGroupCurationMember[] = scored.map((item, idx) => {
      const gj = item.job;
      const isBest = idx === 0;

      const meaningfulDifferences: string[] = [];
      const minorInsufficientDifferences: string[] = [];

      if (isBest) {
        meaningfulDifferences.push(
          `Primary anchor asset (${gj.width || 960}×${gj.height || 640}px) with complete metadata (${gj.baseMetadata?.keywords.length || 0} keywords).`
        );
      } else {
        // Compare against strongest
        if (
          gj.width &&
          gj.height &&
          strongest.width &&
          strongest.height &&
          Math.sign(gj.width - gj.height) !==
            Math.sign(strongest.width - strongest.height)
        ) {
          meaningfulDifferences.push(
            `Different aspect orientation (${gj.width}×${gj.height} vs ${strongest.width}×${strongest.height}) serving vertical vs horizontal layouts.`
          );
        }

        if (strongest.fingerprint && gj.fingerprint) {
          const pairMatch = compareCandidateForSimilarity(
            {
              id: gj.id,
              signature: gj.signature,
              filename: gj.filename,
              width: gj.width,
              height: gj.height,
              metadata: gj.baseMetadata,
              fingerprint: gj.fingerprint,
            },
            {
              id: strongest.id,
              signature: strongest.signature,
              filename: strongest.filename,
              thumbnailUrl: strongest.dataUrl,
              width: strongest.width,
              height: strongest.height,
              title: strongest.baseMetadata?.title || strongest.filename,
              keywords: strongest.baseMetadata?.keywords || [],
              category: strongest.baseMetadata?.category,
              isLikelyGenerativeAI:
                strongest.baseMetadata?.generativeAIDisclosure?.isLikelyGenerativeAI,
              fingerprint: strongest.fingerprint,
              origin: 'local-batch',
            }
          );

          if (pairMatch) {
            if (pairMatch.detectionCategories.includes('exact-duplicate')) {
              minorInsufficientDifferences.push(
                'Identical pixel content (Exact Duplicate) — Adobe Stock will reject duplicate uploads.'
              );
            }
            if (
              pairMatch.detectionCategories.includes(
                'variation-color-crop-rotation-filter'
              )
            ) {
              minorInsufficientDifferences.push(
                'Minor color grading, exposure filter, flip/rotation, or crop tweak — insufficient for Adobe Stock distinct content approval.'
              );
            }
            if (pairMatch.detectionCategories.includes('near-duplicate')) {
              minorInsufficientDifferences.push(
                `Near-duplicate visual frame (${pairMatch.similarityScore}% similarity) without a new camera angle or story.`
              );
            }
            if (pairMatch.detectionCategories.includes('repeated-ai-concept')) {
              minorInsufficientDifferences.push(
                'Generative AI prompt iteration sharing the same core subject and aesthetic mood.'
              );
            }
          }
        }

        if (meaningfulDifferences.length === 0) {
          meaningfulDifferences.push(
            'No substantial difference in subject, camera viewpoint, or buyer use case detected compared to the strongest image.'
          );
        }
      }

      const recommendedAction: ContributorSimilarityDecision = isBest
        ? 'Keep'
        : minorInsufficientDifferences.length > 0
        ? 'Exclude'
        : 'Review';

      return {
        jobId: gj.id,
        filename: gj.filename,
        thumbnailUrl: gj.dataUrl,
        title: gj.baseMetadata?.title || gj.filename,
        width: gj.width,
        height: gj.height,
        keywordCount: gj.baseMetadata?.keywords.length || 0,
        isLikelyGenerativeAI: Boolean(
          gj.baseMetadata?.generativeAIDisclosure?.isLikelyGenerativeAI
        ),
        curationScore: item.score,
        isStrongest: isBest,
        recommendedAction,
        meaningfulDifferences,
        minorInsufficientDifferences,
      };
    });

    groups.push({
      groupId: `group-${strongest.id}`,
      groupLabel:
        strongest.baseMetadata?.title.slice(0, 58) ||
        cleanFilenameToSubjectWords(strongest.filename),
      isAiGeneratedSeries: isAiSeries,
      aiSeriesWarning: isAiSeries
        ? 'Generative AI Series Warning: Adobe Stock requires selecting only the single best variation from a prompt batch. Do not submit multiple AI variations with minor lighting, angle, or detail shifts.'
        : undefined,
      strongestJobId: strongest.id,
      strongestFilename: strongest.filename,
      strongestReason: `"${strongest.filename}" has the highest curation quality score (${scored[0].score}/100) based on original un-filtered framing, resolution (${strongest.width || 960}×${strongest.height || 640}), and metadata richness.`,
      members,
    });
  }

  return groups;
}

