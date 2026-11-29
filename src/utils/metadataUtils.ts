export const ADOBE_STOCK_CATEGORIES = [
  'Animals',
  'Architecture',
  'Business',
  'Drinks',
  'The Environment',
  'States of Mind',
  'Food',
  'Graphic Resources',
  'Hobbies and Leisure',
  'Industry',
  'Landscapes',
  'Lifestyle',
  'People',
  'Plants and Flowers',
  'Culture and Religion',
  'Science',
  'Social Issues',
  'Sports',
  'Technology',
  'Transport',
  'Travel',
] as const;

export type AdobeStockCategory = (typeof ADOBE_STOCK_CATEGORIES)[number];

export const CONTENT_TYPES = ['Photo', 'Illustration', 'Vector', 'Video'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export const KEYWORD_STYLES = ['factual', 'descriptive', 'commercial'] as const;
export type KeywordStyle = (typeof KEYWORD_STYLES)[number];

export const MAX_KEYWORDS = 49;
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB for images & short stock videos
export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/svg+xml',
  'image/avif',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'video/mp4',
  'video/webm',
  'video/quicktime',
];
export const ALLOWED_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.svg',
  '.avif',
  '.gif',
  '.bmp',
  '.tif',
  '.tiff',
  '.mp4',
  '.webm',
  '.mov',
];

export function isVideoMimeOrFilename(mimeType: string, filename: string): boolean {
  const lowerMime = (mimeType || '').toLowerCase();
  const lowerName = (filename || '').toLowerCase();
  return (
    lowerMime.startsWith('video/') ||
    lowerName.endsWith('.mp4') ||
    lowerName.endsWith('.webm') ||
    lowerName.endsWith('.mov')
  );
}

export interface GenerativeAIDisclosure {
  isLikelyGenerativeAI: boolean;
  confidence: 'Low' | 'Medium' | 'High';
  suggestion: string;
  checklistNote: string;
}

export interface StockMetadataResult {
  title: string;
  description: string;
  keywords: string[];
  category: AdobeStockCategory;
  contentType: ContentType;
  generativeAIDisclosure: GenerativeAIDisclosure;
  aiPrompt?: string;
  isEditorial?: boolean;
  hasRecognizablePeople?: boolean;
  hasRecognizableProperty?: boolean;
  modelReleaseStatus?: 'None' | 'Signed Release Attached' | 'Editorial Only - No Release';
  propertyReleaseStatus?: 'None' | 'Signed Release Attached' | 'Not Required';
  releaseNotes?: string;
}

export type GeminiCloudModelId =
  | 'gemini-2.5-flash-lite'
  | 'gemini-2.5-flash'
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.1-flash-lite'
  | 'gemini-3.6-flash'
  | 'gemini-4-hydrogen';

export const GEMINI_MODEL_OPTIONS: {
  id: GeminiCloudModelId;
  label: string;
  tierBadge: string;
  description: string;
}[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'gemini-3.5-flash-lite (Default Fast Vision)',
    tierBadge: 'Fastest Free Tier',
    description:
      'Fast, high-accuracy multimodal vision model that reads the full image content for stock titles, descriptions, and 49 ordered keywords.',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'gemini-3.6-flash (Deep Visual Detail)',
    tierBadge: 'High-Detail Vision',
    description:
      'Reads fine visual details, foreground/background subjects, lighting, textures, and composition across the full image.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'gemini-3.1-flash-lite (Low-Latency Lite)',
    tierBadge: 'Low-Latency Lite',
    description:
      'Minimal-latency vision model with structured JSON output.',
  },
  {
    id: 'gemini-2.5-flash-lite',
    label: 'gemini-2.5-flash-lite (Auto-routed to 3.5 Lite)',
    tierBadge: 'Free Tier Alias',
    description:
      'Automatically routes to the latest active Flash Lite vision endpoint on Google AI Studio Free Tier.',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'gemini-2.5-flash (Auto-routed to 3.6 Flash)',
    tierBadge: 'Quality Alias',
    description:
      'Automatically routes to the latest active high-detail Flash vision endpoint.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'gemini-4-hydrogen (Gemini 4 Flash)',
    tierBadge: 'Gemini 4 Flash',
    description:
      'Advanced multimodal reasoning for intricate stock scenes and conceptual keywords.',
  },
];

export interface GeneratorAdvancedSettings {
  processingMode: 'cloud-ai' | 'local-ai';
  cloudModel: GeminiCloudModelId;
  resizeMaxDimension: 768 | 1024 | 1280 | 1536;
  enableLocalMetadataCache: boolean;
  compactPromptMode: boolean;
  customTitleLimit: number;
  customDescriptionLimit: number;
  customKeywordCount: number;
  includeKeywords: string;
  excludeKeywords: string;
  customSystemPrompt: string;
  titlePrefix: string;
  titleSuffix: string;
  descriptionPrefix: string;
  descriptionSuffix: string;
  filenameAsTitle: boolean;
  filenameOnlyMode: boolean;
  useExistingMetadata: boolean;
  reusableBatchKeywords: string;
}

export const DEFAULT_GENERATOR_SETTINGS: GeneratorAdvancedSettings = {
  processingMode: 'cloud-ai',
  cloudModel: 'gemini-3.5-flash-lite',
  resizeMaxDimension: 1536,
  enableLocalMetadataCache: true,
  compactPromptMode: false,
  customTitleLimit: 150,
  customDescriptionLimit: 240,
  customKeywordCount: 49,
  includeKeywords: '',
  excludeKeywords: '',
  customSystemPrompt: '',
  titlePrefix: '',
  titleSuffix: '',
  descriptionPrefix: '',
  descriptionSuffix: '',
  filenameAsTitle: false,
  filenameOnlyMode: false,
  useExistingMetadata: false,
  reusableBatchKeywords: '',
};

