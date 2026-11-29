import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADOBE_STOCK_CATEGORIES,
  DEFAULT_GENERATOR_SETTINGS,
  GEMINI_MODEL_OPTIONS,
  MAX_KEYWORDS,
  validateImageFile,
  cleanKeyword,
  normalizeAndEnsure49Keywords,
  normalizeKeywordsToCount,
  addKeywordToList,
  removeKeywordFromList,
  updateKeywordInList,
  moveKeywordInList,
  formatKeywordsCommaSeparated,
  formatMetadataAsCSV,
  sanitizeCategory,
  sanitizeContentType,
  applyGeneratorSettingsToMetadata,
  generateLocalHeuristicMetadata,
  extractExistingXmpMetadataFromText,
  prioritizeTop10Keywords,
  promoteKeywordToTop10,
} from './metadataUtils';
import {
  DEFAULT_CUSTOM_CSV_TEMPLATE,
  DEFAULT_PLATFORM_PROFILES,
  adaptMetadataToPlatform,
  buildCustomTemplateCSV,
  buildPlatformBatchCSV,
  buildZedgeConciseTitle,
  buildZedgeSearchTags,
  buildZedgeSentenceDescription,
  getZedgeTagRole,
  isKeywordStuffedDescription,
  isProhibitedZedgeTag,
} from './platformProfiles';
import {
  applyBulkMetadataEdit,
  buildAllPlatformsZipBundle,
  buildBatchJSON,
  buildMultiPlatformExcelArchive,
  computeImageSignature,
} from './exportFormats';
import {
  buildFieldWriteReport,
  buildXmpPacket,
  embedXmpMetadataInImage,
} from './xmpEmbedder';
import {
  ADOBE_DISTINCT_CONTENT_GUIDELINE_URL,
  SIMILARITY_MARKETPLACE_SOURCES,
  SIMILARITY_SEARCH_MODES,
  buildBatchCurationGroups,
  buildFingerprintFromRgbVectors,
  buildMarketplaceSearchUrl,
  buildSimilaritySearchQuery,
  compareCandidateForSimilarity,
  computeFeatureVectorSimilarity,
  deriveOverallSimilarityReviewStatus,
  evaluateAdobeDistinctContentReview,
} from './similarityChecker';
import {
  ADOBE_VISUAL_SEARCH_URL,
  EXTENSION_SOURCE_FILES,
  buildCompanionExtensionZipBundle,
  buildHeuristicExtensionComparisonAnalysis,
  mapExtensionItemsToAdobeSimilarItems,
  parseAndValidateExtensionResultsPayload,
} from './chromeExtensionBridge';
import {
  DESKTOP_KEYBOARD_SHORTCUTS,
  buildDesktopLauncherZipBundle,
  buildGitHubPagesDeploymentZipBundle,
  buildGitHubPushCommands,
} from './desktopPackageBuilder';

test('ADOBE_STOCK_CATEGORIES contains all 21 official categories', () => {
  assert.equal(ADOBE_STOCK_CATEGORIES.length, 21);
  assert.ok(ADOBE_STOCK_CATEGORIES.includes('Animals'));
  assert.ok(ADOBE_STOCK_CATEGORIES.includes('The Environment'));
  assert.ok(ADOBE_STOCK_CATEGORIES.includes('States of Mind'));
  assert.ok(ADOBE_STOCK_CATEGORIES.includes('Graphic Resources'));
  assert.ok(ADOBE_STOCK_CATEGORIES.includes('Travel'));
});

test('validateImageFile accepts valid JPG, JPEG, PNG, WEBP, SVG files and rejects invalid types or sizes', () => {
  assert.deepEqual(
    validateImageFile({ name: 'studio-shot.jpg', type: 'image/jpeg', size: 1024 * 500 }),
    { valid: true }
  );
  assert.deepEqual(
    validateImageFile({ name: 'artwork.webp', type: 'image/webp', size: 2048 }),
    { valid: true }
  );
  assert.deepEqual(
    validateImageFile({ name: 'vector.svg', type: 'image/svg+xml', size: 4096 }),
    { valid: true }
  );

  const badType = validateImageFile({ name: 'document.pdf', type: 'application/pdf', size: 1024 });
  assert.equal(badType.valid, false);
  assert.ok(badType.error?.includes('Unsupported file format'));

  const emptyFile = validateImageFile({ name: 'photo.png', type: 'image/png', size: 0 });
  assert.equal(emptyFile.valid, false);

  const oversized = validateImageFile(
    { name: 'huge.jpg', type: 'image/jpeg', size: 25 * 1024 * 1024 },
    20 * 1024 * 1024
  );
  assert.equal(oversized.valid, false);
  assert.ok(oversized.error?.includes('exceeds'));
});

test('cleanKeyword strips numbering, symbols, and normalizes case', () => {
  assert.equal(cleanKeyword('1. Golden Hour'), 'golden hour');
  assert.equal(cleanKeyword('#12 MountainLandscape!'), 'mountainlandscape');
  assert.equal(cleanKeyword('  Coffee   Cup  '), 'coffee cup');
});

test('normalizeAndEnsure49Keywords deduplicates, removes trademarks, and always outputs exactly 49 unique keywords', () => {
  const raw = [
    'Coffee',
    'coffee',
    'Espresso',
    'Nike',
    'Apple',
    'Ceramic Mug',
    'Morning Light',
    'Wooden Table',
    'Steam',
    'Cafe',
  ];

  const normalized = normalizeAndEnsure49Keywords(raw, {
    title: 'Fresh hot espresso coffee in handmade ceramic mug on rustic oak table',
    description: 'Close-up studio photograph of dark roasted artisan coffee with warm morning sunlight',
    category: 'Drinks',
    contentType: 'Photo',
  });

  assert.equal(normalized.length, MAX_KEYWORDS);
  const uniqueSet = new Set(normalized);
  assert.equal(uniqueSet.size, MAX_KEYWORDS);
  assert.equal(normalized[0], 'coffee');
  assert.equal(normalized[1], 'espresso');
  assert.ok(!normalized.includes('nike'));
  assert.ok(!normalized.includes('apple'));
});

test('normalizeAndEnsure49Keywords truncates lists longer than 49 while preserving priority order', () => {
  const sixtyKeywords = Array.from({ length: 60 }, (_, idx) => `keywordtarget${idx + 1}`);
  const normalized = normalizeAndEnsure49Keywords(sixtyKeywords);
  assert.equal(normalized.length, 49);
  assert.equal(normalized[0], 'keywordtarget1');
  assert.equal(normalized[48], 'keywordtarget49');
});

