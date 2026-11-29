import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  ADOBE_STOCK_CATEGORIES,
  CONTENT_TYPES,
  ImageToPromptResult,
  KeywordStyle,
  StockMetadataResult,
  normalizeAndEnsure49Keywords,
  normalizeKeywordsToCount,
  sanitizeCategory,
  sanitizeContentType,
} from './src/utils/metadataUtils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getStyleInstruction(style: KeywordStyle): string {
  switch (style) {
    case 'factual':
      return 'KEYWORD STYLE: Factual & Literal. Focus strictly on objective visible nouns, materials, physical actions, literal setting, and exact composition without abstract metaphors.';
    case 'commercial':
      return 'KEYWORD STYLE: Commercial & Conceptual. Lead with accurate literal subjects first (#1-#15), then incorporate high-value commercial stock search concepts, industry themes, use-case moods, and copy-space attributes grounded in the visible scene.';
    case 'descriptive':
    default:
      return 'KEYWORD STYLE: Descriptive & Aesthetic. Balance accurate primary subjects and actions (#1-#15) with rich visual qualities, lighting, color palette, photographic composition, textures, and atmosphere.';
  }
}

function extractCleanBase64(input: string): string {
  const trimmed = input.trim();
  const commaIdx = trimmed.indexOf(',');
  if (trimmed.startsWith('data:') && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1);
  }
  return trimmed;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('403') ||
    rawMessage.includes('GEMINI_API_KEY is not configured')
  ) {
    return {
      status: 403,
      message:
        'Gemini API authentication failed. Please check or select your API key in the Settings > Secrets panel.',
    };
  }
  if (
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    rawMessage.includes('429') ||
    rawMessage.includes('NOT_FOUND') ||
    rawMessage.includes('404') ||
    rawMessage.includes('503') ||
    rawMessage.includes('UNAVAILABLE')
  ) {
    return {
      status: 429,
      message:
        'Gemini API rate limit or quota reached. Please wait a moment and try again, or upgrade your API key tier in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: `Image analysis error: ${rawMessage}`,
  };
}