export function humanizeFilenameToTitle(filename: string): string {
  const withoutExt = (filename || 'stock-asset')
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!withoutExt) return 'Commercial Stock Visual Asset';
  return withoutExt
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function extractExistingXmpMetadataFromText(rawText: string): {
  title?: string;
  description?: string;
  keywords: string[];
} {
  if (!rawText || !rawText.includes('<x:xmpmeta')) {
    return { keywords: [] };
  }
  const titleMatch = rawText.match(/<dc:title>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>[\s\S]*?<\/dc:title>/i);
  const descMatch = rawText.match(
    /<dc:description>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>[\s\S]*?<\/dc:description>/i
  );
  const subjectBlock = rawText.match(/<dc:subject>([\s\S]*?)<\/dc:subject>/i);
  const keywords: string[] = [];
  if (subjectBlock && subjectBlock[1]) {
    const liMatches = subjectBlock[1].matchAll(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/gi);
    for (const m of liMatches) {
      const cleaned = cleanKeyword(m[1]);
      if (cleaned) keywords.push(cleaned);
    }
  }
  return {
    title: titleMatch?.[1]?.trim(),
    description: descMatch?.[1]?.trim(),
    keywords,
  };
}

export function applyGeneratorSettingsToMetadata(
  base: StockMetadataResult,
  settings: GeneratorAdvancedSettings,
  filename: string,
  existingEmbedded?: { title?: string; description?: string; keywords?: string[] }
): StockMetadataResult {
  let title = base.title;
  let description = base.description;

  if (settings.useExistingMetadata && existingEmbedded) {
    if ((!title || title.length < 5) && existingEmbedded.title && existingEmbedded.title.length >= 5) {
      title = existingEmbedded.title;
    }
    if (
      (!description || description.length < 10) &&
      existingEmbedded.description &&
      existingEmbedded.description.length >= 10
    ) {
      description = existingEmbedded.description;
    }
  }

  if (settings.filenameAsTitle || settings.filenameOnlyMode) {
    title = humanizeFilenameToTitle(filename);
  }

  if (settings.titlePrefix.trim()) {
    const pre = settings.titlePrefix.trim();
    if (!title.toLowerCase().startsWith(pre.toLowerCase())) {
      title = `${pre} ${title}`.trim();
    }
  }

  if (settings.titleSuffix.trim()) {
    const suf = settings.titleSuffix.trim();
    if (!title.toLowerCase().endsWith(suf.toLowerCase())) {
      title = `${title} ${suf}`.trim();
    }
  }

  if (settings.customTitleLimit > 15 && title.length > settings.customTitleLimit) {
    title = title.slice(0, settings.customTitleLimit).trim();
  }

  if (settings.descriptionPrefix.trim()) {
    const pre = settings.descriptionPrefix.trim();
    if (!description.toLowerCase().startsWith(pre.toLowerCase())) {
      description = `${pre} ${description}`.trim();
    }
  }

  if (settings.descriptionSuffix.trim()) {
    const suf = settings.descriptionSuffix.trim();
    if (!description.toLowerCase().endsWith(suf.toLowerCase())) {
      description = `${description} ${suf}`.trim();
    }
  }

  if (
    settings.customDescriptionLimit > 30 &&
    description.length > settings.customDescriptionLimit
  ) {
    description = description.slice(0, settings.customDescriptionLimit).trim();
  }

  // Merge included, reusable batch, existing embedded, and base keywords
  const includeList = settings.includeKeywords
    .split(',')
    .map((k) => cleanKeyword(k))
    .filter(Boolean);
  const reusableList = settings.reusableBatchKeywords
    .split(',')
    .map((k) => cleanKeyword(k))
    .filter(Boolean);
  const existingKw =
    settings.useExistingMetadata && existingEmbedded?.keywords ? existingEmbedded.keywords : [];

  const excludeSet = new Set(
    settings.excludeKeywords
      .split(',')
      .map((k) => cleanKeyword(k))
      .filter(Boolean)
  );

  // Keep the image's Top 10 most important visual keywords in positions #1-#10
  // Explicit includeKeywords go first (if user specified any), followed by the image's Top 10 primary keywords,
  // then reusableBatchKeywords, existing XMP tags, and remaining keywords (#11-#49).
  const topPrimaryFromImage = base.keywords.slice(0, 10);
  const remainingFromImage = base.keywords.slice(10);

  const combinedCandidates = [
    ...includeList,
    ...topPrimaryFromImage,
    ...reusableList,
    ...existingKw,
    ...remainingFromImage,
  ].filter((k) => !excludeSet.has(cleanKeyword(k)));

  const targetCount = Math.max(5, Math.min(80, settings.customKeywordCount || 49));
  const normalizedKeywords = normalizeKeywordsToCount(combinedCandidates, targetCount, {
    title,
    description,
    category: base.category,
    contentType: base.contentType,
  }).filter((k) => !excludeSet.has(k));

  return {
    ...base,
    title,
    description,
    keywords: normalizedKeywords,
  };
}

export interface ImageVisualProfile {
  dominantColors?: string[];
  lightingDescriptor?: string;
  compositionDescriptor?: string;
  atmosphereDescriptor?: string;
}