test('keyword list manipulation enforces max limit and prevents duplicates', () => {
  const initial = ['mountain', 'sunrise', 'alpine'];
  const dupResult = addKeywordToList(initial, 'Mountain');
  assert.ok(dupResult.error?.includes('already in your list'));
  assert.equal(dupResult.keywords.length, 3);

  const added = addKeywordToList(initial, 'Glacier Peak');
  assert.equal(added.error, undefined);
  assert.deepEqual(added.keywords, ['mountain', 'sunrise', 'alpine', 'glacier peak']);

  const updated = updateKeywordInList(added.keywords, 1, 'Golden Dawn');
  assert.equal(updated.error, undefined);
  assert.equal(updated.keywords[1], 'golden dawn');

  const moved = moveKeywordInList(updated.keywords, 3, 0);
  assert.equal(moved[0], 'glacier peak');

  const removed = removeKeywordFromList(moved, 0);
  assert.equal(removed.length, 3);

  const full49 = Array.from({ length: 49 }, (_, i) => `term${i + 1}`);
  const overflow = addKeywordToList(full49, 'extra term');
  assert.ok(overflow.error?.includes('Maximum of 49 keywords reached'));
  assert.equal(overflow.keywords.length, 49);
});

test('sanitizeCategory and sanitizeContentType map gracefully to valid Adobe Stock options', () => {
  assert.equal(sanitizeCategory('architecture'), 'Architecture');
  assert.equal(sanitizeCategory('plants & flowers'), 'Lifestyle');
  assert.equal(sanitizeCategory('Plants and Flowers'), 'Plants and Flowers');
  assert.equal(sanitizeContentType('vector graphic'), 'Vector');
  assert.equal(sanitizeContentType('3d illustration'), 'Illustration');
  assert.equal(sanitizeContentType('photograph'), 'Photo');
});

test('formatMetadataAsCSV outputs valid RFC-4180 escaped CSV row with all 49 keywords', () => {
  const keywords = normalizeAndEnsure49Keywords(['forest', 'mist', 'pine']);
  const csv = formatMetadataAsCSV(
    {
      title: 'Misty Pine Forest, Autumn Morning',
      description: 'Dense evergreen forest covered in morning fog.',
      keywords,
      category: 'Landscapes',
      contentType: 'Photo',
      generativeAIDisclosure: {
        isLikelyGenerativeAI: false,
        confidence: 'High',
        suggestion: 'Standard photograph; no Generative AI disclosure required.',
        checklistNote: 'Authentic camera capture',
      },
    },
    'forest_01.jpg'
  );

  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0], 'Filename,Title,Description,Keywords,Category,Content Type,Generative AI');
  assert.ok(lines[1].includes('"forest_01.jpg"'));
  assert.ok(lines[1].includes('"Misty Pine Forest, Autumn Morning"'));
  assert.ok(lines[1].includes('"Landscapes"'));
  assert.ok(lines[1].includes(formatKeywordsCommaSeparated(keywords)));
});

test('DEFAULT_PLATFORM_PROFILES defines all 19 requested platforms (including Zedge) with verified vs provisional labels', () => {
  assert.equal(DEFAULT_PLATFORM_PROFILES.length, 19);
  const ids = DEFAULT_PLATFORM_PROFILES.map((p) => p.id);
  const expectedIds = [
    'adobe-stock',
    'shutterstock',
    'freepik',
    'vecteezy',
    'miricanvas',
    'canva',
    '123rf',
    'depositphotos',
    'dreamstime',
    'istock',
    'getty-images',
    'alamy',
    'pngtree',
    'pikbest',
    'pond5',
    'envato',
    'bigstock',
    'universal',
    'zedge',
  ];
  assert.deepEqual(ids, expectedIds);

  const adobe = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'adobe-stock')!;
  assert.equal(adobe.keywordRules.maxCount, 49);
  assert.equal(adobe.verificationStatus, 'verified');

  const miri = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'miricanvas')!;
  assert.equal(miri.keywordRules.maxCount, 25);
  assert.equal(miri.verificationStatus, 'provisional');

  const zedge = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'zedge')!;
  assert.equal(zedge.name, 'Zedge');
  assert.equal(zedge.verificationStatus, 'provisional');
  assert.equal(zedge.titleRules.maxLength, 60);
  assert.equal(zedge.keywordRules.minCount, 2);
  assert.equal(zedge.keywordRules.maxCount, 10);
  assert.deepEqual(zedge.csvHeaders, [
    'Filename',
    'Wallpaper Title',
    'Description',
    'Searchable Tags',
    'Wallpaper Category',
    'Resolution',
    'Aspect Ratio',
    'Content Type',
    'AI Disclosure',
  ]);
});

test('adaptMetadataToPlatform enforces platform-specific title length, keyword cap, Zedge wallpaper resolution/aspect ratio, and AI policy warnings', () => {
  const sixtyKeywords = normalizeKeywordsToCount(
    Array.from({ length: 60 }, (_, i) => `subjecttag${i + 1}`),
    60
  );
  const baseMeta = {
    title:
      'A very long detailed stock title describing an alpine mountain lake reflection at golden hour sunrise with dramatic clouds and pine trees in wilderness',
    description:
      'Wide scenic landscape of an alpine lake reflecting sunrise colors with pine forest silhouettes.',
    keywords: sixtyKeywords,
    category: 'Landscapes' as const,
    contentType: 'Illustration' as const,
    generativeAIDisclosure: {
      isLikelyGenerativeAI: true,
      confidence: 'High' as const,
      suggestion: 'Disclose as AI-generated.',
      checklistNote: 'Check AI disclosure box.',
    },
  };

  const adobeProfile = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'adobe-stock')!;
  const adobeAdapted = adaptMetadataToPlatform(baseMeta, adobeProfile);
  assert.equal(adobeAdapted.keywords.length, 49);
  assert.equal(adobeAdapted.aiPolicyWarning, null);

  const shutterstockProfile = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'shutterstock')!;
  const shutterAdapted = adaptMetadataToPlatform(baseMeta, shutterstockProfile);
  assert.equal(shutterAdapted.keywords.length, 50);
  assert.ok(shutterAdapted.aiPolicyWarning?.includes('prohibits third-party Generative AI'));

  const pond5Profile = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'pond5')!;
  const pond5Adapted = adaptMetadataToPlatform(baseMeta, pond5Profile);
  assert.ok(pond5Adapted.title.length <= 80);

  const miriProfile = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'miricanvas')!;
  const miriAdapted = adaptMetadataToPlatform(baseMeta, miriProfile);
  assert.equal(miriAdapted.keywords.length, 25);

  const zedgeProfile = DEFAULT_PLATFORM_PROFILES.find((p) => p.id === 'zedge')!;
  const zedgeAdapted = adaptMetadataToPlatform(baseMeta, zedgeProfile, {
    width: 1440,
    height: 2560,
  });
  assert.ok(zedgeAdapted.title.length <= 60);
  const zedgeTitleWordCount = zedgeAdapted.title.split(/\s+/).length;
  assert.ok(
    zedgeTitleWordCount >= 3 && zedgeTitleWordCount <= 5,
    `Expected Zedge title to have 3-5 words, got ${zedgeTitleWordCount}: "${zedgeAdapted.title}"`
  );
  assert.equal(zedgeAdapted.keywords.length, 10);
  assert.ok(zedgeAdapted.keywords.includes('wallpaper'));
  assert.ok(zedgeAdapted.keywords.includes('ai art'));
  assert.equal(zedgeAdapted.category, 'Nature & Landscapes');
  assert.equal(zedgeAdapted.resolution, '1440x2560');
  assert.ok(zedgeAdapted.aspectRatio.startsWith('9:16'));

  const zedgeCsv = buildPlatformBatchCSV(
    [{ filename: 'alpine_wallpaper.png', adapted: zedgeAdapted }],
    zedgeProfile
  );
  assert.ok(
    zedgeCsv.includes(
      '"Filename","Wallpaper Title","Description","Searchable Tags","Wallpaper Category","Resolution","Aspect Ratio","Content Type","AI Disclosure"'
    )
  );
  assert.ok(zedgeCsv.includes('"1440x2560"'));
  assert.ok(zedgeCsv.includes('"AI Generated (#aiart)"'));
});