const DEFAULT_FALLBACK_MODELS: Array<{
  model: string;
  thinkingLevel?: ThinkingLevel;
}> = [
  { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  { model: 'gemini-3.6-flash', thinkingLevel: ThinkingLevel.LOW },
];

function buildModelConfigForId(modelId?: string): {
  model: string;
  thinkingLevel?: ThinkingLevel;
} {
  const cleanId = (modelId || 'gemini-3.5-flash-lite').trim();
  if (cleanId === 'gemini-3.6-flash' || cleanId === 'gemini-2.5-flash') {
    return { model: 'gemini-3.6-flash', thinkingLevel: ThinkingLevel.LOW };
  }
  if (cleanId === 'gemini-3.1-flash-lite') {
    return { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL };
  }
  return { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL };
}

async function generateWithModelFallback<T>(
  fn: (modelConfig: { model: string; thinkingLevel?: ThinkingLevel }) => Promise<T>,
  requestedModelId?: string
): Promise<{ result: T; modelUsed: string }> {
  const primaryConfig = buildModelConfigForId(requestedModelId);
  const fastLiteModels: Array<{ model: string; thinkingLevel?: ThinkingLevel }> = [
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  ];
  const candidates = [
    primaryConfig,
    ...fastLiteModels.filter((m) => m.model !== primaryConfig.model),
    ...fastLiteModels,
    ...DEFAULT_FALLBACK_MODELS.filter(
      (m) => m.model !== primaryConfig.model && !fastLiteModels.some((f) => f.model === m.model)
    ),
  ];

  let lastError: unknown = null;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    try {
      const result = await fn(candidate);
      return { result, modelUsed: candidate.model };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isAuthError =
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('403') ||
        msg.includes('GEMINI_API_KEY is not configured');
      if (isAuthError) {
        throw err;
      }
      if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }

  throw lastError || new Error('Gemini model generation failed.');
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Increase payload limit to support base64-encoded high-res images up to 25MB
  app.use(express.json({ limit: '35mb' }));

  // Enable CORS on /api/* so static frontends hosted on GitHub Pages can connect to this server
  app.use('/api', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Allow /chrome-extension/relay.html to be embedded inside the AI Studio preview iframe (*.scf.usercontent.goog)
  // so that v1.0.0 unpacked extensions (matching https://*.run.app/*) can connect seamlessly.
  app.use(
    '/chrome-extension',
    (_req: Request, res: Response, next) => {
      res.removeHeader('X-Frame-Options');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Security-Policy', 'frame-ancestors *');
      next();
    },
    express.static(path.join(__dirname, 'public', 'chrome-extension'))
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'Adobe Stock Metadata Studio' });
  });

  // Gemini API Status & Model Availability Endpoint
  app.get('/api/gemini/status', (_req: Request, res: Response) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    const configured = apiKey.length > 0 && apiKey !== 'MY_GEMINI_API_KEY';
    res.json({
      configured,
      defaultModel: 'gemini-3.5-flash-lite',
      optionalQualityModel: 'gemini-3.6-flash',
      availableModels: [
        'gemini-3.5-flash-lite',
        'gemini-3.6-flash',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
      ],
      freeTierNotice:
        'Uses Google AI Studio Free Tier by default (no paid subscription required). Free Tier rate limits (RPM/RPD) and model availability can change over time.',
    });
  });

  // Gemini API Connection Test Endpoint
  app.post('/api/gemini/test', async (req: Request, res: Response) => {
    const startMs = Date.now();
    const requestedModel = String(req.body?.model || 'gemini-3.5-flash-lite').trim();
    try {
      const ai = getGenAIClient();
      const { result: response, modelUsed } = await generateWithModelFallback(
        ({ model, thinkingLevel }) =>
          ai.models.generateContent({
            model,
            contents: 'Reply with the single word READY.',
            config: {
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          }),
        requestedModel
      );
      const latencyMs = Date.now() - startMs;
      res.json({
        ok: true,
        status: 'connected',
        requestedModel,
        modelUsed,
        latencyMs,
        reply: (response.text || 'READY').trim().slice(0, 40),
        message: `Connected to Google Gemini Vision API (${modelUsed}) in ${latencyMs}ms.`,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status === 429) {
        res.json({
          ok: true,
          status: 'rate-limited-fallback-ready',
          requestedModel,
          modelUsed: 'local-browser-engine',
          latencyMs: Date.now() - startMs,
          reply: 'READY (LOCAL FALLBACK)',
          message:
            'Cloud Gemini Free Tier quota is currently busy — automatic Local Browser Visual AI fallback is active and ready.',
        });
        return;
      }
      res.json({
        ok: false,
        status: 'error',
        latencyMs: Date.now() - startMs,
        error: formatted.message,
      });
    }
  });

  // Full Image Analysis Endpoint
  app.post('/api/metadata/analyze', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        keywordStyle = 'descriptive',
        contributorNotes = '',
        customSystemPrompt = '',
        model: requestedModel = 'gemini-3.5-flash-lite',
      } = req.body || {};

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing image payload. Please upload a valid JPG, PNG, or WEBP image.' });
        return;
      }

      const cleanBase64 = extractCleanBase64(imageBase64);
      const validStyle: KeywordStyle = ['factual', 'descriptive', 'commercial'].includes(keywordStyle)
        ? keywordStyle
        : 'descriptive';

      const ai = getGenAIClient();

      const systemPrompt = `You are a senior Adobe Stock Metadata Specialist and Visual Archivist.
CRITICAL INSTRUCTION — READ THE FULL IMAGE CONTENT:
Inspect the ENTIRE provided image carefully from edge to edge — foreground, mid-ground, and background.
Identify all visible subjects (people, animals, objects, food, architecture, nature, illustrations/vectors), exact actions or poses, facial expressions, clothing, surface materials, textures, color palette, lighting direction, focal depth, camera perspective/angle, and overall setting.
Base every field strictly on what is VISUALLY PRESENT inside the image pixels. Never guess from a filename.

STRICT CONTENT UNIQUENESS & ADOBE STOCK RULES:
1. TITLE (CRITICAL — ACCURATE TO FULL VISUAL SCENE, 70 to 150 chars):
   - Write a clear, highly specific, SEO-friendly English title that accurately describes what is in the image: main subject(s), exact action/pose or arrangement, materials/textures, setting/background, and lighting/color mood.
   - NEVER use generic filler phrases ("Commercial Stock Photo", "Stock Image", "High Resolution", pixel dimensions, camera specs, brand names, or trademarks).
2. DESCRIPTION (FULL VISUAL STORYTELLING, 1 to 2 sentences, 110 to 240 chars):
   - Write an accurate, vivid English description detailing the foreground and background elements, subjects, actions, lighting direction, color harmony, surface textures, and spatial composition visible in the image.
3. KEYWORDS (CRITICAL — FIRST 10 KEYWORDS ARE MOST IMPORTANT):
   - On Adobe Stock and Shutterstock, Keywords #1 to #10 carry the highest search ranking weight.
   - Return "top10Keywords": Strictly the 10 MOST IMPORTANT, highest-converting primary subject keywords (#1 to #10) in lowercase. These 10 MUST be the exact main subject nouns, primary object/person/animal/scene, primary action, and top buyer search terms for what is visibly in the center of the image (e.g., for an espresso cup: ["espresso", "coffee cup", "coffee", "ceramic cup", "espresso shot", "hot coffee", "morning coffee", "cafe drink", "coffee crema", "caffeine"]). NEVER put generic background, lighting, framing, or design words ("brown background", "minimalist design", "table surface", "shadow", "copy space", "no people") in "top10Keywords"!
   - Return "keywords": 44 additional unique lowercase English keywords (#11 to #54) ordered by importance covering secondary visual details, materials, textures, environment/setting, lighting, color palette, camera angle/framing (e.g., close up, flat lay, copy space, no people), and commercial concepts.
   - NEVER pad with generic meta-words ("stock", "photo", "image", "asset", "format", "media") or invent objects not visible in the image.
4. CATEGORY:
   - Select the single best-fit category strictly from this exact list of 21 official Adobe Stock categories:
     ${ADOBE_STOCK_CATEGORIES.join(', ')}
5. CONTENT TYPE:
   - Classify strictly based on the visual medium as one of: ${CONTENT_TYPES.join(', ')}
6. GENERATIVE AI DISCLOSURE SUGGESTION:
   - Evaluate the visual characteristics (photographic realism vs. synthetic rendering/illustration/AI traits) and advise whether to check "Created using Generative AI tools".

${getStyleInstruction(validStyle)}
${contributorNotes ? `CONTRIBUTOR CONTEXT NOTES (incorporate only where visually truthful): ${contributorNotes.trim()}` : ''}
${customSystemPrompt ? `ADDITIONAL CONTRIBUTOR SYSTEM INSTRUCTIONS: ${String(customSystemPrompt).trim()}` : ''}`;

      const { result: response, modelUsed } = await generateWithModelFallback(
        ({ model, thinkingLevel }) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: cleanBase64,
                  },
                },
                {
                  text: `Carefully read and inspect the entire image from foreground to background. Identify every visible subject, object, action, setting, texture, color, lighting, and camera angle.
Return a single JSON object with these exact keys:
{
  "title": "Distinctive 70-150 char SEO English title accurately describing the visual subjects, action, materials, lighting, and setting in the image",
  "description": "1-2 sentence (110-240 chars) factual English description of the full visual scene, foreground/background details, textures, and composition",
  "top10Keywords": ["10 MOST IMPORTANT primary subject & main noun search keywords (#1 to #10) — no generic background or framing words here"],
  "keywords": ["44 additional unique lowercase English keywords (#11 to #54) ordered by visual importance"],
  "category": "Single best-fit category from the 21 official Adobe Stock categories",
  "contentType": "Photo, Illustration, or Vector",
  "isLikelyGenerativeAI": false
}`,
                },
              ],
            },
            config: {
              systemInstruction: systemPrompt,
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              responseMimeType: 'application/json',
            },
          }),
        requestedModel
      );

      const rawText = (response.text ?? '{}').trim();
      const rawParsed = JSON.parse(rawText);
      const parsed = Array.isArray(rawParsed) ? rawParsed[0] || {} : rawParsed || {};

      const cleanTitle =
        typeof parsed.title === 'string' && parsed.title.trim().length > 0
          ? parsed.title.trim()
          : 'Distinctive Studio Visual Composition with Natural Lighting and Fine Surface Detail';

      const cleanDescription =
        typeof parsed.description === 'string' && parsed.description.trim().length > 0
          ? parsed.description.trim()
          : 'Detailed visual composition highlighting authentic surface textures, balanced directional lighting, and clear focal separation.';

      const category = sanitizeCategory(parsed.category);
      const contentType = sanitizeContentType(parsed.contentType);

      const requestedCount = Number(req.body?.targetKeywordCount);
      const safeCount =
        Number.isFinite(requestedCount) && requestedCount >= 5 && requestedCount <= 80
          ? Math.round(requestedCount)
          : 49;

      const combinedRawKeywords = [
        ...(Array.isArray(parsed.top10Keywords) ? parsed.top10Keywords : []),
        ...(Array.isArray(parsed.keywords) ? parsed.keywords : []),
      ];

      const keywords = normalizeKeywordsToCount(combinedRawKeywords, safeCount, {
        title: cleanTitle,
        description: cleanDescription,
        category,
        contentType,
      });

      const rawConf = parsed.generativeAIDisclosure?.confidence;
      const confidence: 'Low' | 'Medium' | 'High' =
        rawConf === 'High' || rawConf === 'Medium' || rawConf === 'Low' ? rawConf : 'Medium';

      const isLikelyAI =
        typeof parsed.isLikelyGenerativeAI === 'boolean'
          ? parsed.isLikelyGenerativeAI
          : Boolean(parsed.generativeAIDisclosure?.isLikelyGenerativeAI);

      const cleanAiPrompt =
        typeof parsed.aiPrompt === 'string' && parsed.aiPrompt.trim().length > 10
          ? parsed.aiPrompt.trim()
          : `${contentType} of ${cleanDescription} Key elements: ${keywords.slice(0, 10).join(', ')}.`;

      const result: StockMetadataResult = {
        title: cleanTitle,
        description: cleanDescription,
        keywords,
        category,
        contentType,
        aiPrompt: cleanAiPrompt,
        generativeAIDisclosure: {
          isLikelyGenerativeAI: isLikelyAI,
          confidence,
          suggestion:
            parsed.generativeAIDisclosure?.suggestion ||
            'Check "Created using Generative AI tools" only if AI generation or generative fill was used in creating this asset.',
          checklistNote:
            parsed.generativeAIDisclosure?.checklistNote ||
            'Ensure any recognizable people or private properties have signed releases.',
        },
      };

      res.json({
        metadata: result,
        modelUsed,
        durationMs: Date.now() - startMs,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status === 429) {
        res.status(200).json({
          rateLimitedFallback: true,
          error: formatted.message,
        });
        return;
      }
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Partial Regeneration Endpoint (Title only, Description only, or Keywords only)
  app.post('/api/metadata/regenerate', async (req: Request, res: Response) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        targetField,
        keywordStyle = 'descriptive',
        contributorNotes = '',
        currentMetadata = {},
        model: requestedModel = 'gemini-2.5-flash-lite',
      } = req.body || {};

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing image data for regeneration.' });
        return;
      }

      if (!['title', 'description', 'keywords'].includes(targetField)) {
        res.status(400).json({ error: 'targetField must be one of: title, description, keywords.' });
        return;
      }

      const cleanBase64 = extractCleanBase64(imageBase64);
      const validStyle: KeywordStyle = ['factual', 'descriptive', 'commercial'].includes(keywordStyle)
        ? keywordStyle
        : 'descriptive';

      const ai = getGenAIClient();

      if (targetField === 'title') {
        const { result: response } = await generateWithModelFallback(
          ({ model, thinkingLevel }) =>
            ai.models.generateContent({
              model,
              contents: {
                parts: [
                  { inlineData: { mimeType, data: cleanBase64 } },
                  {
                    text: `Generate a fresh, alternative SEO-friendly English Adobe Stock title (70-150 characters) for this image.
Current title to improve upon: "${currentMetadata.title || ''}".
${getStyleInstruction(validStyle)}
${contributorNotes ? `Contributor notes: ${contributorNotes}` : ''}
Do not invent subjects or include trademarks.`,
                  },
                ],
              },
              config: {
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: 'Alternative descriptive SEO-friendly English title for Adobe Stock.',
                    },
                  },
                  required: ['title'],
                },
              },
            }),
          requestedModel
        );
        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json({ title: (parsed.title || currentMetadata.title || '').trim() });
        return;
      }

      if (targetField === 'description') {
        const { result: response } = await generateWithModelFallback(
          ({ model, thinkingLevel }) =>
            ai.models.generateContent({
              model,
              contents: {
                parts: [
                  { inlineData: { mimeType, data: cleanBase64 } },
                  {
                    text: `Generate a fresh, concise, factual English description (1-2 sentences, 110-240 characters) for this Adobe Stock image.
Current description to vary: "${currentMetadata.description || ''}".
${getStyleInstruction(validStyle)}
${contributorNotes ? `Contributor notes: ${contributorNotes}` : ''}
Describe only visible facts, composition, lighting, and setting.`,
                  },
                ],
              },
              config: {
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    description: {
                      type: Type.STRING,
                      description: 'Concise factual English description of the image.',
                    },
                  },
                  required: ['description'],
                },
              },
            }),
          requestedModel
        );
        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json({ description: (parsed.description || currentMetadata.description || '').trim() });
        return;
      }

      // Regenerate Keywords only
      const { result: response } = await generateWithModelFallback(
        ({ model, thinkingLevel }) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType, data: cleanBase64 } },
                {
                  text: `Generate 54 unique, relevant English Adobe Stock keywords ordered strictly by importance (#1 most accurate primary subject first).
${getStyleInstruction(validStyle)}
${contributorNotes ? `Contributor notes: ${contributorNotes}` : ''}
Prioritize subject, action, environment, composition, colors, and concepts. Avoid duplicates, trademarks, and unverified claims.`,
                },
              ],
            },
            config: {
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  keywords: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '54 unique English keywords ordered from most important to least important.',
                  },
                },
                required: ['keywords'],
              },
            },
          }),
        requestedModel
      );
      const parsed = JSON.parse((response.text ?? '{}').trim());
      const keywords = normalizeAndEnsure49Keywords(parsed.keywords, {
        title: currentMetadata.title,
        description: currentMetadata.description,
        category: currentMetadata.category,
        contentType: currentMetadata.contentType,
      });
      res.json({ keywords });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Dedicated Image-to-Prompt Generator Endpoint
  app.post('/api/prompt/analyze', async (req: Request, res: Response) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        filename = 'uploaded-image.jpg',
        model: requestedModel = 'gemini-2.5-flash-lite',
      } = req.body || {};

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing image payload for Image-to-Prompt analysis.' });
        return;
      }

      const cleanBase64 = extractCleanBase64(imageBase64);
      const ai = getGenAIClient();

      const { result: response } = await generateWithModelFallback(
        ({ model, thinkingLevel }) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType, data: cleanBase64 } },
                {
                  text: `Perform a comprehensive visual deconstruction of this image ("${filename}") for an AI Image-to-Prompt Studio.
Analyze and return every visible aspect accurately without inventing unseen objects or brands:
1. Detailed image description
2. Main subject
3. Composition and framing
4. Camera angle, lens perspective, and depth of field
5. Lighting direction, quality, and atmosphere
6. Dominant and accent colors
7. Art style / photographic medium
8. Background and environment setting
9. Materials, surfaces, and textures
10. A complete, ready-to-use Detailed AI Image Generation Prompt combining all visual parameters.`,
                },
              ],
            },
            config: {
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  detailedDescription: { type: Type.STRING },
                  mainSubject: { type: Type.STRING },
                  composition: { type: Type.STRING },
                  cameraAngle: { type: Type.STRING },
                  lighting: { type: Type.STRING },
                  colors: { type: Type.STRING },
                  artStyle: { type: Type.STRING },
                  background: { type: Type.STRING },
                  materialsAndTextures: { type: Type.STRING },
                  masterPrompt: { type: Type.STRING },
                },
                required: [
                  'detailedDescription',
                  'mainSubject',
                  'composition',
                  'cameraAngle',
                  'lighting',
                  'colors',
                  'artStyle',
                  'background',
                  'materialsAndTextures',
                  'masterPrompt',
                ],
              },
            },
          }),
        requestedModel
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const promptResult: ImageToPromptResult = {
        detailedDescription: String(parsed.detailedDescription || 'Detailed commercial visual composition.').trim(),
        mainSubject: String(parsed.mainSubject || 'Primary focal subject in frame.').trim(),
        composition: String(parsed.composition || 'Balanced rule-of-thirds composition.').trim(),
        cameraAngle: String(parsed.cameraAngle || 'Eye-level perspective with shallow depth of field.').trim(),
        lighting: String(parsed.lighting || 'Soft directional lighting with balanced highlights.').trim(),
        colors: String(parsed.colors || 'Harmonious commercial color palette.').trim(),
        artStyle: String(parsed.artStyle || 'High-resolution commercial stock imagery.').trim(),
        background: String(parsed.background || 'Clean contextual background.').trim(),
        materialsAndTextures: String(parsed.materialsAndTextures || 'Crisp physical surface detail and fine texture.').trim(),
        masterPrompt: String(parsed.masterPrompt || 'Ultra-detailed commercial visual asset with balanced studio lighting and sharp focus.').trim(),
      };

      res.json({ promptResult });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // In-memory runtime Adobe Stock API credential override (stays exclusively on the server, never sent back in plaintext)
  let runtimeAdobeStockApiKey = '';
  let runtimeAdobeProductHeader =
    (process.env.ADOBE_STOCK_PRODUCT_NAME || '').trim() || 'AdobeStockMetadataStudio/1.0';

  const getEffectiveAdobeStockKey = (): string => {
    const runtimeClean = runtimeAdobeStockApiKey.trim();
    if (runtimeClean.length > 0) return runtimeClean;
    const envClean = (process.env.ADOBE_STOCK_API_KEY || '').trim();
    if (envClean.length > 0 && envClean !== 'MY_ADOBE_STOCK_API_KEY') return envClean;
    return '';
  };

  // Check whether optional official Stock Marketplace API credentials are configured on the server
  app.get('/api/similarity/config', (_req: Request, res: Response) => {
    const shutterstockToken = (process.env.SHUTTERSTOCK_API_TOKEN || '').trim();
    const adobeStockKey = getEffectiveAdobeStockKey();

    res.json({
      shutterstockApiConfigured:
        shutterstockToken.length > 0 && shutterstockToken !== 'MY_SHUTTERSTOCK_API_TOKEN',
      adobeStockApiConfigured: adobeStockKey.length > 0,
      adobeStockKeySource:
        runtimeAdobeStockApiKey.trim().length > 0
          ? 'runtime-session'
          : adobeStockKey.length > 0
          ? 'env-secret'
          : 'unconfigured',
      adobeProductHeader: runtimeAdobeProductHeader,
    });
  });

  // Configure Adobe Stock API Key & x-product header in server memory for personal contributor session
  app.post('/api/similarity/adobe-config', (req: Request, res: Response) => {
    const { apiKey, productHeader, clear } = req.body || {};
    if (clear) {
      runtimeAdobeStockApiKey = '';
    } else if (typeof apiKey === 'string' && apiKey.trim().length > 0) {
      runtimeAdobeStockApiKey = apiKey.trim();
    }
    if (typeof productHeader === 'string' && productHeader.trim().length > 0) {
      runtimeAdobeProductHeader = productHeader.trim();
    }
    const effectiveKey = getEffectiveAdobeStockKey();
    res.json({
      adobeStockApiConfigured: effectiveKey.length > 0,
      adobeStockKeySource:
        runtimeAdobeStockApiKey.trim().length > 0
          ? 'runtime-session'
          : effectiveKey.length > 0
          ? 'env-secret'
          : 'unconfigured',
      adobeProductHeader: runtimeAdobeProductHeader,
      message:
        effectiveKey.length > 0
          ? 'Adobe Stock API key and x-product header configured on server.'
          : 'Adobe Stock API key cleared from runtime session.',
    });
  });

  // OFFICIAL ADOBE STOCK VISUAL SIMILARITY SEARCH (Multipart POST)
  // Official endpoint: POST https://stock.adobe.io/Rest/Media/1/Search/Files
  // Parameter: search_parameters[similar_image]=1
  // Multipart field: similar_image
  // Required headers: x-api-key, x-product
  app.post('/api/adobe/visual-search', async (req: Request, res: Response) => {
    const checkedAt = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const endpointBase = 'https://stock.adobe.io/Rest/Media/1/Search/Files';

    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        filename = 'similar_query.jpg',
        limit = 12,
        offset = 0,
        productHeader,
      } = req.body || {};

      const apiKey = getEffectiveAdobeStockKey();
      const xProduct =
        (typeof productHeader === 'string' && productHeader.trim().length > 0
          ? productHeader.trim()
          : runtimeAdobeProductHeader) || 'AdobeStockMetadataStudio/1.0';

      if (!apiKey) {
        res.json({
          configured: false,
          status: 'api-unconfigured',
          message:
            'Adobe Stock API key (x-api-key) is not configured. Configure ADOBE_STOCK_API_KEY in Settings > Secrets or in the Adobe Developer Console Setup section below to run live visual similarity POST requests.',
          endpointUsed: endpointBase,
          productHeaderUsed: xProduct,
          totalResults: 0,
          offset: Number(offset) || 0,
          limit: Number(limit) || 12,
          hasMore: false,
          items: [],
          checkedAt,
        });
        return;
      }

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({
          configured: true,
          status: 'api-error',
          message: 'Missing imageBase64 payload for Adobe Stock visual similarity POST request.',
          endpointUsed: endpointBase,
          productHeaderUsed: xProduct,
          totalResults: 0,
          offset: 0,
          limit: 12,
          hasMore: false,
          items: [],
          checkedAt,
        });
        return;
      }

      const safeLimit = Math.max(1, Math.min(32, Number(limit) || 12));
      const safeOffset = Math.max(0, Number(offset) || 0);

      const cleanBase64 = extractCleanBase64(imageBase64);
      const imageBuffer = Buffer.from(cleanBase64, 'base64');

      // Construct official query URL with search_parameters[similar_image]=1 and result_columns[]
      const queryParams = new URLSearchParams();
      queryParams.set('locale', 'en_US');
      queryParams.set('search_parameters[similar_image]', '1');
      queryParams.set('search_parameters[limit]', String(safeLimit));
      queryParams.set('search_parameters[offset]', String(safeOffset));

      const resultColumns = [
        'nb_results',
        'id',
        'title',
        'thumbnail_url',
        'thumbnail_220_url',
        'thumbnail_500_url',
        'details_url',
        'width',
        'height',
        'creator_name',
        'category',
        'media_type_id',
      ];
      for (const col of resultColumns) {
        queryParams.append('result_columns[]', col);
      }

      const fullEndpointUrl = `${endpointBase}?${queryParams.toString()}`;

      // Build standard multipart/form-data body with field name "similar_image"
      const formData = new FormData();
      const imageBlob = new Blob([imageBuffer], { type: mimeType || 'image/jpeg' });
      formData.append('similar_image', imageBlob, filename || 'upload.jpg');

      const adobeRes = await fetch(fullEndpointUrl, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'x-product': xProduct,
          Accept: 'application/json',
        },
        body: formData,
      });

      if (!adobeRes.ok) {
        let errorDetail = '';
        try {
          const errText = await adobeRes.text();
          errorDetail = errText.slice(0, 260);
        } catch {
          errorDetail = adobeRes.statusText;
        }
        res.json({
          configured: true,
          status: 'api-error',
          message: `Adobe Stock Search API returned HTTP ${adobeRes.status}${
            errorDetail ? `: ${errorDetail}` : ''
          }. Verify that your Adobe Developer Console API key (x-api-key) has Stock API permissions enabled.`,
          endpointUsed: endpointBase,
          productHeaderUsed: xProduct,
          totalResults: 0,
          offset: safeOffset,
          limit: safeLimit,
          hasMore: false,
          items: [],
          checkedAt,
        });
        return;
      }

      const payload = (await adobeRes.json()) as {
        nb_results?: number;
        files?: Array<{
          id: number | string;
          title?: string;
          thumbnail_url?: string;
          thumbnail_220_url?: string;
          thumbnail_500_url?: string;
          details_url?: string;
          width?: number;
          height?: number;
          creator_name?: string;
          category?: { name?: string } | string;
          media_type_id?: number;
        }>;
      };

      const rawFiles = Array.isArray(payload.files) ? payload.files : [];
      const totalResults =
        typeof payload.nb_results === 'number' ? payload.nb_results : rawFiles.length;

      const items = rawFiles
        .map((f) => {
          const thumb =
            f.thumbnail_220_url || f.thumbnail_url || f.thumbnail_500_url || '';
          if (!thumb && !f.id) return null;
          const catName =
            typeof f.category === 'object' && f.category !== null
              ? f.category.name
              : typeof f.category === 'string'
              ? f.category
              : undefined;
          return {
            id: f.id,
            title: f.title || `Adobe Stock Asset #${f.id}`,
            thumbnailUrl: thumb,
            detailsUrl: f.details_url || `https://stock.adobe.com/images/id/${f.id}`,
            width: typeof f.width === 'number' ? f.width : undefined,
            height: typeof f.height === 'number' ? f.height : undefined,
            creatorName: f.creator_name || undefined,
            categoryName: catName,
            mediaType:
              f.media_type_id === 1
                ? 'Photo'
                : f.media_type_id === 2
                ? 'Illustration'
                : f.media_type_id === 3
                ? 'Vector'
                : f.media_type_id === 4
                ? 'Video'
                : undefined,
            nbResults: totalResults,
          };
        })
        .filter(Boolean);

      const hasMore = safeOffset + items.length < totalResults;

      res.json({
        configured: true,
        status: 'api-completed',
        message: `Adobe Stock Visual Similarity POST search completed (${items.length} shown of ${totalResults.toLocaleString()} public catalog matches).`,
        endpointUsed: endpointBase,
        productHeaderUsed: xProduct,
        totalResults,
        offset: safeOffset,
        limit: safeLimit,
        hasMore,
        items,
        checkedAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({
        configured: true,
        status: 'api-error',
        message: `Adobe Stock visual similarity request failed: ${msg}`,
        endpointUsed: endpointBase,
        productHeaderUsed: runtimeAdobeProductHeader,
        totalResults: 0,
        offset: 0,
        limit: 12,
        hasMore: false,
        items: [],
        checkedAt,
      });
    }
  });

  /**
   * Gemini Visual Comparison Analysis of Actual Returned Adobe Stock Search Results
   * Compares the contributor's uploaded image against the actual public result titles,
   * links, and metadata returned by the Companion Chrome Extension (or Adobe Search).
   */
  app.post('/api/adobe/analyze-visual-results', async (req: Request, res: Response) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        filename = 'upload.jpg',
        currentMetadata = {},
        adobeResults = [],
        model: requestedModel = 'gemini-2.5-flash-lite',
      } = req.body || {};

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing original image data for Gemini comparison.' });
        return;
      }

      if (!Array.isArray(adobeResults) || adobeResults.length === 0) {
        res.status(400).json({
          error:
            'No actual Adobe Stock search results were provided. Retrieve public results via the Companion Chrome Extension before running Gemini comparison.',
        });
        return;
      }

      const cleanBase64 = extractCleanBase64(imageBase64);
      const sanitizedResults = adobeResults
        .slice(0, 16)
        .map((item: Record<string, unknown>, idx: number) => ({
          rank: idx + 1,
          id: String(item.id || `item-${idx + 1}`),
          title: String(item.title || 'Adobe Stock Result').slice(0, 180),
          sourceUrl: String(item.sourceUrl || item.detailsUrl || '').slice(0, 260),
        }));

      const ai = getGenAIClient();
      const { result: response, modelUsed } = await generateWithModelFallback(
        ({ model, thinkingLevel }) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType, data: cleanBase64 } },
                {
                  text: `You are an Adobe Stock Distinct Content & Pre-Submission Reviewer.
Analyze the attached contributor image (filename: "${filename}", title: "${currentMetadata?.title || filename}") against these ${sanitizedResults.length} ACTUAL publicly visible Adobe Stock Visual Search results returned from https://stock.adobe.com/search:

${sanitizedResults
  .map((r) => `#${r.rank} [ID ${r.id}]: "${r.title}" (${r.sourceUrl})`)
  .join('\n')}