const CATEGORY_UNIQUE_KEYWORD_POOLS: Record<AdobeStockCategory, string[]> = {
  Landscapes: [
    'alpine peak', 'mountain ridge', 'glacial lake', 'golden hour', 'alpenglow',
    'water reflection', 'dawn sky', 'horizon line', 'wilderness', 'scenic vista',
    'tranquil water', 'mountain range', 'natural light', 'morning mist', 'dramatic sky',
    'pristine nature', 'rugged terrain', 'outdoor scenery', 'calm surface', 'twilight glow',
    'panoramic view', 'untouched nature', 'valley', 'high altitude', 'atmospheric depth',
    'peaceful landscape', 'distant hills', 'natural reflection', 'sunrise light', 'copy space',
    'no people', 'environmental beauty', 'backcountry', 'mountain silhouette', 'clear sky',
  ],
  Drinks: [
    'artisan espresso', 'coffee crema', 'stoneware mug', 'ceramic cup', 'freshly brewed',
    'dark roast', 'roasted coffee', 'oak tabletop', 'rustic wood grain', 'overhead flat lay',
    'barista craft', 'morning ritual', 'cafe table', 'hot beverage', 'ceramic saucer',
    'warm earth tones', 'aromatic drink', 'handcrafted pottery', 'minimalist tableware', 'coffeehouse',
    'caffeine', 'top down view', 'natural wood surface', 'specialty coffee', 'beverage photography',
    'cozy atmosphere', 'textured ceramic', 'espresso shot', 'culinary still life', 'copy space',
    'no people', 'indoor studio light', 'warm shadows', 'organic texture', 'refreshment',
  ],
  Food: [
    'artisan espresso', 'culinary flat lay', 'stoneware ceramic', 'rustic wooden table', 'warm oak grain',
    'freshly prepared', 'gourmet presentation', 'organic ingredients', 'handmade tableware', 'overhead view',
    'natural texture', 'warm studio lighting', 'culinary craft', 'appetizing detail', 'table setting',
    'kitchen surface', 'rich aroma', 'handcrafted mug', 'minimalist styling', 'food photography',
    'earthy palette', 'morning beverage', 'cafe culture', 'close up detail', 'tactile surface',
    'still life composition', 'soft shadow', 'gastronomy', 'wooden board', 'copy space',
    'no people', 'authentic material', 'hospitality', 'artisan quality', 'dining aesthetic',
  ],
  Technology: [
    'connected nodes', 'hexagonal network', 'data constellation', 'glowing pathways', 'digital topology',
    'neural network', 'cybersecurity mesh', 'distributed system', 'cloud architecture', 'data visualization',
    'teal and violet', 'deep navy backdrop', 'luminous geometry', 'information flow', 'network node',
    'futuristic interface', 'quantum computing', 'abstract polygon', 'digital connectivity', 'tech innovation',
    'algorithmic pattern', 'telecommunications', 'system link', 'blockchain structure', 'cybernetic grid',
    'geometric vector', 'neon accent', 'modern technology', 'virtual infrastructure', 'data stream',
    'network graph', 'high contrast glow', 'synthetic geometry', 'clean lines', 'copy space',
  ],
  Architecture: [
    'architectural facade', 'structural geometry', 'modernist design', 'concrete and glass', 'spatial symmetry',
    'leading lines', 'urban perspective', 'daylight shadow', 'minimalist structure', 'building exterior',
    'interior volume', 'linear rhythm', 'contemporary building', 'textured surface', 'architectural detail',
    'geometric elevation', 'natural illumination', 'perspective angle', 'structural form', 'clean lines',
    'built environment', 'design precision', 'monumental scale', 'material contrast', 'skyline view',
  ],
  Business: [
    'executive workspace', 'strategic planning', 'professional desk', 'modern office', 'collaborative workflow',
    'corporate environment', 'financial growth', 'minimalist stationery', 'clean desk setup', 'leadership concept',
    'productive atmosphere', 'natural window light', 'contemporary workspace', 'business analytics', 'organization',
    'entrepreneurship', 'focused work', 'architectural office', 'neutral palette', 'copy space',
  ],
  Animals: [
    'wildlife portrait', 'natural habitat', 'fine fur detail', 'alert posture', 'shallow depth of field',
    'animal behavior', 'organic plumage', 'eye contact', 'wild fauna', 'biodiversity',
    'soft bokeh background', 'outdoor telephoto', 'untamed nature', 'natural camouflage', 'zoological study',
  ],
  'The Environment': [
    'ecological balance', 'sustainable future', 'renewable ecosystem', 'clean atmosphere', 'natural conservation',
    'environmental stewardship', 'organic habitat', 'earth preservation', 'climate resilience', 'green foliage',
    'pristine watershed', 'sunlit canopy', 'biodiverse landscape', 'fresh air', 'natural cycle',
  ],
  'States of Mind': [
    'inner tranquility', 'mindful solitude', 'contemplative mood', 'serene atmosphere', 'emotional clarity',
    'peaceful reflection', 'calm balance', 'introspective light', 'quiet stillness', 'mental wellness',
    'zen simplicity', 'soothing tones', 'harmonious space', 'gentle illumination', 'meditative pause',
  ],
  'Graphic Resources': [
    'geometric tessellation', 'abstract backdrop', 'layered gradient', 'vector ornament', 'seamless texture',
    'minimalist pattern', 'color harmony', 'modern graphic', 'clean negative space', 'decorative motif',
    'digital canvas', 'visual rhythm', 'balanced contrast', 'contemporary design', 'copy space',
  ],
  'Hobbies and Leisure': [
    'creative pastime', 'artisan craftwork', 'weekend relaxation', 'hands-on hobby', 'tactile tools',
    'personal project', 'warm ambient light', 'leisure activity', 'studio table', 'authentic detail',
  ],
  Industry: [
    'precision engineering', 'industrial machinery', 'brushed steel texture', 'automated assembly', 'manufacturing floor',
    'mechanical detail', 'structural metalwork', 'technical workshop', 'high-tolerance gear', 'industrial lighting',
  ],
  Lifestyle: [
    'authentic daily moment', 'warm natural light', 'minimalist home', 'relaxed living', 'organic textures',
    'contemporary lifestyle', 'cozy interior', 'unposed atmosphere', 'calm routine', 'invited warmth',
    'tactile materials', 'soft daylight', 'lived-in comfort', 'harmonious interior', 'copy space',
  ],
  People: [
    'authentic expression', 'natural skin tones', 'environmental portrait', 'candid gesture', 'catchlight eyes',
    'shallow focus', 'soft key light', 'human connection', 'genuine posture', 'contemporary wardrobe',
  ],
  'Plants and Flowers': [
    'botanical macro', 'delicate petal veins', 'dewy foliage', 'organic chlorophyll', 'floral symmetry',
    'natural backlight', 'garden specimen', 'velvety bloom', 'botanical study', 'soft green bokeh',
  ],
  'Culture and Religion': [
    'heritage architecture', 'traditional craftsmanship', 'sacred geometry', 'ceremonial detail', 'cultural symbolism',
    'historic patina', 'spiritual tranquility', 'artisanal carving', 'warm candlelight', 'timeless tradition',
  ],
  Science: [
    'laboratory precision', 'molecular geometry', 'optical refraction', 'research apparatus', 'microscopic structure',
    'scientific visualization', 'clean clinical light', 'experimental data', 'analytical focus', 'innovation',
  ],
  'Social Issues': [
    'community resilience', 'humanitarian focus', 'civic engagement', 'global awareness', 'urban contrast',
    'documentary realism', 'social solidarity', 'environmental impact', 'public space', 'authentic narrative',
  ],
  Sports: [
    'athletic momentum', 'dynamic motion blur', 'peak physical form', 'stadium lighting', 'competitive focus',
    'kinetic energy', 'endurance training', 'crisp action freeze', 'outdoor arena', 'muscular tension',
  ],
  Transport: [
    'aerodynamic profile', 'modern transit', 'motion lines', 'highway perspective', 'metallic reflection',
    'urban mobility', 'infrastructure network', 'transportation hub', 'sleek bodywork', 'leading road',
  ],
  Travel: [
    'iconic destination', 'coastal horizon', 'historic streetscape', 'golden hour travel', 'cultural landmark',
    'scenic overlook', 'wanderlust vista', 'local architecture', 'vibrant atmosphere', 'panoramic journey',
  ],
};