test('applyBulkMetadataEdit, buildPlatformBatchCSV, buildMultiPlatformExcelArchive, and buildAllPlatformsZipBundle generate valid binary and text exports', () => {
  const baseMeta = {
    title: 'Artisan Espresso Coffee Cup on Rustic Wooden Table',
    description: 'Top view of fresh espresso crema in a handmade stoneware mug.',
    keywords: normalizeAndEnsure49Keywords(['coffee', 'espresso', 'ceramic mug', 'cafe']),
    category: 'Drinks' as const,
    contentType: 'Photo' as const,
    generativeAIDisclosure: {
      isLikelyGenerativeAI: false,
      confidence: 'High' as const,
      suggestion: 'Standard photo.',
      checklistNote: 'No release required.',
    },
  };

  const bulkEdited = applyBulkMetadataEdit(baseMeta, {
    prependKeywords: ['morning ritual', 'barista'],
    removeKeywords: ['cafe'],
    category: 'Food',
  });
  assert.equal(bulkEdited.keywords[0], 'morning ritual');
  assert.equal(bulkEdited.keywords[1], 'barista');
  assert.ok(!bulkEdited.keywords.includes('cafe'));
  assert.equal(bulkEdited.category, 'Food');

  const records = [
    {
      filename: 'espresso_01.jpg',
      fileSize: 40960,
      mimeType: 'image/jpeg',
      baseMetadata: bulkEdited,
    },
  ];

  const selectedProfiles = DEFAULT_PLATFORM_PROFILES.slice(0, 4);
  const adobeCsv = buildPlatformBatchCSV(
    [{ filename: 'espresso_01.jpg', adapted: adaptMetadataToPlatform(bulkEdited, selectedProfiles[0]) }],
    selectedProfiles[0]
  );
  assert.ok(adobeCsv.includes('"Filename","Title","Keywords","Category","Releases"'));
  assert.ok(adobeCsv.includes('"espresso_01.jpg"'));

  const jsonExport = buildBatchJSON(records, selectedProfiles);
  const parsedJson = JSON.parse(jsonExport);
  assert.equal(parsedJson.totalAssets, 1);
  assert.equal(parsedJson.platforms.length, 4);

  const xlsxBytes = buildMultiPlatformExcelArchive(records, selectedProfiles);
  // Verify PKZIP magic header PK\x03\x04
  assert.equal(xlsxBytes[0], 0x50);
  assert.equal(xlsxBytes[1], 0x4b);
  assert.equal(xlsxBytes[2], 0x03);
  assert.equal(xlsxBytes[3], 0x04);

  const zipBytes = buildAllPlatformsZipBundle(records, selectedProfiles);
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.ok(zipBytes.length > 500);

  const sig1 = computeImageSignature({ name: 'Photo.jpg', size: 1234, type: 'image/jpeg' }, 'data:abc');
  const sig2 = computeImageSignature({ name: 'photo.jpg', size: 1234, type: 'image/jpeg' }, 'data:abc');
  assert.equal(sig1, sig2);
});

test('buildXmpPacket and embedXmpMetadataInImage embed valid XMP/IPTC metadata into JPEG and PNG binaries', () => {
  const xmpInput = {
    title: 'Neon Cyberpunk City Skyline Wallpaper',
    description: 'Futuristic cyberpunk cityscape with glowing neon reflections.',
    keywords: ['cyberpunk', 'neon', 'wallpaper', 'futuristic'],
    category: 'Technology & Cyber',
    aiGenerated: true,
    aiPrompt: 'High-detail digital art illustration of Futuristic cyberpunk cityscape.',
  };

  const packet = buildXmpPacket(xmpInput);
  assert.ok(packet.includes('<dc:title>'));
  assert.ok(packet.includes('Neon Cyberpunk City Skyline Wallpaper'));
  assert.ok(packet.includes('<rdf:li>cyberpunk</rdf:li>'));

  // Minimal valid JPEG buffer: SOI (FF D8) + SOS/EOI (FF D9)
  const minimalJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const embeddedJpeg = embedXmpMetadataInImage(minimalJpeg, 'image/jpeg', xmpInput);
  assert.equal(embeddedJpeg.embedded, true);
  assert.equal(embeddedJpeg.bytes[0], 0xff);
  assert.equal(embeddedJpeg.bytes[1], 0xd8);
  assert.equal(embeddedJpeg.bytes[2], 0xff);
  assert.equal(embeddedJpeg.bytes[3], 0xe1); // APP1 XMP segment
  const jpegText = new TextDecoder().decode(embeddedJpeg.bytes);
  assert.ok(jpegText.includes('http://ns.adobe.com/xap/1.0/'));
  assert.ok(jpegText.includes('Neon Cyberpunk City Skyline Wallpaper'));

  // Minimal valid PNG buffer: 8-byte signature + 12-byte IEND chunk
  const minimalPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  const embeddedPng = embedXmpMetadataInImage(minimalPng, 'image/png', xmpInput);
  assert.equal(embeddedPng.embedded, true);
  const pngText = new TextDecoder().decode(embeddedPng.bytes);
  assert.ok(pngText.includes('XML:com.adobe.xmp'));
  assert.ok(pngText.includes('Neon Cyberpunk City Skyline Wallpaper'));

  // Verify existing XMP extraction round-trip
  const extracted = extractExistingXmpMetadataFromText(jpegText);
  assert.equal(extracted.title, 'Neon Cyberpunk City Skyline Wallpaper');
  assert.ok(extracted.keywords.includes('cyberpunk'));

  // Verify field write report
  const fieldReport = buildFieldWriteReport({
    ...xmpInput,
    creator: 'Studio Horizon',
    copyright: '© 2026 Studio Horizon',
  });
  assert.ok(fieldReport.some((f) => f.field === 'Creator / Artist' && f.written === true));
  assert.ok(fieldReport.some((f) => f.field === 'Copyright Notice' && f.written === true));
});