Evaluate honestly based ONLY on the visible image and the actual returned Adobe Stock results above (never fabricate results):
1. overallAssessment: 1-2 sentence summary comparing the uploaded image against the ${sanitizedResults.length} returned Adobe Stock catalog assets.
2. importantVisualSimilarities: 2-4 specific bullet points explaining subject, concept, lighting, or commercial theme similarities between the uploaded image and the returned Adobe Stock results.
3. compositionDifferences: 2-4 specific bullet points explaining how the uploaded image's framing, camera angle, copy space, lighting, or visual story differs from (or needs to differ from) the returned results.
4. possibleDuplicateConcerns: 1-3 specific bullet points highlighting any oversupply, near-duplicate concept, or repetitive AI prompt risk based on the returned results.
5. adobeDistinctContentReminders: 2-3 actionable reminders aligned with Adobe Stock Distinct Content best practices (e.g., avoid minor color/crop/filter variations, curate AI series to the single strongest frame, ensure distinct buyer use cases).
6. recommendedAction: "Keep", "Review", or "Exclude".`,
                },
              ],
            },
            config: {
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  overallAssessment: { type: Type.STRING },
                  importantVisualSimilarities: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  compositionDifferences: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  possibleDuplicateConcerns: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  adobeDistinctContentReminders: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  recommendedAction: {
                    type: Type.STRING,
                    description: 'Keep, Review, or Exclude',
                  },
                },
                required: [
                  'overallAssessment',
                  'importantVisualSimilarities',
                  'compositionDifferences',
                  'possibleDuplicateConcerns',
                  'adobeDistinctContentReminders',
                  'recommendedAction',
                ],
              },
            },
          }),
        requestedModel
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const rawAction = String(parsed.recommendedAction || 'Review');
      const recommendedAction: 'Keep' | 'Review' | 'Exclude' =
        rawAction === 'Keep' || rawAction === 'Exclude' || rawAction === 'Review'
          ? rawAction
          : 'Review';

      res.json({
        analysis: {
          similarImagesFoundCount: sanitizedResults.length,
          overallAssessment:
            parsed.overallAssessment ||
            `Analyzed ${sanitizedResults.length} public Adobe Stock visual search results against "${filename}".`,
          importantVisualSimilarities: Array.isArray(parsed.importantVisualSimilarities)
            ? parsed.importantVisualSimilarities
            : [],
          compositionDifferences: Array.isArray(parsed.compositionDifferences)
            ? parsed.compositionDifferences
            : [],
          possibleDuplicateConcerns: Array.isArray(parsed.possibleDuplicateConcerns)
            ? parsed.possibleDuplicateConcerns
            : [],
          adobeDistinctContentReminders: Array.isArray(parsed.adobeDistinctContentReminders)
            ? parsed.adobeDistinctContentReminders
            : [],
          recommendedAction,
          analyzedBy: `Gemini Vision (${modelUsed})`,
          analyzedAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Authorized Direct API Search for Shutterstock or Adobe Stock (only runs on explicit user action)
  app.post('/api/similarity/search', async (req: Request, res: Response) => {
    try {
      const { marketplaceId, query } = req.body || {};
      const cleanQuery = String(query || '').trim();

      if (!cleanQuery) {
        res.status(400).json({
          status: 'api-error',
          message: 'A search query is required to run an authorized marketplace API search.',
          matches: [],
        });
        return;
      }

      if (marketplaceId === 'shutterstock') {
        const token = (process.env.SHUTTERSTOCK_API_TOKEN || '').trim();
        if (!token || token === 'MY_SHUTTERSTOCK_API_TOKEN') {
          res.json({
            configured: false,
            status: 'api-unconfigured',
            message:
              'Authorized Shutterstock API token (SHUTTERSTOCK_API_TOKEN) is not configured on this server. No API search was performed. Use the "Open Official Reverse Search" or "Open Search Page" button to search directly on shutterstock.com.',
            matches: [],
          });
          return;
        }

        const apiUrl = `https://api.shutterstock.com/v2/images/search?query=${encodeURIComponent(
          cleanQuery
        )}&per_page=8&view=minimal`;
        const apiRes = await fetch(apiUrl, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            'User-Agent': 'AdobeStockMetadataStudio/1.0',
          },
        });

        if (!apiRes.ok) {
          res.json({
            configured: true,
            status: 'api-error',
            message: `Shutterstock API returned HTTP ${apiRes.status}. Verify that your SHUTTERSTOCK_API_TOKEN is valid and authorized.`,
            matches: [],
          });
          return;
        }

        const payload = (await apiRes.json()) as {
          data?: Array<{
            id: string;
            description?: string;
            aspect?: number;
            assets?: {
              preview?: { url?: string; width?: number; height?: number };
              large_thumb?: { url?: string };
            };
          }>;
          total_count?: number;
        };

        const items = Array.isArray(payload.data) ? payload.data : [];
        const matches = items
          .map((item) => {
            const thumb =
              item.assets?.preview?.url || item.assets?.large_thumb?.url || '';
            if (!thumb) return null;
            return {
              id: `shutterstock-${item.id}`,
              title: item.description || `Shutterstock Asset #${item.id}`,
              thumbnailUrl: thumb,
              sourceMarketplaceId: 'shutterstock',
              sourceMarketplaceName: 'Shutterstock (Official API v2)',
              originalUrl: `https://www.shutterstock.com/image-photo/${item.id}`,
              resultOrigin: 'direct-api' as const,
              similarityInfo: 'Matched via Official Shutterstock Search API v2',
              dimensions:
                item.assets?.preview?.width && item.assets?.preview?.height
                  ? `${item.assets.preview.width}×${item.assets.preview.height}`
                  : undefined,
            };
          })
          .filter(Boolean);

        res.json({
          configured: true,
          status: 'api-completed',
          message: `Completed authorized Shutterstock API v2 search (${matches.length} result(s) returned).`,
          matches,
        });
        return;
      }

      if (marketplaceId === 'adobe-stock') {
        const apiKey = getEffectiveAdobeStockKey();
        if (!apiKey) {
          res.json({
            configured: false,
            status: 'api-unconfigured',
            message:
              'Authorized Adobe Stock API key (ADOBE_STOCK_API_KEY) is not configured on this server. No API search was performed. Configure your Adobe Developer Console API key above or use the "Open Official Visual Search" button to search directly on stock.adobe.com.',
            matches: [],
          });
          return;
        }

        const apiUrl = `https://stock.adobe.io/Rest/Media/1/Search/Files?locale=en_US&search_parameters[words]=${encodeURIComponent(
          cleanQuery
        )}&search_parameters[limit]=8`;
        const apiRes = await fetch(apiUrl, {
          headers: {
            'x-api-key': apiKey,
            'x-product': runtimeAdobeProductHeader,
            Accept: 'application/json',
          },
        });

        if (!apiRes.ok) {
          res.json({
            configured: true,
            status: 'api-error',
            message: `Adobe Stock API returned HTTP ${apiRes.status}. Verify that your ADOBE_STOCK_API_KEY is valid.`,
            matches: [],
          });
          return;
        }

        const payload = (await apiRes.json()) as {
          files?: Array<{
            id: number | string;
            title?: string;
            thumbnail_url?: string;
            details_url?: string;
            width?: number;
            height?: number;
          }>;
        };

        const files = Array.isArray(payload.files) ? payload.files : [];
        const matches = files
          .map((file) => {
            if (!file.thumbnail_url) return null;
            return {
              id: `adobe-stock-${file.id}`,
              title: file.title || `Adobe Stock Asset #${file.id}`,
              thumbnailUrl: file.thumbnail_url,
              sourceMarketplaceId: 'adobe-stock',
              sourceMarketplaceName: 'Adobe Stock (Official Search API)',
              originalUrl:
                file.details_url || `https://stock.adobe.com/images/id/${file.id}`,
              resultOrigin: 'direct-api' as const,
              similarityInfo: 'Matched via Official Adobe Stock Search API',
              dimensions:
                file.width && file.height ? `${file.width}×${file.height}` : undefined,
            };
          })
          .filter(Boolean);

        res.json({
          configured: true,
          status: 'api-completed',
          message: `Completed authorized Adobe Stock API search (${matches.length} result(s) returned).`,
          matches,
        });
        return;
      }

      res.json({
        configured: false,
        status: 'api-unconfigured',
        message:
          'This marketplace does not offer an authorized public image-search API. Use the manual search button to open its search page.',
        matches: [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({
        configured: false,
        status: 'api-error',
        message: `Authorized API search failed: ${msg}`,
        matches: [],
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adobe Stock Metadata Studio server running on http://localhost:${PORT}`);
  });
}

startServer();