export function generateLocalHeuristicMetadata(input: {
  filename: string;
  mimeType: string;
  width?: number;
  height?: number;
  contributorNotes?: string;
  settings: GeneratorAdvancedSettings;
  existingEmbedded?: { title?: string; description?: string; keywords?: string[] };
  visualProfile?: ImageVisualProfile;
}): StockMetadataResult {
  const isVideo = isVideoMimeOrFilename(input.mimeType, input.filename);
  const isVector = input.mimeType.includes('svg') || input.filename.toLowerCase().endsWith('.svg');
  const lowerName = input.filename.toLowerCase();
  const notesClean = (input.contributorNotes || '').trim();
  const humanized = humanizeFilenameToTitle(input.filename);
  const combinedText = `${humanized} ${notesClean}`.toLowerCase();

  const isIllustrationHint =
    !isVideo &&
    !isVector &&
    (/illustration|abstract|network|node|geometric|vector|polygon|cyber|neon|render/.test(
      combinedText
    ) ||
      lowerName.endsWith('.png'));

  const contentType: ContentType = isVideo
    ? 'Video'
    : isVector
    ? 'Vector'
    : isIllustrationHint
    ? 'Illustration'
    : 'Photo';

  // Determine specific category from subject tokens
  let category: AdobeStockCategory = 'Lifestyle';
  if (/mountain|alpine|lake|forest|sunset|sunrise|nature|beach|landscape|sky|ocean|peak|glacier|tarn/.test(combinedText)) {
    category = 'Landscapes';
  } else if (/tech|cyber|data|computer|ai|code|robot|digital|abstract|neon|network|node|hexagonal/.test(combinedText)) {
    category = 'Technology';
  } else if (/coffee|tea|latte|espresso|drink|beverage|cocktail|juice|cup|mug/.test(combinedText)) {
    category = 'Drinks';
  } else if (/food|meal|fruit|kitchen|culinary|dish|bakery|bread|wooden table|ceramic/.test(combinedText)) {
    category = 'Food';
  } else if (/business|office|finance|meeting|work|corporate|desk|executive/.test(combinedText)) {
    category = 'Business';
  } else if (/vector|icon|pattern|background|texture|graphic|ornament/.test(combinedText)) {
    category = 'Graphic Resources';
  } else if (/building|architecture|city|interior|house|bridge|facade/.test(combinedText)) {
    category = 'Architecture';
  } else if (/flower|plant|leaf|botanical|garden|petal|tree/.test(combinedText)) {
    category = 'Plants and Flowers';
  } else if (/animal|wildlife|bird|cat|dog|lion|horse/.test(combinedText)) {
    category = 'Animals';
  } else if (/travel|destination|coast|island|landmark|temple/.test(combinedText)) {
    category = 'Travel';
  }

  // Determine aspect orientation phrase
  const w = input.width || 1920;
  const h = input.height || 1080;
  const orientationPhrase =
    w > h * 1.2
      ? 'Wide Horizontal Composition'
      : h > w * 1.2
      ? 'Vertical Portrait Framing'
      : 'Balanced Square Framing';

  const colorsPhrase =
    input.visualProfile?.dominantColors && input.visualProfile.dominantColors.length > 0
      ? input.visualProfile.dominantColors.slice(0, 2).join(' and ')
      : '';
  const lightingPhrase = input.visualProfile?.lightingDescriptor || '';

  // Construct a distinctive, content-specific title that reflects the uniqueness of the visual content
  let uniqueTitle = input.existingEmbedded?.title || '';
  let uniqueDescription = input.existingEmbedded?.description || '';
  let domainKeywords: string[] = [];

  if (!uniqueTitle) {
    if (/alpine|mountain/.test(combinedText) && /lake|sunrise|dawn|landscape/.test(combinedText)) {
      uniqueTitle =
        'Golden Alpenglow Sunrise Reflecting Across Still Alpine Mountain Lake and Jagged Peaks';
      uniqueDescription =
        'Serene high-altitude alpine lake at dawn capturing warm golden and indigo mountain reflections across glass-calm water with clean sky copy space.';
      domainKeywords = [
        'alpine lake', 'mountain sunrise', 'golden hour', 'alpenglow', 'water reflection',
        'jagged peaks', 'mountain range', 'dawn sky', 'tranquil water', 'wilderness vista',
        'glacial tarn', 'serene landscape', 'indigo twilight', 'amber horizon', 'calm surface',
        'pristine nature', 'scenic mountain', 'high altitude', 'outdoor wilderness', 'copy space',
      ];
    } else if (/espresso|coffee|latte/.test(combinedText) && /ceramic|cup|mug|artisan|wood/.test(combinedText)) {
      uniqueTitle =
        'Overhead Artisan Espresso with Velvety Crema in Handmade Stoneware Cup on Warm Oak Table';
      uniqueDescription =
        'Top-down studio flat lay of freshly brewed dark roast espresso featuring rich golden-brown crema in a handcrafted ceramic mug resting on textured oak wood.';
      domainKeywords = [
        'artisan espresso', 'coffee crema', 'stoneware mug', 'ceramic cup', 'warm oak table',
        'overhead flat lay', 'freshly brewed', 'dark roast coffee', 'rustic wood grain', 'ceramic saucer',
        'barista craft', 'morning coffee ritual', 'handcrafted pottery', 'cafe table', 'hot beverage',
        'top down view', 'minimalist tableware', 'specialty coffee', 'warm earth tones', 'copy space',
      ];
    } else if (/network|data|node|abstract|geometric/.test(combinedText)) {
      uniqueTitle =
        'Interconnected Hexagonal Data Network Nodes Glowing in Luminous Teal Violet and Deep Navy';
      uniqueDescription =
        'Futuristic digital network illustration showcasing connected geometric constellation nodes and glowing data pathways across a deep indigo and teal backdrop.';
      domainKeywords = [
        'data network', 'connected nodes', 'hexagonal grid', 'digital constellation', 'glowing pathways',
        'teal and violet', 'deep navy background', 'network topology', 'data visualization', 'neural network',
        'cybersecurity mesh', 'distributed cloud', 'abstract geometry', 'information technology', 'futuristic interface',
        'telecommunications', 'polygon network', 'system architecture', 'digital connectivity', 'vector illustration',
      ];
    } else {
      // Craft a unique, descriptive title and description for any uploaded user image
      const cleanedNotes = notesClean
        .replace(/\.$/, '')
        .replace(/^(showing|featuring|image of|photo of)\s+/i, '');

      const modifierParts: string[] = [];
      if (lightingPhrase) modifierParts.push(lightingPhrase);
      if (colorsPhrase) modifierParts.push(`in ${colorsPhrase} Tones`);
      const modifierSuffix =
        modifierParts.length > 0
          ? ` with ${modifierParts.join(' ')}`
          : ` in ${orientationPhrase}`;

      uniqueTitle =
        cleanedNotes.length > 12 &&
        !input.settings.filenameAsTitle &&
        !input.settings.filenameOnlyMode
          ? `${humanized} — ${cleanedNotes.slice(0, 95)}`
          : `${humanized}${modifierSuffix}`;

      const visualDetailClause = [
        lightingPhrase ? `illuminated by ${lightingPhrase.toLowerCase()}` : 'captured with balanced natural lighting',
        colorsPhrase ? `highlighting ${colorsPhrase.toLowerCase()} color harmony` : 'highlighting crisp surface textures',
        input.visualProfile?.compositionDescriptor
          ? input.visualProfile.compositionDescriptor.toLowerCase()
          : `${orientationPhrase.toLowerCase()} and clear focal separation`,
      ].join(', ');

      uniqueDescription = `${humanized}${
        cleanedNotes ? ` featuring ${cleanedNotes.toLowerCase()}` : ''
      }, ${visualDetailClause}.`;
    }
  }

  if (!uniqueDescription) {
    uniqueDescription = `${uniqueTitle}. Detailed visual composition with authentic surface textures, balanced lighting contrast, and clear subject definition.`;
  }

  const seedWords = combinedText
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));

  const visualColorKeywords = (input.visualProfile?.dominantColors || []).map((c) =>
    c.toLowerCase()
  );

  const combinedInitialKeywords = [
    ...domainKeywords,
    ...seedWords,
    ...visualColorKeywords,
    ...(CATEGORY_UNIQUE_KEYWORD_POOLS[category] || []),
  ];

  const rawResult: StockMetadataResult = {
    title: uniqueTitle,
    description: uniqueDescription,
    keywords: combinedInitialKeywords,
    category,
    contentType,
    generativeAIDisclosure: {
      isLikelyGenerativeAI:
        contentType === 'Illustration' ||
        /ai|render|illustration|synthetic|generative|neon|vector/.test(combinedText),
      confidence: 'Medium',
      suggestion:
        'Check the Generative AI disclosure checkbox if AI generation or generative fill tools were used in creating this asset.',
      checklistNote: 'Verify model and property releases before submitting to marketplaces.',
    },
    aiPrompt: buildImageToPromptFromMetadata({
      title: uniqueTitle,
      description: uniqueDescription,
      keywords: combinedInitialKeywords,
      contentType,
    }),
    isEditorial: false,
    hasRecognizablePeople: false,
    hasRecognizableProperty: false,
    modelReleaseStatus: 'None',
    propertyReleaseStatus: 'Not Required',
    releaseNotes: '',
  };

  return applyGeneratorSettingsToMetadata(
    rawResult,
    input.settings,
    input.filename,
    input.existingEmbedded
  );
}