test('applyGeneratorSettingsToMetadata, generateLocalHeuristicMetadata, and buildCustomTemplateCSV work accurately', () => {
  const localMeta = generateLocalHeuristicMetadata({
    filename: 'swiss_alps_sunrise_lake.jpg',
    mimeType: 'image/jpeg',
    width: 3840,
    height: 2160,
    contributorNotes: 'Clear mountain reflection at dawn',
    settings: {
      ...DEFAULT_GENERATOR_SETTINGS,
      processingMode: 'local-ai',
      titlePrefix: '4K Commercial',
      titleSuffix: 'Copy Space',
      includeKeywords: 'alpine, glacier',
      excludeKeywords: 'blurry',
      reusableBatchKeywords: 'switzerland, outdoor',
      customKeywordCount: 35,
    },
  });

  assert.ok(localMeta.title.startsWith('4K Commercial'));
  assert.ok(localMeta.title.endsWith('Copy Space'));
  assert.equal(localMeta.category, 'Landscapes');
  assert.equal(localMeta.keywords.length, 35);
  assert.ok(localMeta.keywords.includes('alpine'));
  assert.ok(localMeta.keywords.includes('switzerland'));
  assert.ok(!localMeta.keywords.includes('blurry'));

  const adapted = adaptMetadataToPlatform(localMeta, DEFAULT_PLATFORM_PROFILES[0], {
    width: 3840,
    height: 2160,
  });
  const customCsv = buildCustomTemplateCSV(
    [
      {
        filename: 'swiss_alps_sunrise_lake.jpg',
        adapted,
        creator: 'Alpine Studio',
        copyright: '© 2026 Alpine Studio',
        date: '2026-11-24',
      },
    ],
    DEFAULT_CUSTOM_CSV_TEMPLATE
  );
  assert.ok(customCsv.includes('"File_Name","SEO_Title"'));
  assert.ok(customCsv.includes('"swiss_alps_sunrise_lake.jpg"'));
  assert.ok(customCsv.includes('"Alpine Studio"'));

  // Verify content uniqueness across diverse assets (no generic "Commercial Stock Photo" or pixel resolution filler)
  const alpineUnique = generateLocalHeuristicMetadata({
    filename: 'alpine_lake_sunrise_landscape.jpg',
    mimeType: 'image/jpeg',
    width: 960,
    height: 640,
    settings: DEFAULT_GENERATOR_SETTINGS,
  });
  const coffeeUnique = generateLocalHeuristicMetadata({
    filename: 'artisan_espresso_ceramic_cup.jpg',
    mimeType: 'image/jpeg',
    width: 960,
    height: 640,
    settings: DEFAULT_GENERATOR_SETTINGS,
  });
  const networkUnique = generateLocalHeuristicMetadata({
    filename: 'abstract_data_network_illustration.png',
    mimeType: 'image/png',
    width: 960,
    height: 640,
    settings: DEFAULT_GENERATOR_SETTINGS,
  });

  assert.notEqual(alpineUnique.title, coffeeUnique.title);
  assert.notEqual(coffeeUnique.title, networkUnique.title);
  assert.ok(!alpineUnique.title.includes('Commercial Stock Photo'));
  assert.ok(!coffeeUnique.title.includes('Commercial Stock Photo'));
  assert.ok(!networkUnique.title.includes('Commercial Stock Photo'));
  assert.ok(!alpineUnique.keywords.includes('960x640px'));
  assert.ok(!alpineUnique.keywords.includes('factual'));
  assert.ok(alpineUnique.keywords.includes('alpine lake'));
  assert.ok(coffeeUnique.keywords.includes('artisan espresso'));
  assert.ok(networkUnique.keywords.includes('data network'));
});