export function buildImageToPromptFromMetadata(meta: {
  title: string;
  description: string;
  keywords: string[];
  contentType: ContentType;
}): string {
  const mediumLabel =
    meta.contentType === 'Vector'
      ? 'Clean scalable flat vector illustration'
      : meta.contentType === 'Illustration'
      ? 'High-detail digital art illustration'
      : meta.contentType === 'Video'
      ? 'Cinematic 4K stock footage frame'
      : 'Ultra-detailed studio and editorial photograph';
  const topTerms = meta.keywords.slice(0, 12).join(', ');
  const descClean = (meta.description || meta.title).replace(/\.\s*$/, '');
  return `${mediumLabel} of ${descClean}. Distinctive visual elements: ${topTerms}. Balanced lighting, authentic texture detail, crisp focal clarity.`;
}

export interface ImageToPromptResult {
  detailedDescription: string;
  mainSubject: string;
  composition: string;
  cameraAngle: string;
  lighting: string;
  colors: string;
  artStyle: string;
  background: string;
  materialsAndTextures: string;
  masterPrompt: string;
}

export function buildFallbackImageToPromptResult(
  meta: StockMetadataResult
): ImageToPromptResult {
  const topSubjects = meta.keywords.slice(0, 4).join(', ') || meta.title;
  const styleLabel =
    meta.contentType === 'Vector'
      ? 'Clean scalable flat vector illustration with crisp geometric edges'
      : meta.contentType === 'Illustration'
      ? 'High-resolution digital concept illustration with refined painterly shading'
      : 'Photorealistic editorial and studio photography';

  return {
    detailedDescription: meta.description,
    mainSubject: `${meta.title} (${topSubjects})`,
    composition: 'Balanced rule-of-thirds framing with clean negative copy space',
    cameraAngle: 'Eye-level medium shot with crisp depth-of-field separation',
    lighting: 'Soft directional key lighting with balanced highlights and subtle rim light',
    colors: `Harmonious color palette featuring ${meta.keywords.slice(4, 9).join(', ') || 'rich natural tones'}`,
    artStyle: styleLabel,
    background: 'Clean contextual backdrop complementing the primary subject without visual clutter',
    materialsAndTextures: 'Authentic physical surface textures, crisp edges, and high micro-contrast detail',
    masterPrompt: meta.aiPrompt || buildImageToPromptFromMetadata(meta),
  };
}