test('Stock Marketplace Similarity Checker pure functions support 4 search modes, 10+ marketplaces, and accurate feature similarity', () => {
  assert.equal(SIMILARITY_SEARCH_MODES.length, 4);

  const requiredMarketplaces = [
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
    'google-lens',
    'tineye',
  ];
  for (const id of requiredMarketplaces) {
    assert.ok(
      SIMILARITY_MARKETPLACE_SOURCES.some((s) => s.id === id),
      `Expected similarity source "${id}" to be defined`
    );
  }

  const sampleMeta = {
    title: 'Barista Pouring Latte Art in Minimalist Ceramic Cup on Wooden Table',
    description: 'Close up top view of specialty espresso coffee with warm natural light.',
    keywords: [
      'coffee',
      'latte art',
      'barista',
      'close up',
      'copy space',
      'warm',
      'natural light',
      'cafe',
    ],
    category: 'Drinks' as const,
    contentType: 'Photo' as const,
    generativeAIDisclosure: {
      isLikelyGenerativeAI: false,
      confidence: 'High' as const,
      suggestion: 'Standard photo',
      checklistNote: 'No release needed',
    },
  };

  const exactQ = buildSimilaritySearchQuery({
    filename: 'latte_01.jpg',
    metadata: sampleMeta,
    mode: 'exact-duplicate',
  });
  assert.ok(exactQ.includes('Barista Pouring Latte Art'));

  const visualQ = buildSimilaritySearchQuery({
    filename: 'latte_01.jpg',
    metadata: sampleMeta,
    mode: 'visually-similar',
  });
  assert.ok(visualQ.includes('coffee'));
  assert.ok(visualQ.includes('warm') || visualQ.includes('natural light'));
  assert.ok(visualQ.includes('photo'));

  const compQ = buildSimilaritySearchQuery({
    filename: 'latte_01.jpg',
    metadata: sampleMeta,
    mode: 'composition-subject',
  });
  assert.ok(compQ.includes('coffee'));
  assert.ok(compQ.includes('close up') || compQ.includes('copy space'));

  const kwQ = buildSimilaritySearchQuery({
    filename: 'latte_01.jpg',
    metadata: sampleMeta,
    mode: 'keyword-based',
  });
  assert.equal(kwQ, 'coffee latte art barista close up copy space warm');

  const adobeSource = SIMILARITY_MARKETPLACE_SOURCES.find((s) => s.id === 'adobe-stock')!;
  const adobeUrls = buildMarketplaceSearchUrl(adobeSource, kwQ);
  assert.equal(adobeUrls.supportsVisualUpload, true);
  assert.ok(adobeUrls.searchUrl.startsWith('https://stock.adobe.com/search?k='));

  const freepikSource = SIMILARITY_MARKETPLACE_SOURCES.find((s) => s.id === 'freepik')!;
  const freepikUrls = buildMarketplaceSearchUrl(freepikSource, kwQ);
  assert.equal(freepikUrls.supportsVisualUpload, false);
  assert.ok(freepikUrls.searchUrl.startsWith('https://www.freepik.com/search?'));

  // Test cosine similarity for local batch comparison
  assert.equal(computeFeatureVectorSimilarity([1, 0, 1], [1, 0, 1]), 1);
  assert.equal(computeFeatureVectorSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(computeFeatureVectorSimilarity([], []), 0);
});

test('Pre-Upload Stock Similarity Checker detects exact duplicates, near duplicates, color/crop/rotation variations, repeated AI concepts, and derives 3 review statuses', () => {
  // Build deterministic 8x8 RGB vector (64 pixels * 3 channels = 192 floats)
  const baseRgb: number[] = [];
  for (let i = 0; i < 64; i++) {
    const r = (i % 8) / 8;
    const g = Math.floor(i / 8) / 8;
    const b = ((i * 3) % 16) / 16;
    baseRgb.push(r, g, b);
  }
  const baseFp = buildFingerprintFromRgbVectors(baseRgb);

  const baseMeta = {
    title: 'Golden Alpenglow Sunrise Reflecting Across Still Alpine Mountain Lake',
    description: 'Serene alpine mountain lake at dawn with warm golden reflection.',
    keywords: [
      'alpine lake',
      'mountain sunrise',
      'golden hour',
      'alpenglow',
      'water reflection',
      'copy space',
      'landscape',
      'wilderness',
    ],
    category: 'Landscapes' as const,
    contentType: 'Photo' as const,
    generativeAIDisclosure: {
      isLikelyGenerativeAI: true,
      confidence: 'High' as const,
      suggestion: 'AI Created',
      checklistNote: 'Check AI box',
    },
  };

  // 1. Exact duplicate detection
  const exactMatch = compareCandidateForSimilarity(
    {
      id: 'job-1',
      signature: 'sig-alpine-1',
      filename: 'alpine_01.jpg',
      width: 960,
      height: 640,
      metadata: baseMeta,
      fingerprint: baseFp,
    },
    {
      id: 'lib-1',
      signature: 'sig-alpine-1',
      filename: 'alpine_01_saved.jpg',
      thumbnailUrl: 'data:image/jpeg;base64,abc',
      width: 960,
      height: 640,
      title: baseMeta.title,
      keywords: baseMeta.keywords,
      category: 'Landscapes',
      isLikelyGenerativeAI: true,
      fingerprint: baseFp,
      origin: 'local-saved-library',
    }
  );
  assert.ok(exactMatch);
  assert.ok(exactMatch.detectionCategories.includes('exact-duplicate'));
  assert.equal(exactMatch.reviewSeverity, 'HIGH SIMILARITY');
  assert.ok((exactMatch.similarityScore || 0) >= 99);

  // 2. Minor Color / Filter Variation detection (warm tint shifts RGB while luminance structure remains aligned)
  const colorShiftedRgb = baseRgb.map((val, idx) => {
    if (idx % 3 === 0) return Math.min(1, val * 0.7 + 0.28); // boost red
    if (idx % 3 === 2) return Math.max(0, val * 0.45); // reduce blue
    return val;
  });
  const colorShiftedFp = buildFingerprintFromRgbVectors(colorShiftedRgb);

  const variationMatch = compareCandidateForSimilarity(
    {
      id: 'job-var',
      signature: 'sig-var',
      filename: 'alpine_warm_filter.jpg',
      width: 960,
      height: 640,
      metadata: null,
      fingerprint: colorShiftedFp,
    },
    {
      id: 'job-1',
      signature: 'sig-alpine-1',
      filename: 'alpine_01.jpg',
      thumbnailUrl: 'data:image/jpeg;base64,abc',
      width: 960,
      height: 640,
      title: baseMeta.title,
      keywords: baseMeta.keywords,
      category: 'Landscapes',
      isLikelyGenerativeAI: true,
      fingerprint: baseFp,
      origin: 'local-batch',
    }
  );
  assert.ok(variationMatch);
  assert.ok(
    variationMatch.detectionCategories.includes('variation-color-crop-rotation-filter') ||
      variationMatch.detectionCategories.includes('near-duplicate')
  );
  assert.equal(variationMatch.reviewSeverity, 'HIGH SIMILARITY');

  // 3. Repeated AI-Generated Concept + Similar Subject + Similar Composition on distinct pixel grid
  const distinctRgb = baseRgb.map((v, i) => ((i * 7) % 19) / 19 * 0.5 + v * 0.1);
  const distinctFp = buildFingerprintFromRgbVectors(distinctRgb);
  const aiConceptMatch = compareCandidateForSimilarity(
    {
      id: 'job-ai-2',
      signature: 'sig-ai-2',
      filename: 'alpine_ai_concept_2.jpg',
      width: 960,
      height: 640,
      metadata: baseMeta,
      fingerprint: distinctFp,
    },
    {
      id: 'lib-1',
      signature: 'sig-alpine-1',
      filename: 'alpine_01_saved.jpg',
      thumbnailUrl: 'data:image/jpeg;base64,abc',
      width: 960,
      height: 640,
      title: baseMeta.title,
      keywords: baseMeta.keywords,
      category: 'Landscapes',
      isLikelyGenerativeAI: true,
      fingerprint: baseFp,
      origin: 'local-saved-library',
    }
  );
  assert.ok(aiConceptMatch);
  assert.ok(aiConceptMatch.detectionCategories.includes('repeated-ai-concept'));
  assert.ok(aiConceptMatch.detectionCategories.includes('similar-subject'));

  // 4. Overall status derivation
  assert.equal(deriveOverallSimilarityReviewStatus([]), 'LOW SIMILARITY');
  assert.equal(deriveOverallSimilarityReviewStatus([exactMatch]), 'HIGH SIMILARITY');
});

test('Adobe Stock Distinct Content Guideline Review evaluates all 9 dimensions, AI-assisted risk statuses, and Side-by-Side Image Curation groups', () => {
  // Verify Fast Free Gemini Metadata Engine defaults
  assert.equal(DEFAULT_GENERATOR_SETTINGS.cloudModel, 'gemini-3.5-flash-lite');
  assert.equal(DEFAULT_GENERATOR_SETTINGS.resizeMaxDimension, 1536);
  assert.equal(DEFAULT_GENERATOR_SETTINGS.enableLocalMetadataCache, true);
  assert.equal(DEFAULT_GENERATOR_SETTINGS.compactPromptMode, false);
  assert.ok(
    GEMINI_MODEL_OPTIONS.some(
      (m) => m.id === 'gemini-3.5-flash-lite' && m.tierBadge === 'Fastest Free Tier'
    )
  );
  assert.ok(GEMINI_MODEL_OPTIONS.some((m) => m.id === 'gemini-3.6-flash'));
  assert.ok(GEMINI_MODEL_OPTIONS.some((m) => m.id === 'gemini-2.5-flash-lite'));
  assert.ok(GEMINI_MODEL_OPTIONS.some((m) => m.id === 'gemini-2.5-flash'));

  const sharedMeta = {
    title: 'Golden Alpenglow Sunrise Reflecting Across Still Alpine Mountain Lake',
    description: 'Serene alpine mountain lake at dawn with warm golden reflection.',
    keywords: [
      'alpine lake',
      'mountain sunrise',
      'golden hour',
      'alpenglow',
      'water reflection',
      'copy space',
      'landscape',
      'wilderness',
      'nature',
      'dawn',
    ],
    category: 'Landscapes' as const,
    contentType: 'Photo' as const,
    generativeAIDisclosure: {
      isLikelyGenerativeAI: true,
      confidence: 'High' as const,
      suggestion: 'AI Created',
      checklistNote: 'Check AI box',
    },
  };

  // 1. Clean distinct image report -> LOW RISK
  const lowRiskReport = evaluateAdobeDistinctContentReview({
    target: {
      id: 'job-clean',
      filename: 'unique_forest_waterfall.jpg',
      metadata: sharedMeta,
    },
    localAndLibraryMatches: [],
    adobeVisualSearch: null,
    otherBatchMetadatas: [],
  });
  assert.equal(lowRiskReport.riskStatus, 'LOW RISK');
  assert.equal(lowRiskReport.dimensions.length, 9);
  assert.equal(lowRiskReport.guidelineUrl, ADOBE_DISTINCT_CONTENT_GUIDELINE_URL);
  assert.equal(lowRiskReport.isAiAssistedEstimate, true);
  assert.ok(lowRiskReport.summary.includes('AI-Assisted Estimate'));

  // 2. Repeated metadata + Adobe Visual Search overlap -> REVIEW RECOMMENDED
  const reviewReport = evaluateAdobeDistinctContentReview({
    target: {
      id: 'job-a',
      filename: 'alpine_01.jpg',
      metadata: sharedMeta,
    },
    localAndLibraryMatches: [],
    adobeVisualSearch: {
      configured: true,
      status: 'api-completed',
      message: 'Returned 1 result',
      endpointUsed: 'https://stock.adobe.io/Rest/Media/1/Search/Files',
      productHeaderUsed: 'AdobeStockMetadataStudio/1.0',
      totalResults: 1,
      offset: 0,
      limit: 12,
      hasMore: false,
      items: [
        {
          id: '900123',
          title: 'Golden Alpenglow Sunrise Reflecting Across Alpine Mountain Lake',
          thumbnailUrl: 'https://as1.ftcdn.net/jpg/09/00/123.jpg',
          detailsUrl: 'https://stock.adobe.com/images/id/900123',
          width: 4000,
          height: 2667,
        },
      ],
      checkedAt: '12:00:00',
    },
    otherBatchMetadatas: [
      {
        id: 'job-b',
        filename: 'alpine_02.jpg',
        metadata: sharedMeta,
      },
    ],
  });
  assert.equal(reviewReport.riskStatus, 'REVIEW RECOMMENDED');
  assert.ok(reviewReport.warnings.some((w) => w.type === 'metadata-repetition'));

  // 3. High similarity variation match -> HIGH SIMILARITY RISK
  const highRiskReport = evaluateAdobeDistinctContentReview({
    target: {
      id: 'job-var',
      filename: 'alpine_filter_variant.jpg',
      metadata: sharedMeta,
    },
    localAndLibraryMatches: [
      {
        id: 'job-a',
        title: sharedMeta.title,
        thumbnailUrl: 'data:image/jpeg;base64,abc',
        sourceMarketplaceId: 'local-batch',
        sourceMarketplaceName: 'Current Upload Batch',
        originalUrl: '#card-job-a',
        resultOrigin: 'local-batch',
        similarityScore: 93,
        calculationMethod: 'Canvas 8x8 RGB',
        similarityInfo: '93% match',
        warningReason: 'Minor color filter variation detected',
        detectionCategories: ['variation-color-crop-rotation-filter', 'near-duplicate'],
        reviewSeverity: 'HIGH SIMILARITY',
      },
    ],
    adobeVisualSearch: null,
    otherBatchMetadatas: [
      {
        id: 'job-a',
        filename: 'alpine_01.jpg',
        metadata: sharedMeta,
      },
    ],
  });
  assert.equal(highRiskReport.riskStatus, 'HIGH SIMILARITY RISK');
  assert.ok(highRiskReport.warnings.some((w) => w.type === 'near-duplicate'));

  // 4. Side-by-Side Batch Image Curation Groups
  const baseRgb: number[] = [];
  for (let i = 0; i < 64; i++) {
    baseRgb.push((i % 8) / 8, Math.floor(i / 8) / 8, ((i * 3) % 16) / 16);
  }
  const fpA = buildFingerprintFromRgbVectors(baseRgb);
  const fpVar = buildFingerprintFromRgbVectors(
    baseRgb.map((v, idx) => (idx % 3 === 0 ? Math.min(1, v * 0.75 + 0.22) : v))
  );

  const curationGroups = buildBatchCurationGroups([
    {
      id: 'job-a',
      signature: 'sig-a',
      filename: 'alpine_01_highres.jpg',
      dataUrl: 'data:image/jpeg;base64,a',
      width: 3840,
      height: 2160,
      baseMetadata: sharedMeta,
      fingerprint: fpA,
    },
    {
      id: 'job-var',
      signature: 'sig-var',
      filename: 'alpine_01_color_filter_variant.jpg',
      dataUrl: 'data:image/jpeg;base64,b',
      width: 960,
      height: 640,
      baseMetadata: {
        ...sharedMeta,
        title: 'Short title',
      },
      fingerprint: fpVar,
    },
  ]);
  assert.equal(curationGroups.length, 1);
  assert.equal(curationGroups[0].strongestJobId, 'job-a');
  assert.equal(curationGroups[0].isAiGeneratedSeries, true);
  const strongestMember = curationGroups[0].members.find((m) => m.jobId === 'job-a')!;
  const weakerMember = curationGroups[0].members.find((m) => m.jobId === 'job-var')!;
  assert.equal(strongestMember.isStrongest, true);
  assert.equal(strongestMember.recommendedAction, 'Keep');
  assert.equal(weakerMember.isStrongest, false);
  assert.equal(weakerMember.recommendedAction, 'Exclude');
  assert.ok(weakerMember.minorInsufficientDifferences.length > 0);
});

test('Companion Chrome Extension bridge: packages Manifest V3 files into downloadable ZIP, validates public Adobe Stock results strictly, and generates comparison analysis', () => {
  assert.equal(ADOBE_VISUAL_SEARCH_URL, 'https://stock.adobe.com/search');
  assert.equal(EXTENSION_SOURCE_FILES.length, 5);

  const zipBytes = buildCompanionExtensionZipBundle();
  assert.ok(zipBytes instanceof Uint8Array);
  assert.ok(zipBytes.byteLength > 1000);
  // Verify PK\x03\x04 ZIP magic header
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  const zipText = new TextDecoder().decode(zipBytes);
  assert.ok(zipText.includes('manifest.json'));
  assert.ok(zipText.includes('background.js'));
  assert.ok(zipText.includes('app-bridge.js'));
  assert.ok(zipText.includes('adobe-content.js'));
  assert.ok(zipText.includes('README.md'));

  const manifestFile = EXTENSION_SOURCE_FILES.find((f) => f.filename === 'manifest.json')!;
  const manifestJson = JSON.parse(manifestFile.content);
  assert.equal(manifestJson.manifest_version, 3);
  assert.equal(manifestJson.version, '1.1.0');
  assert.ok(manifestJson.permissions.includes('storage'));
  assert.ok(manifestJson.permissions.includes('unlimitedStorage'));
  assert.ok(manifestJson.host_permissions.includes('https://stock.adobe.com/*'));

  // Must NEVER claim success for empty or fabricated non-Adobe results
  const emptyCheck = parseAndValidateExtensionResultsPayload(JSON.stringify({ items: [] }));
  assert.equal(emptyCheck.valid, false);
  assert.equal(emptyCheck.status, 'no-results-or-unparsed');
  assert.equal(emptyCheck.items.length, 0);

  const fabricatedUrlCheck = parseAndValidateExtensionResultsPayload(
    JSON.stringify({
      items: [
        {
          id: '123',
          title: 'Fake result',
          thumbnailUrl: 'https://example.com/thumb.jpg',
          sourceUrl: 'https://example.com/fake-stock-page',
        },
      ],
    })
  );
  assert.equal(fabricatedUrlCheck.valid, false);
  assert.equal(fabricatedUrlCheck.status, 'no-results-or-unparsed');

  const manualActionCheck = parseAndValidateExtensionResultsPayload(
    JSON.stringify({
      status: 'manual-action-required',
      message: 'Security challenge detected on Adobe Stock. Complete verification manually.',
      items: [],
    })
  );
  assert.equal(manualActionCheck.valid, true);
  assert.equal(manualActionCheck.status, 'manual-action-required');
  assert.ok(manualActionCheck.message.includes('Security challenge'));

  // Valid public Adobe Stock visual search results
  const validPayload = JSON.stringify({
    pageUrl: 'https://stock.adobe.com/search?as_ExtCheck=1',
    items: [
      {
        id: '551902341',
        title: 'Aerial view of alpine mountain lake at golden hour sunrise',
        thumbnailUrl: 'https://t4.ftcdn.net/jpg/05/51/90/23/360_F_551902341_sample.jpg',
        sourceUrl: 'https://stock.adobe.com/images/aerial-view-of-alpine-mountain-lake/551902341',
        creatorName: 'AlpineStudio',
        category: 'Landscapes',
        contentType: 'Photo',
        dimensions: '5472 x 3648',
      },
      {
        id: '612849102',
        title: 'Emerald glacial lake surrounded by rugged peaks in morning mist',
        thumbnailUrl: 'https://t3.ftcdn.net/jpg/06/12/84/91/360_F_612849102_sample.jpg',
        sourceUrl: 'https://stock.adobe.com/images/emerald-glacial-lake/612849102',
      },
    ],
  });

  const parsedValid = parseAndValidateExtensionResultsPayload(validPayload);
  assert.equal(parsedValid.valid, true);
  assert.equal(parsedValid.status, 'results-retrieved');
  assert.equal(parsedValid.items.length, 2);
  assert.equal(parsedValid.items[0].id, '551902341');

  const mappedItems = mapExtensionItemsToAdobeSimilarItems(parsedValid.items);
  assert.equal(mappedItems.length, 2);
  assert.equal(mappedItems[0].detailsUrl, parsedValid.items[0].sourceUrl);

  const comparison = buildHeuristicExtensionComparisonAnalysis({
    filename: 'alpine_mountain_lake_sunrise.jpg',
    targetMetadata: {
      title: 'Panoramic aerial view of alpine mountain lake at sunrise',
      description: 'High resolution drone photograph of alpine mountain lake with golden sunrise glow',
      keywords: ['alpine', 'mountain', 'lake', 'sunrise', 'aerial', 'panoramic'],
      category: 'Landscapes',
      contentType: 'Photo',
      generativeAIDisclosure: {
        isLikelyGenerativeAI: false,
        confidence: 'High',
        suggestion: 'Photo',
        checklistNote: 'Authentic camera capture',
      },
    },
    items: parsedValid.items,
  });
  assert.equal(comparison.similarImagesFoundCount, 2);
  assert.ok(comparison.importantVisualSimilarities.length > 0);
  assert.ok(comparison.compositionDifferences.length > 0);
  assert.ok(comparison.possibleDuplicateConcerns.length > 0);
  assert.ok(comparison.adobeDistinctContentReminders.length >= 3);
  assert.ok(['Keep', 'Review', 'Exclude'].includes(comparison.recommendedAction));
});

test('First 10 Keywords (#1-#10 Most Important): prioritizeTop10Keywords pushes generic background/framing filler out of #1-#10 and promoteKeywordToTop10 moves any keyword to #1', () => {
  const mixedKeywords = [
    'brown background',
    'minimalist design',
    'table surface',
    'shadow effect',
    'copy space',
    'no people',
    'espresso',
    'coffee cup',
    'ceramic mug',
    'coffee',
    'dark roast',
    'caffeine',
    'hot beverage',
    'cafe drink',
    'barista',
    'morning coffee',
    'aroma',
    'steam',
  ];

  const prioritized = prioritizeTop10Keywords(mixedKeywords, {
    title: 'Overhead Artisan Espresso Coffee in Ceramic Cup on Wooden Table',
    category: 'Drinks',
  });

  const top10 = prioritized.slice(0, 10);
  assert.ok(top10.includes('espresso'));
  assert.ok(top10.includes('coffee cup'));
  assert.ok(top10.includes('ceramic mug'));
  assert.ok(top10.includes('coffee'));
  assert.ok(!top10.includes('brown background'));
  assert.ok(!top10.includes('minimalist design'));
  assert.ok(!top10.includes('copy space'));
  assert.ok(!top10.includes('no people'));

  const promoted = promoteKeywordToTop10(prioritized, 5);
  assert.equal(promoted[0], prioritized[5]);
  assert.equal(promoted.length, prioritized.length);
});

test('Desktop Application package builder: builds valid ZIP archive with Windows .bat, macOS/Linux .command, Electron wrapper, and desktop shortcuts', () => {
  assert.equal(DESKTOP_KEYBOARD_SHORTCUTS.length, 5);
  const zipBytes = buildDesktopLauncherZipBundle('http://localhost:3000');
  assert.ok(zipBytes instanceof Uint8Array);
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  const zipText = new TextDecoder().decode(zipBytes);
  assert.ok(zipText.includes('Launch-Stock-Metadata-Desktop.bat'));
  assert.ok(zipText.includes('Launch-Stock-Metadata-Desktop.command'));
  assert.ok(zipText.includes('electron/main.cjs'));
  assert.ok(zipText.includes('DESKTOP-README.txt'));

  const ghInfo = buildGitHubPushCommands('leosmith20050505', 'stock-metadata-studio');
  assert.equal(ghInfo.pagesUrl, 'https://leosmith20050505.github.io/stock-metadata-studio/');
  assert.ok(ghInfo.gitCommands.includes('git remote add origin https://github.com/leosmith20050505/stock-metadata-studio.git'));

  const ghZip = buildGitHubPagesDeploymentZipBundle('leosmith20050505', 'stock-metadata-studio', 'https://example.run.app');
  const ghZipText = new TextDecoder().decode(ghZip);
  assert.ok(ghZipText.includes('.github/workflows/deploy-github-pages.yml'));
  assert.ok(ghZipText.includes('public/.nojekyll'));
  assert.ok(ghZipText.includes('GITHUB-HOSTING-GUIDE.md'));
});

test('Zedge Help Center Upload Metadata Rules: 3-5 word Title Formula, 10-Tag Mix Strategy, Prohibited Bait/Promo Tag Blocking, and Complete-Sentence Description Policy', () => {
  const spammySampleMeta = {
    title: 'Car Car Sports Car Wallpaper HD 4K Free Download iPhone Neon Cyberpunk Rain City',
    description: 'car, sports car, neon, dark, 4k, free download, iphone, best seller, wallpaper',
    keywords: [
      'free download',
      'best seller',
      'iphone',
      'anime',
      'tiktok',
      '@creatorhandle',
      'sports car',
      'rain city',
      'street reflection',
      'headlights',
      'neon',
      'cyberpunk',
      'amoled',
      'wallpaper',
      'aesthetic',
      'dark',
    ],
    category: 'Transport' as const,
    contentType: 'Illustration' as const,
    generativeAIDisclosure: {
      isLikelyGenerativeAI: false,
      confidence: 'High' as const,
      suggestion: 'Original artwork',
      checklistNote: 'No AI disclosure needed',
    },
  };

  // 1. Title Formula: 3-5 words, no duplicate word spam, no "Free"/"HD"/"4K"/"iPhone"
  const conciseTitle = buildZedgeConciseTitle(spammySampleMeta);
  const words = conciseTitle.split(/\s+/);
  assert.ok(words.length >= 3 && words.length <= 5, `Expected 3-5 words, got "${conciseTitle}"`);
  assert.equal(new Set(words.map((w) => w.toLowerCase())).size, words.length);
  assert.ok(!conciseTitle.toLowerCase().includes('free'));
  assert.ok(!conciseTitle.toLowerCase().includes('iphone'));
  assert.ok(!conciseTitle.toLowerCase().includes('wallpaper'));

  // 2. Tagging Strategy: 10 tags blending Subject + Style/Color/Mood + Broad Category, blocking all prohibited bait/promo tags
  const zedgeTags = buildZedgeSearchTags(spammySampleMeta, 10);
  assert.equal(zedgeTags.length, 10);
  assert.ok(!zedgeTags.includes('free download'));
  assert.ok(!zedgeTags.includes('best seller'));
  assert.ok(!zedgeTags.includes('iphone'));
  assert.ok(!zedgeTags.includes('anime'));
  assert.ok(!zedgeTags.includes('tiktok'));
  assert.ok(zedgeTags.includes('sports car'));
  assert.ok(zedgeTags.includes('neon') || zedgeTags.includes('amoled'));
  assert.ok(zedgeTags.includes('wallpaper'));

  assert.equal(isProhibitedZedgeTag('free download'), true);
  assert.equal(isProhibitedZedgeTag('best seller'), true);
  assert.equal(isProhibitedZedgeTag('iphone'), true);
  assert.equal(isProhibitedZedgeTag('anime', 'Alpine Mountain Lake Sunrise'), true);
  assert.equal(isProhibitedZedgeTag('anime', 'Anime Manga Cyberpunk Character'), false);
  assert.equal(getZedgeTagRole('sports car', 0), 'Subject');
  assert.equal(getZedgeTagRole('amoled', 4), 'Style/Mood');
  assert.equal(getZedgeTagRole('wallpaper', 8), 'Broad');

  // 3. Description Field Policy: detects comma-stuffed keyword list and rewrites into a complete sentence
  assert.equal(isKeywordStuffedDescription(spammySampleMeta.description), true);
  const sentenceDesc = buildZedgeSentenceDescription(
    spammySampleMeta,
    conciseTitle,
    'Cars & Vehicles',
    300
  );
  assert.equal(isKeywordStuffedDescription(sentenceDesc), false);
  assert.ok(sentenceDesc.endsWith('.'));
  assert.ok(sentenceDesc.includes(conciseTitle));
});