export interface SessionHistoryItem {
  id: string;
  timestamp: string;
  filename: string;
  fileSize: number;
  imageDataUrl: string;
  mimeType: string;
  keywordStyle: KeywordStyle;
  contributorNotes: string;
  metadata: StockMetadataResult;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'up', 'about', 'into', 'over', 'after', 'is', 'are', 'was', 'were',
  'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'this', 'that',
  'these', 'those', 'it', 'its', 'as', 'such', 'can', 'will', 'showing', 'shows',
  'featuring', 'features', 'image', 'picture', 'very', 'more', 'most', 'other',
  'some', 'any', 'each', 'both', 'through', 'during', 'before', 'under', 'between',
  'across', 'beneath', 'resting', 'capturing', 'showcasing', 'rendered',
]);

const GENERIC_BOILERPLATE_TOKENS = new Set([
  'commercial',
  'stock',
  'factual',
  'format',
  'high-resolution',
  'media',
  'asset',
  'imagery',
  'representation',
]);

const BANNED_TRADEMARKS = new Set([
  'adidas', 'apple', 'iphone', 'ipad', 'macbook', 'nike', 'gucci', 'prada', 'rolex',
  'ferrari', 'porsche', 'tesla', 'coca-cola', 'pepsi', 'starbucks', 'mcdonalds',
  'disney', 'marvel', 'lego', 'sony', 'playstation', 'xbox', 'nintendo', 'canon',
  'nikon', 'leica', 'adobe', 'photoshop', 'illustrator', 'midjourney', 'dall-e',
]);

const COMPOSITIONAL_FALLBACK_POOL = [
  'natural light',
  'copy space',
  'no people',
  'selective focus',
  'depth of field',
  'surface texture',
  'color harmony',
  'visual balance',
  'clean background',
  'fine detail',
  'ambient lighting',
  'focal point',
  'spatial composition',
  'tonal contrast',
  'organic form',
  'geometric balance',
  'crisp focus',
  'directional light',
  'layered depth',
  'perspective view',
  'minimalist framing',
  'studio lighting',
  'atmospheric mood',
  'tactile detail',
  'shadow play',
  'highlight detail',
  'warm tones',
  'cool tones',
  'modern aesthetic',
  'visual clarity',
  'horizontal framing',
  'wide angle',
  'close up detail',
  'macro texture',
  'authentic detail',
  'contemporary style',
  'refined composition',
  'calm atmosphere',
  'vibrant palette',
  'natural texture',
  'artistic framing',
  'editorial quality',
  'creative concept',
  'distinctive style',
  'balanced exposure',
  'sharpness',
  'daylight',
  'outdoor scene',
  'indoor setting',
];

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function validateImageFile(
  file: { name: string; type: string; size: number },
  maxSizeBytes: number = MAX_FILE_SIZE_BYTES
): { valid: boolean; error?: string } {
  if (!file || !file.name) {
    return { valid: false, error: 'No image or video file provided.' };
  }

  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasValidMime = ALLOWED_MIME_TYPES.includes((file.type || '').toLowerCase());

  if (!hasValidExt && !hasValidMime) {
    return {
      valid: false,
      error:
        'Unsupported file format. Please upload a JPG, JPEG, PNG, WEBP, SVG, TIFF, MP4, WEBM, or MOV file.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'The selected file is empty (0 bytes).' };
  }

  if (file.size > maxSizeBytes) {
    const maxMb = Math.round(maxSizeBytes / (1024 * 1024));
    return {
      valid: false,
      error: `File size (${formatFileSize(file.size)}) exceeds the ${maxMb} MB maximum limit.`,
    };
  }

  return { valid: true };
}

export function cleanKeyword(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/^(?:#?\d+[.):\-\s]+|[-•*]\s+)/, '')
    .replace(/["'`#;|/\\()[\]{}<>!?.,:+*=~^&$@%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function sanitizeCategory(rawCategory?: string): AdobeStockCategory {
  if (!rawCategory) return 'Lifestyle';
  const normalized = rawCategory.trim().toLowerCase();
  const exact = ADOBE_STOCK_CATEGORIES.find((c) => c.toLowerCase() === normalized);
  if (exact) return exact;
  const partial = ADOBE_STOCK_CATEGORIES.find(
    (c) => normalized.includes(c.toLowerCase()) || c.toLowerCase().includes(normalized)
  );
  return partial || 'Lifestyle';
}

export function sanitizeContentType(rawType?: string): ContentType {
  if (!rawType) return 'Photo';
  const normalized = rawType.trim().toLowerCase();
  if (normalized.includes('video') || normalized.includes('footage')) return 'Video';
  if (normalized.includes('vector')) return 'Vector';
  if (normalized.includes('illustration') || normalized.includes('render') || normalized.includes('drawing')) {
    return 'Illustration';
  }
  return 'Photo';
}

const NON_TOP10_GENERIC_PATTERNS = [
  /\bbackground\b/i,
  /\bbackdrop\b/i,
  /\bcopy space\b/i,
  /\bnegative space\b/i,
  /\bno people\b/i,
  /\bnobody\b/i,
  /\bminimalist\b/i,
  /\bsimplicity\b/i,
  /\bclean lines\b/i,
  /\bshadow\b/i,
  /\btable surface\b/i,
  /\bsurface texture\b/i,
  /\bmatte texture\b/i,
  /\bsmooth surface\b/i,
  /\bwarm tones\b/i,
  /\bcool tones\b/i,
  /\bambient lighting\b/i,
  /\beven lighting\b/i,
  /\bnatural light\b/i,
  /\bstudio light\b/i,
  /\bselective focus\b/i,
  /\bdepth of field\b/i,
  /\bhorizontal format\b/i,
  /\bvertical format\b/i,
  /\bfull frame\b/i,
  /\bdesign element\b/i,
  /\bcreative asset\b/i,
  /\bcommercial graphic\b/i,
  /\bgraphic resource\b/i,
  /\bgraphic design\b/i,
  /\bdigital art\b/i,
  /\bmodern vector\b/i,
  /\binterior element\b/i,
  /\bworkspace decor\b/i,
  /\bhome comfort\b/i,
  /\brelaxing atmosphere\b/i,
  /\bcozy setting\b/i,
  /\bdaily routine\b/i,
  /\bcolor block\b/i,
];

export function isGenericSecondaryKeyword(kw: string): boolean {
  const cleaned = cleanKeyword(kw);
  if (!cleaned) return true;
  if (COMPOSITIONAL_FALLBACK_POOL.includes(cleaned)) return true;
  return NON_TOP10_GENERIC_PATTERNS.some((re) => re.test(cleaned));
}

/**
 * Ensures the FIRST 10 KEYWORDS (#1 to #10) are strictly the most important,
 * highest-search-weight primary subject keywords for the image.
 * Moves generic background/framing/lighting/design filler out of #1-#10 and
 * promotes core subject keywords matching the visual title & primary nouns into #1-#10.
 */
export function prioritizeTop10Keywords(
  keywords: string[],
  context?: {
    title?: string;
    description?: string;
    category?: string;
  }
): string[] {
  if (keywords.length <= 10 || !context?.title) {
    return keywords;
  }

  const titleWords = new Set(
    (context.title || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          !STOPWORDS.has(w) &&
          !GENERIC_BOILERPLATE_TOKENS.has(w) &&
          ![
            'background',
            'backdrop',
            'minimalist',
            'design',
            'modern',
            'graphic',
            'texture',
            'surface',
            'lighting',
            'ambient',
            'warm',
            'cool',
            'soft',
            'smooth',
            'clean',
            'flat',
            'solid',
            'color',
            'tone',
            'tones',
            'style',
            'concept',
            'scene',
            'view',
            'shot',
          ].includes(w)
      )
  );

  const highPrioritySubject: string[] = [];
  const standardSubject: string[] = [];
  const secondaryCompositional: string[] = [];

  for (let i = 0; i < keywords.length; i++) {
    const kw = keywords[i];
    const isGeneric = isGenericSecondaryKeyword(kw);
    if (isGeneric) {
      secondaryCompositional.push(kw);
      continue;
    }

    const kwTokens = kw.split(/\s+/);
    const matchesTitleSubject =
      titleWords.size > 0 && kwTokens.some((t) => titleWords.has(t));

    // Keep top-ranked subject keywords and title-matching primary nouns at the very front (#1-#10)
    if (matchesTitleSubject || (i < 12 && highPrioritySubject.length < 10)) {
      highPrioritySubject.push(kw);
    } else {
      standardSubject.push(kw);
    }
  }

  return [...highPrioritySubject, ...standardSubject, ...secondaryCompositional];
}

export function promoteKeywordToTop10(keywords: string[], fromIndex: number): string[] {
  if (fromIndex <= 0 || fromIndex >= keywords.length) return keywords;
  const copy = [...keywords];
  const [target] = copy.splice(fromIndex, 1);
  // Insert at position #1 (index 0) so the user can immediately put their most important keyword first
  copy.unshift(target);
  return copy;
}

export function normalizeKeywordsToCount(
  rawKeywords: unknown,
  targetCount: number = MAX_KEYWORDS,
  context?: {
    title?: string;
    description?: string;
    category?: string;
    contentType?: string;
  }
): string[] {
  const list: string[] = Array.isArray(rawKeywords)
    ? rawKeywords.map((k) => String(k ?? ''))
    : typeof rawKeywords === 'string'
    ? rawKeywords.split(',')
    : [];

  const seen = new Set<string>();
  const result: string[] = [];

  const tryAdd = (candidate: string) => {
    if (result.length >= targetCount) return;
    const cleaned = cleanKeyword(candidate);
    if (!cleaned || cleaned.length < 2 || cleaned.length > 40) return;
    if (STOPWORDS.has(cleaned)) return;
    if (BANNED_TRADEMARKS.has(cleaned)) return;
    if (/^\d+$/.test(cleaned)) return;
    if (/^\d+x\d+(?:px)?$/i.test(cleaned)) return;
    if (seen.has(cleaned)) return;
    seen.add(cleaned);
    result.push(cleaned);
  };

  for (const item of list) {
    tryAdd(item);
  }

  // If more keywords are needed, pull domain-specific terms from the matched category pool first
  if (result.length < targetCount && context?.category) {
    const safeCat = sanitizeCategory(context.category);
    const catPool = CATEGORY_UNIQUE_KEYWORD_POOLS[safeCat] || [];
    for (const term of catPool) {
      if (result.length >= targetCount) break;
      tryAdd(term);
    }
  }

  if (result.length < targetCount && context) {
    const contextSources = [context.title || '', context.description || ''].join(' ');

    const words = contextSources
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          !STOPWORDS.has(w) &&
          !GENERIC_BOILERPLATE_TOKENS.has(w) &&
          !BANNED_TRADEMARKS.has(w) &&
          !/^\d+x\d+(?:px)?$/i.test(w)
      );

    for (const word of words) {
      if (result.length >= targetCount) break;
      tryAdd(word);
    }

    for (let i = 0; i < words.length - 1 && result.length < targetCount; i++) {
      const bigram = `${words[i]} ${words[i + 1]}`;
      tryAdd(bigram);
    }
  }

  for (const fallback of COMPOSITIONAL_FALLBACK_POOL) {
    if (result.length >= targetCount) break;
    tryAdd(fallback);
  }

  const sliced = result.slice(0, targetCount);
  return context?.title ? prioritizeTop10Keywords(sliced, context) : sliced;
}

export function normalizeAndEnsure49Keywords(
  rawKeywords: unknown,
  context?: {
    title?: string;
    description?: string;
    category?: string;
    contentType?: string;
  }
): string[] {
  return normalizeKeywordsToCount(rawKeywords, MAX_KEYWORDS, context);
}

export function deduplicateKeywordsList(keywords: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const k of keywords) {
    const cleaned = cleanKeyword(k);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
}

export function addKeywordToList(
  keywords: string[],
  rawNewKeyword: string,
  maxLimit: number = MAX_KEYWORDS
): { keywords: string[]; error?: string } {
  if (keywords.length >= maxLimit) {
    return {
      keywords,
      error: `Maximum of ${maxLimit} keywords reached. Remove a keyword before adding a new one.`,
    };
  }

  const cleaned = cleanKeyword(rawNewKeyword);
  if (!cleaned || cleaned.length < 2) {
    return {
      keywords,
      error: 'Please enter a valid keyword (at least 2 characters).',
    };
  }

  if (BANNED_TRADEMARKS.has(cleaned)) {
    return {
      keywords,
      error: `"${cleaned}" is a protected trademark or brand name and is not permitted on Adobe Stock.`,
    };
  }

  const exists = keywords.some((k) => k.toLowerCase() === cleaned);
  if (exists) {
    return {
      keywords,
      error: `Keyword "${cleaned}" is already in your list.`,
    };
  }

  return { keywords: [...keywords, cleaned] };
}

export function removeKeywordFromList(keywords: string[], index: number): string[] {
  if (index < 0 || index >= keywords.length) return keywords;
  return keywords.filter((_, idx) => idx !== index);
}

export function updateKeywordInList(
  keywords: string[],
  index: number,
  rawUpdated: string
): { keywords: string[]; error?: string } {
  if (index < 0 || index >= keywords.length) {
    return { keywords, error: 'Invalid keyword index.' };
  }

  const cleaned = cleanKeyword(rawUpdated);
  if (!cleaned || cleaned.length < 2) {
    return { keywords, error: 'Keyword must be at least 2 characters.' };
  }

  if (BANNED_TRADEMARKS.has(cleaned)) {
    return {
      keywords,
      error: `"${cleaned}" is a protected trademark and cannot be used.`,
    };
  }

  const duplicateIndex = keywords.findIndex((k, idx) => idx !== index && k.toLowerCase() === cleaned);
  if (duplicateIndex !== -1) {
    return {
      keywords,
      error: `Duplicate keyword "${cleaned}" already exists at position #${duplicateIndex + 1}.`,
    };
  }

  const next = [...keywords];
  next[index] = cleaned;
  return { keywords: next };
}

export function moveKeywordInList(
  keywords: string[],
  fromIndex: number,
  toIndex: number
): string[] {
  if (
    fromIndex < 0 ||
    fromIndex >= keywords.length ||
    toIndex < 0 ||
    toIndex >= keywords.length ||
    fromIndex === toIndex
  ) {
    return keywords;
  }
  const next = [...keywords];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function formatKeywordsCommaSeparated(keywords: string[]): string {
  return keywords.join(', ');
}

export function escapeCsvField(value: string): string {
  const safe = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (safe.includes('"') || safe.includes(',') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return `"${safe}"`;
}

export function formatMetadataAsCSV(metadata: StockMetadataResult, filename: string): string {
  const headers = [
    'Filename',
    'Title',
    'Description',
    'Keywords',
    'Category',
    'Content Type',
    'Generative AI',
  ];

  const row = [
    escapeCsvField(filename || 'untitled.jpg'),
    escapeCsvField(metadata.title),
    escapeCsvField(metadata.description),
    escapeCsvField(formatKeywordsCommaSeparated(metadata.keywords)),
    escapeCsvField(metadata.category),
    escapeCsvField(metadata.contentType),
    escapeCsvField(metadata.generativeAIDisclosure.isLikelyGenerativeAI ? 'Yes' : 'No'),
  ];

  return `${headers.join(',')}\n${row.join(',')}\n`;
}

export function formatAllMetadataText(metadata: StockMetadataResult, filename: string): string {
  return [
    `Filename: ${filename}`,
    `Title: ${metadata.title}`,
    `Description: ${metadata.description}`,
    `Category: ${metadata.category}`,
    `Content Type: ${metadata.contentType}`,
    `Editorial Flag: ${metadata.isEditorial ? 'Yes (Editorial Use Only)' : 'No (Commercial License)'}`,
    `Generative AI Disclosure: ${
      metadata.generativeAIDisclosure.isLikelyGenerativeAI ? 'Yes (Created using Generative AI)' : 'No (Standard Media)'
    } — ${metadata.generativeAIDisclosure.suggestion}`,
    `Keywords (${metadata.keywords.length}/49):`,
    formatKeywordsCommaSeparated(metadata.keywords),
  ].join('\n');
}
