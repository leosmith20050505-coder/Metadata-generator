import {
  ADOBE_STOCK_CATEGORIES,
  AdobeStockCategory,
  ContentType,
  StockMetadataResult,
  buildImageToPromptFromMetadata,
  cleanKeyword,
  escapeCsvField,
} from './metadataUtils';

export type PlatformId =
  | 'adobe-stock'
  | 'shutterstock'
  | 'freepik'
  | 'vecteezy'
  | 'miricanvas'
  | 'canva'
  | '123rf'
  | 'depositphotos'
  | 'dreamstime'
  | 'istock'
  | 'getty-images'
  | 'alamy'
  | 'pngtree'
  | 'pikbest'
  | 'pond5'
  | 'envato'
  | 'bigstock'
  | 'universal'
  | 'zedge';

export type ProfileVerificationStatus = 'verified' | 'provisional';
export type AIDisclosurePolicy = 'allowed_with_disclosure' | 'prohibited' | 'restricted_channel';

export interface PlatformProfile {
  id: PlatformId;
  name: string;
  shortName: string;
  verificationStatus: ProfileVerificationStatus;
  verificationNote: string;
  titleRules: {
    maxLength: number;
    minLength: number;
    allowPunctuation: boolean;
    ruleSummary: string;
  };
  descriptionRules: {
    maxLength: number;
    minLength: number;
    usesTitleAsDescription?: boolean;
    ruleSummary: string;
  };
  keywordRules: {
    minCount: number;
    maxCount: number;
    delimiter: ', ' | ',';
    lowercaseOnly: boolean;
    ruleSummary: string;
  };
  supportedContentTypes: ContentType[];
  supportedFileExtensions: string[];
  categories: string[];
  aiPolicy: AIDisclosurePolicy;
  aiPolicySummary: string;
  csvHeaders: string[];
}

export interface PlatformAdaptedMetadata {
  platformId: PlatformId;
  title: string;
  description: string;
  keywords: string[];
  tags: string[];
  category: string;
  subcategory: string;
  contentType: ContentType;
  resolution: string;
  aspectRatio: string;
  aiPrompt: string;
  aiDisclosureRequired: boolean;
  aiPolicyWarning: string | null;
  aiDisclosureText: string;
  validationWarnings: string[];
}

export const ZEDGE_WALLPAPER_CATEGORIES = [
  'Abstract',
  'AMOLED & Dark',
  'Animals & Wildlife',
  'Anime & Manga',
  'Art & Illustration',
  'Cars & Vehicles',
  'City & Architecture',
  'Cute & Kawaii',
  'Fantasy & Sci-Fi',
  'Food & Drink',
  'Gaming',
  'Holiday & Seasonal',
  'Love & Romance',
  'Minimalist',
  'Nature & Landscapes',
  'Patterns & Textures',
  'Space & Astronomy',
  'Spiritual & Cultural',
  'Sports & Fitness',
  'Technology & Cyber',
  'Typography & Quotes',
  'Vintage & Retro',
] as const;

const ZEDGE_CATEGORY_MAP: Record<AdobeStockCategory, [string, string]> = {
  Animals: ['Animals & Wildlife', 'Nature Wallpapers'],
  Architecture: ['City & Architecture', 'Urban & Aesthetic'],
  Business: ['Minimalist', 'Modern Workspace'],
  Drinks: ['Food & Drink', 'Aesthetic Still Life'],
  'The Environment': ['Nature & Landscapes', 'Earth & Eco'],
  'States of Mind': ['Abstract', 'Mood & Aesthetic'],
  Food: ['Food & Drink', 'Culinary Art'],
  'Graphic Resources': ['Patterns & Textures', 'AMOLED & Dark'],
  'Hobbies and Leisure': ['Art & Illustration', 'Lifestyle'],
  Industry: ['Technology & Cyber', 'Industrial'],
  Landscapes: ['Nature & Landscapes', 'Scenic 4K'],
  Lifestyle: ['Minimalist', 'Daily Aesthetic'],
  People: ['Art & Illustration', 'Portraits & Vibe'],
  'Plants and Flowers': ['Nature & Landscapes', 'Botanical & Floral'],
  'Culture and Religion': ['Spiritual & Cultural', 'Heritage'],
  Science: ['Space & Astronomy', 'Futuristic'],
  'Social Issues': ['Typography & Quotes', 'Conceptual'],
  Sports: ['Sports & Fitness', 'Dynamic Action'],
  Technology: ['Technology & Cyber', 'Sci-Fi & Neon'],
  Transport: ['Cars & Vehicles', 'Motion & Speed'],
  Travel: ['Nature & Landscapes', 'World Destinations'],
};

const SHUTTERSTOCK_CATEGORY_MAP: Record<AdobeStockCategory, [string, string]> = {
  Animals: ['Animals/Wildlife', 'Nature'],
  Architecture: ['Buildings/Landmarks', 'Interiors'],
  Business: ['Business/Finance', 'People'],
  Drinks: ['Food and Drink', 'Objects'],
  'The Environment': ['Nature', 'Parks/Outdoor'],
  'States of Mind': ['People', 'Abstract'],
  Food: ['Food and Drink', 'Objects'],
  'Graphic Resources': ['Backgrounds/Textures', 'Abstract'],
  'Hobbies and Leisure': ['Sports/Recreation', 'People'],
  Industry: ['Industrial', 'Business/Finance'],
  Landscapes: ['Nature', 'Parks/Outdoor'],
  Lifestyle: ['People', 'Beauty/Fashion'],
  People: ['People', 'Beauty/Fashion'],
  'Plants and Flowers': ['Nature', 'Parks/Outdoor'],
  'Culture and Religion': ['Religion', 'Holidays'],
  Science: ['Science', 'Healthcare/Medical'],
  'Social Issues': ['People', 'Miscellaneous'],
  Sports: ['Sports/Recreation', 'People'],
  Technology: ['Technology', 'Science'],
  Transport: ['Transportation', 'Industrial'],
  Travel: ['Buildings/Landmarks', 'Parks/Outdoor'],
};

const SUBCATEGORY_MAP: Record<AdobeStockCategory, string> = {
  Animals: 'Wildlife & Pets',
  Architecture: 'Exterior & Interior Design',
  Business: 'Corporate & Workspace',
  Drinks: 'Beverages & Refreshments',
  'The Environment': 'Ecology & Sustainability',
  'States of Mind': 'Emotion & Concept',
  Food: 'Culinary & Ingredients',
  'Graphic Resources': 'Backgrounds & Textures',
  'Hobbies and Leisure': 'Crafts & Recreation',
  Industry: 'Manufacturing & Engineering',
  Landscapes: 'Scenic Nature & Horizons',
  Lifestyle: 'Daily Living & Wellness',
  People: 'Portraits & Authentic Life',
  'Plants and Flowers': 'Botanical & Flora',
  'Culture and Religion': 'Traditions & Heritage',
  Science: 'Research & Laboratory',
  'Social Issues': 'Community & Global Topics',
  Sports: 'Athletics & Fitness',
  Technology: 'Digital & Innovation',
  Transport: 'Vehicles & Infrastructure',
  Travel: 'Destinations & Exploration',
};

export const DEFAULT_PLATFORM_PROFILES: PlatformProfile[] = [
  {
    id: 'adobe-stock',
    name: 'Adobe Stock',
    shortName: 'Adobe Stock',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented Adobe Stock Contributor CSV format and 49-keyword specification.',
    titleRules: {
      maxLength: 200,
      minLength: 15,
      allowPunctuation: false,
      ruleSummary: 'Clear SEO English title up to 200 chars (70–150 recommended). No brands or camera specs.',
    },
    descriptionRules: {
      maxLength: 500,
      minLength: 20,
      ruleSummary: 'Concise factual caption stored for IPTC and contributor reference.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 49,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Maximum 49 unique keywords ordered strictly by importance (#1–#10 highest weight).',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.eps', '.svg'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'allowed_with_disclosure',
    aiPolicySummary: 'Allowed with mandatory "Created using Generative AI tools" checkbox disclosure.',
    csvHeaders: ['Filename', 'Title', 'Keywords', 'Category', 'Releases'],
  },
  {
    id: 'shutterstock',
    name: 'Shutterstock',
    shortName: 'Shutterstock',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented Shutterstock Contributor CSV format (Description max 200 chars, max 50 keywords).',
    titleRules: {
      maxLength: 200,
      minLength: 20,
      allowPunctuation: true,
      ruleSummary: 'Used as the main Description/Title field on Shutterstock (max 200 chars).',
    },
    descriptionRules: {
      maxLength: 200,
      minLength: 20,
      usesTitleAsDescription: true,
      ruleSummary: 'Single Description field up to 200 characters (minimum 5 words).',
    },
    keywordRules: {
      minCount: 7,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '7 to 50 relevant English keywords separated by commas.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps'],
    categories: [
      'Abstract', 'Animals/Wildlife', 'Arts', 'Backgrounds/Textures', 'Beauty/Fashion',
      'Buildings/Landmarks', 'Business/Finance', 'Education', 'Food and Drink',
      'Healthcare/Medical', 'Holidays', 'Industrial', 'Interiors', 'Miscellaneous',
      'Nature', 'Objects', 'Parks/Outdoor', 'People', 'Religion', 'Science',
      'Signs/Symbols', 'Sports/Recreation', 'Technology', 'Transportation', 'Vintage',
    ],
    aiPolicy: 'prohibited',
    aiPolicySummary: 'Third-party Generative AI content is NOT accepted for contributor uploads on Shutterstock.',
    csvHeaders: ['Filename', 'Description', 'Keywords', 'Categories', 'Editorial', 'Mature content', 'Illustration'],
  },
  {
    id: 'freepik',
    name: 'Freepik',
    shortName: 'Freepik',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented Freepik Contributor CSV format (Title max 100 chars, up to 50 tags).',
    titleRules: {
      maxLength: 100,
      minLength: 15,
      allowPunctuation: false,
      ruleSummary: 'Descriptive English title up to 100 characters without special punctuation.',
    },
    descriptionRules: {
      maxLength: 300,
      minLength: 20,
      ruleSummary: 'Factual description / AI prompt disclosure when applicable.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '5 to 50 comma-separated English tags.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.eps', '.psd'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'allowed_with_disclosure',
    aiPolicySummary: 'Allowed with mandatory "Created with AI" flag, prompt, and base model disclosure.',
    csvHeaders: ['File name', 'Title', 'Keywords', 'Prompt', 'Model'],
  },
  {
    id: 'vecteezy',
    name: 'Vecteezy',
    shortName: 'Vecteezy',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented Vecteezy Contributor CSV specification (Filename, Title, Description, Keywords, License).',
    titleRules: {
      maxLength: 200,
      minLength: 15,
      allowPunctuation: false,
      ruleSummary: 'Minimum 3 words, max 200 characters, alphanumeric only.',
    },
    descriptionRules: {
      maxLength: 500,
      minLength: 25,
      ruleSummary: 'Detailed description up to 500 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '5 to 50 comma-separated keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.eps', '.svg'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'allowed_with_disclosure',
    aiPolicySummary: 'Allowed when marked as AI-Generated during upload.',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords', 'License'],
  },
  {
    id: 'miricanvas',
    name: 'MiriCanvas',
    shortName: 'MiriCanvas',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — MiriCanvas DesignHub uses element-type web/Excel templates (max 25 keywords).',
    titleRules: {
      maxLength: 100,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Concise element or photo title up to 100 characters.',
    },
    descriptionRules: {
      maxLength: 300,
      minLength: 15,
      ruleSummary: 'Context summary up to 300 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 25,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Up to 25 focused design & subject tags.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.png', '.svg', '.jpg', '.jpeg'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'restricted_channel',
    aiPolicySummary: 'Must declare AI usage per MiriCanvas DesignHub contributor rules.',
    csvHeaders: ['Filename', 'Title', 'Keywords', 'Category', 'Content Type', 'AI Generated'],
  },
  {
    id: 'canva',
    name: 'Canva',
    shortName: 'Canva',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Canva Creators uses embedded IPTC/XMP or portal metadata editor.',
    titleRules: {
      maxLength: 140,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Clean design-oriented title up to 140 characters.',
    },
    descriptionRules: {
      maxLength: 300,
      minLength: 15,
      ruleSummary: 'Visual description for accessibility and search.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 40,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Up to 40 comma-separated keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.svg'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'restricted_channel',
    aiPolicySummary: 'Verify Canva Creators program terms regarding standalone AI-generated assets.',
    csvHeaders: ['Filename', 'Title', 'Keywords', 'Description', 'Category', 'ContentType'],
  },
  {
    id: '123rf',
    name: '123RF',
    shortName: '123RF',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented 123RF Contributor CSV format (oldfilename, 123rf_filename, description, keywords, country).',
    titleRules: {
      maxLength: 200,
      minLength: 20,
      allowPunctuation: true,
      ruleSummary: 'Mapped to 123RF description column (max 200 chars).',
    },
    descriptionRules: {
      maxLength: 200,
      minLength: 20,
      usesTitleAsDescription: true,
      ruleSummary: 'Description column up to 200 characters.',
    },
    keywordRules: {
      minCount: 7,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '7 to 50 comma-separated English keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'allowed_with_disclosure',
    aiPolicySummary: 'Allowed with mandatory "ai generated" tag and disclosure checkbox.',
    csvHeaders: ['oldfilename', '123rf_filename', 'description', 'keywords', 'country'],
  },
  {
    id: 'depositphotos',
    name: 'Depositphotos',
    shortName: 'Depositphotos',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented Depositphotos CSV specification (Filename, description, keywords, Nudity, Editorial).',
    titleRules: {
      maxLength: 200,
      minLength: 20,
      allowPunctuation: true,
      ruleSummary: 'Mapped to Depositphotos description field (max 200 chars).',
    },
    descriptionRules: {
      maxLength: 200,
      minLength: 20,
      usesTitleAsDescription: true,
      ruleSummary: 'Factual description up to 200 characters.',
    },
    keywordRules: {
      minCount: 7,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '7 to 50 comma-separated English keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'restricted_channel',
    aiPolicySummary: 'Verify Depositphotos current Generative AI contributor policy prior to submission.',
    csvHeaders: ['Filename', 'description', 'keywords', 'Nudity', 'Editorial'],
  },
  {
    id: 'dreamstime',
    name: 'Dreamstime',
    shortName: 'Dreamstime',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented Dreamstime CSV layout supporting up to 80 keywords and distinct Title/Description.',
    titleRules: {
      maxLength: 130,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Image Name between 5 and 130 characters.',
    },
    descriptionRules: {
      maxLength: 255,
      minLength: 20,
      ruleSummary: 'Description up to 255 characters; must expand on the Image Name rather than duplicating it verbatim.',
    },
    keywordRules: {
      minCount: 10,
      maxCount: 80,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '10 to 80 comma-separated keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps', '.png'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'allowed_with_disclosure',
    aiPolicySummary: 'Allowed when properly tagged and declared as AI-generated.',
    csvHeaders: [
      'Filename', 'Image Name', 'Description', 'Category 1', 'Category 2', 'Category 3',
      'keywords', 'Free', 'W-EL', 'P-EL', 'SR-EL', 'SR-Price', 'Editorial', 'MR doc Ids', 'Pr Docs',
    ],
  },
  {
    id: 'istock',
    name: 'iStock',
    shortName: 'iStock',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — iStock/Getty ESP & DeepMeta require disambiguated controlled vocabulary matching on upload.',
    titleRules: {
      maxLength: 80,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Concise headline up to 80 characters.',
    },
    descriptionRules: {
      maxLength: 250,
      minLength: 20,
      ruleSummary: 'Clear caption describing who, what, and where (max 250 chars).',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '5 to 50 keywords (map to controlled vocabulary in ESP/DeepMeta).',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'prohibited',
    aiPolicySummary: 'Third-party Generative AI content is strictly PROHIBITED on iStock.',
    csvHeaders: ['file name', 'created date', 'description', 'country', 'brief code', 'title', 'keywords'],
  },
  {
    id: 'getty-images',
    name: 'Getty Images',
    shortName: 'Getty',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Getty Images ESP uses IPTC and controlled vocabulary mapping.',
    titleRules: {
      maxLength: 80,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Concise headline up to 80 characters.',
    },
    descriptionRules: {
      maxLength: 300,
      minLength: 20,
      ruleSummary: 'Factual commercial/editorial caption up to 300 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Up to 50 keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'prohibited',
    aiPolicySummary: 'Third-party Generative AI content is strictly PROHIBITED on Getty Images.',
    csvHeaders: ['file name', 'created date', 'description', 'country', 'brief code', 'title', 'keywords'],
  },
  {
    id: 'alamy',
    name: 'Alamy',
    shortName: 'Alamy',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Alamy primarily ingests embedded IPTC tags (10 Supertags + up to 40 additional keywords).',
    titleRules: {
      maxLength: 150,
      minLength: 15,
      allowPunctuation: true,
      ruleSummary: 'Alamy Caption field up to 150 characters.',
    },
    descriptionRules: {
      maxLength: 400,
      minLength: 20,
      ruleSummary: 'Extended description up to 400 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Up to 50 keywords (first 10 exported as Supertags).',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'prohibited',
    aiPolicySummary: 'Alamy prohibits AI-generated stock submissions.',
    csvHeaders: ['Filename', 'Caption', 'Supertags', 'Keywords', 'Category', 'Editorial'],
  },
  {
    id: 'pngtree',
    name: 'Pngtree',
    shortName: 'Pngtree',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Pngtree Contributor uses channel-specific Excel upload templates (max 35 keywords).',
    titleRules: {
      maxLength: 100,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Descriptive asset title up to 100 characters.',
    },
    descriptionRules: {
      maxLength: 250,
      minLength: 15,
      ruleSummary: 'Description up to 250 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 35,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '5 to 35 comma-separated keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.png', '.psd', '.eps', '.jpg'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'restricted_channel',
    aiPolicySummary: 'Submit AI assets only through Pngtree designated AI Creation channels.',
    csvHeaders: ['Filename', 'Title', 'Keywords', 'Category', 'Format', 'AI Disclosure'],
  },
  {
    id: 'pikbest',
    name: 'Pikbest',
    shortName: 'Pikbest',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Pikbest uses contributor portal batch templates (max 30 keywords).',
    titleRules: {
      maxLength: 100,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Title up to 100 characters.',
    },
    descriptionRules: {
      maxLength: 250,
      minLength: 15,
      ruleSummary: 'Concise description up to 250 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 30,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '5 to 30 comma-separated keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.psd', '.png', '.eps', '.jpg'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'restricted_channel',
    aiPolicySummary: 'Declare AIGC status per Pikbest contributor portal rules.',
    csvHeaders: ['Filename', 'Title', 'Keywords', 'Category', 'Content Type', 'AIGC'],
  },
  {
    id: 'pond5',
    name: 'Pond5',
    shortName: 'Pond5',
    verificationStatus: 'verified',
    verificationNote: 'Officially documented Pond5 Contributor CSV specification (Title max 80 chars, Description max 300 chars, max 50 keywords).',
    titleRules: {
      maxLength: 80,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Concise title up to 80 characters.',
    },
    descriptionRules: {
      maxLength: 300,
      minLength: 20,
      ruleSummary: 'Factual description up to 300 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Up to 50 comma-separated keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.tif'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'restricted_channel',
    aiPolicySummary: 'Verify Pond5 synthetic media contributor policy before upload.',
    csvHeaders: ['OriginalFilename', 'Title', 'Description', 'Keywords', 'Specifylocations', 'Copyright', 'Price'],
  },
  {
    id: 'envato',
    name: 'Envato',
    shortName: 'Envato',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Envato Elements / Market uses item-specific metadata (max 30 tags).',
    titleRules: {
      maxLength: 100,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Clean title-case asset title up to 100 characters.',
    },
    descriptionRules: {
      maxLength: 400,
      minLength: 20,
      ruleSummary: 'Detailed item description up to 400 characters.',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 30,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Maximum 30 lowercase alphanumeric tags.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.eps', '.psd'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'restricted_channel',
    aiPolicySummary: 'Check Envato Elements guidelines regarding standalone AI stock vs. design assets.',
    csvHeaders: ['Filename', 'Title', 'Description', 'Tags', 'Category', 'Content Type'],
  },
  {
    id: 'bigstock',
    name: 'Bigstock',
    shortName: 'Bigstock',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Bigstock uses IPTC metadata and standard Title/Description/Keywords columns.',
    titleRules: {
      maxLength: 150,
      minLength: 10,
      allowPunctuation: false,
      ruleSummary: 'Descriptive title up to 150 characters.',
    },
    descriptionRules: {
      maxLength: 250,
      minLength: 20,
      ruleSummary: 'Description up to 250 characters.',
    },
    keywordRules: {
      minCount: 7,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '7 to 50 comma-separated keywords.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.eps'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'prohibited',
    aiPolicySummary: 'Follows Shutterstock group policy — Generative AI uploads are not accepted.',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords', 'Category 1', 'Category 2'],
  },
  {
    id: 'universal',
    name: 'General / Universal',
    shortName: 'Universal',
    verificationStatus: 'verified',
    verificationNote: 'Universal multi-marketplace metadata package including title, description, 50 keywords, hashtag tags, category, subcategory, and AI disclosure.',
    titleRules: {
      maxLength: 150,
      minLength: 15,
      allowPunctuation: true,
      ruleSummary: 'Versatile SEO title up to 150 characters suitable for any general stock platform.',
    },
    descriptionRules: {
      maxLength: 350,
      minLength: 25,
      ruleSummary: 'Complete factual description up to 350 characters.',
    },
    keywordRules: {
      minCount: 10,
      maxCount: 50,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: 'Up to 50 prioritized keywords plus normalized tag array.',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.eps'],
    categories: [...ADOBE_STOCK_CATEGORIES],
    aiPolicy: 'allowed_with_disclosure',
    aiPolicySummary: 'Includes explicit Generative AI disclosure status and compliance notes.',
    csvHeaders: [
      'Filename', 'Title', 'Description', 'Keywords', 'Tags', 'Category',
      'Subcategory', 'Content Type', 'AI Generated', 'AI Disclosure Note',
    ],
  },
  {
    id: 'zedge',
    name: 'Zedge',
    shortName: 'Zedge',
    verificationStatus: 'provisional',
    verificationNote: 'Provisional configurable profile — Zedge Artist Portal uses web studio wallpaper submissions (Wallpaper Title, SEO Description, up to 25 Searchable Tags, Wallpaper Category, Resolution & Aspect Ratio, and AI disclosure; no universal official public CSV spec).',
    titleRules: {
      maxLength: 60,
      minLength: 5,
      allowPunctuation: false,
      ruleSummary: 'Concise, catchy Wallpaper Title up to 60 characters optimized for mobile discovery.',
    },
    descriptionRules: {
      maxLength: 300,
      minLength: 15,
      ruleSummary: 'SEO-friendly wallpaper description highlighting visual aesthetic, mood, and display style (max 300 chars).',
    },
    keywordRules: {
      minCount: 5,
      maxCount: 25,
      delimiter: ', ',
      lowercaseOnly: true,
      ruleSummary: '5 to 25 relevant searchable wallpaper tags (aesthetic, mood, colors, subject, resolution tags — distinct from Adobe Stock 49-keyword rules).',
    },
    supportedContentTypes: ['Photo', 'Illustration', 'Vector'],
    supportedFileExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    categories: [...ZEDGE_WALLPAPER_CATEGORIES],
    aiPolicy: 'allowed_with_disclosure',
    aiPolicySummary: 'Allowed with mandatory AI-Generated Content disclosure flag / #aiart tag in Zedge Artist Portal.',
    csvHeaders: [
      'Filename',
      'Wallpaper Title',
      'Description',
      'Searchable Tags',
      'Wallpaper Category',
      'Resolution',
      'Aspect Ratio',
      'Content Type',
      'AI Disclosure',
    ],
  },
];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function computeResolutionAndAspectRatio(
  width?: number,
  height?: number
): { resolution: string; aspectRatio: string } {
  if (!width || !height || width <= 0 || height <= 0) {
    return {
      resolution: '1080x1920',
      aspectRatio: '9:16 (Vertical Mobile Wallpaper)',
    };
  }
  const divisor = gcd(width, height);
  const rw = Math.round(width / divisor);
  const rh = Math.round(height / divisor);
  const ratioValue = width / height;

  let orientationLabel = 'Square';
  if (Math.abs(ratioValue - 9 / 16) < 0.04) {
    orientationLabel = '9:16 (Vertical Mobile Wallpaper)';
  } else if (Math.abs(ratioValue - 16 / 9) < 0.04) {
    orientationLabel = '16:9 (Widescreen Wallpaper)';
  } else if (Math.abs(ratioValue - 16 / 10) < 0.04) {
    orientationLabel = '16:10 (Desktop Widescreen)';
  } else if (ratioValue < 0.85) {
    orientationLabel = `${rw}:${rh} (Portrait Mobile)`;
  } else if (ratioValue > 1.15) {
    orientationLabel = `${rw}:${rh} (Landscape Display)`;
  } else {
    orientationLabel = `${rw}:${rh} (Square Display)`;
  }

  return {
    resolution: `${width}x${height}`,
    aspectRatio: orientationLabel,
  };
}

export function truncateAtWordBoundary(text: string, maxLength: number): string {
  const trimmed = (text || '').trim();
  if (trimmed.length <= maxLength) return trimmed;
  const sliced = trimmed.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace > maxLength * 0.6) {
    return sliced.slice(0, lastSpace).replace(/[.,;:\-]+$/, '').trim();
  }
  return sliced.trim();
}

export function stripSpecialPunctuation(text: string): string {
  return (text || '')
    .replace(/[!@#$%^&*()_+={}[\]|\\:;"'<>?/~`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function adaptMetadataToPlatform(
  baseMetadata: StockMetadataResult,
  profile: PlatformProfile,
  dimensions?: { width?: number; height?: number }
): PlatformAdaptedMetadata {
  const { resolution, aspectRatio } = computeResolutionAndAspectRatio(
    dimensions?.width,
    dimensions?.height
  );

  // 1. Adapt Title according to platform's title rules and maxLength
  let adaptedTitle = baseMetadata.title;
  if (!profile.titleRules.allowPunctuation) {
    adaptedTitle = stripSpecialPunctuation(adaptedTitle);
  }
  adaptedTitle = truncateAtWordBoundary(adaptedTitle, profile.titleRules.maxLength);

  // 2. Adapt Description according to platform's description rules
  let adaptedDescription = profile.descriptionRules.usesTitleAsDescription
    ? truncateAtWordBoundary(
        baseMetadata.title.length >= 40 ? baseMetadata.title : baseMetadata.description,
        profile.descriptionRules.maxLength
      )
    : truncateAtWordBoundary(baseMetadata.description, profile.descriptionRules.maxLength);

  // For Dreamstime, ensure description is not identical to title
  if (profile.id === 'dreamstime' && adaptedDescription.toLowerCase() === adaptedTitle.toLowerCase()) {
    adaptedDescription = truncateAtWordBoundary(
      `${adaptedDescription} High quality commercial ${baseMetadata.contentType.toLowerCase()} asset.`,
      profile.descriptionRules.maxLength
    );
  }

  // For Zedge, craft an SEO-friendly wallpaper description including resolution & aesthetic context
  if (profile.id === 'zedge') {
    const zedgeCategoryPair = ZEDGE_CATEGORY_MAP[baseMetadata.category] || ['Art & Illustration', 'HD Wallpaper'];
    const baseDesc = baseMetadata.description.replace(/\.\s*$/, '');
    adaptedDescription = truncateAtWordBoundary(
      `${baseDesc}. Optimized for ${zedgeCategoryPair[0]} (${resolution}, ${aspectRatio.split(' ')[0]}).`,
      profile.descriptionRules.maxLength
    );
  }

  // 3. Adapt Keywords / Searchable Tags count & casing to platform's keywordRules.maxCount
  const rawKeywords = [...baseMetadata.keywords];
  // If 123RF and AI generated, ensure "ai generated" is present
  if (
    profile.id === '123rf' &&
    baseMetadata.generativeAIDisclosure.isLikelyGenerativeAI &&
    !rawKeywords.some((k) => k.toLowerCase() === 'ai generated')
  ) {
    rawKeywords.unshift('ai generated');
  }

  // If Zedge, do NOT apply Adobe Stock 49-keyword catalog rules; curate concise searchable wallpaper tags
  if (profile.id === 'zedge') {
    const wallpaperDiscoveryTags = ['wallpaper', 'background', 'aesthetic', 'hd wallpaper'];
    if (baseMetadata.generativeAIDisclosure.isLikelyGenerativeAI) {
      wallpaperDiscoveryTags.unshift('ai art');
    }
    for (const wt of wallpaperDiscoveryTags.reverse()) {
      if (!rawKeywords.some((k) => k.toLowerCase() === wt)) {
        rawKeywords.splice(Math.min(5, rawKeywords.length), 0, wt);
      }
    }
  }

  const adaptedKeywords: string[] = [];
  const seen = new Set<string>();
  for (const kw of rawKeywords) {
    if (adaptedKeywords.length >= profile.keywordRules.maxCount) break;
    const cleaned = profile.keywordRules.lowercaseOnly ? cleanKeyword(kw) : kw.trim();
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
    seen.add(cleaned.toLowerCase());
    adaptedKeywords.push(cleaned);
  }

  // Generate compact hashtag/tag tokens for Universal, Zedge & design platforms
  const tags = adaptedKeywords.slice(0, 25).map((k) => `#${k.replace(/\s+/g, '')}`);

  // 4. Map Category & Subcategory
  let mappedCategory: string = baseMetadata.category;
  let mappedSubcategory: string = SUBCATEGORY_MAP[baseMetadata.category] || 'Commercial Stock';

  if (profile.id === 'shutterstock' || profile.id === 'bigstock') {
    const pair = SHUTTERSTOCK_CATEGORY_MAP[baseMetadata.category] || ['Miscellaneous', 'Objects'];
    mappedCategory = pair[0];
    mappedSubcategory = pair[1];
  } else if (profile.id === 'zedge') {
    const pair = ZEDGE_CATEGORY_MAP[baseMetadata.category] || ['Art & Illustration', 'HD Wallpaper'];
    mappedCategory = pair[0];
    mappedSubcategory = pair[1];
  }

  // 5. Evaluate AI Disclosure & Platform Warnings
  const isAI = baseMetadata.generativeAIDisclosure.isLikelyGenerativeAI;
  const validationWarnings: string[] = [];
  let aiPolicyWarning: string | null = null;

  if (isAI && profile.aiPolicy === 'prohibited') {
    aiPolicyWarning = `${profile.name} prohibits third-party Generative AI submissions. Do not upload this asset if it was created with Generative AI.`;
    validationWarnings.push(aiPolicyWarning);
  } else if (isAI && profile.aiPolicy === 'restricted_channel') {
    aiPolicyWarning = `${profile.name} requires special AIGC channel tagging or creator eligibility verification for AI assets.`;
  }

  if (adaptedKeywords.length < profile.keywordRules.minCount) {
    validationWarnings.push(
      `${profile.name} requires at least ${profile.keywordRules.minCount} keywords (currently ${adaptedKeywords.length}).`
    );
  }

  if (adaptedTitle.length < profile.titleRules.minLength) {
    validationWarnings.push(
      `Title is shorter than ${profile.name}'s recommended minimum (${profile.titleRules.minLength} chars).`
    );
  }

  const aiDisclosureText = isAI
    ? profile.aiPolicy === 'prohibited'
      ? `PROHIBITED ON ${profile.name.toUpperCase()} — Generative AI not accepted`
      : `Disclose as AI-Generated (${profile.aiPolicySummary})`
    : 'Standard Media — No Generative AI disclosure required';

  const aiPrompt =
    baseMetadata.aiPrompt && baseMetadata.aiPrompt.trim().length > 0
      ? baseMetadata.aiPrompt.trim()
      : buildImageToPromptFromMetadata(baseMetadata);

  return {
    platformId: profile.id,
    title: adaptedTitle,
    description: adaptedDescription,
    keywords: adaptedKeywords,
    tags,
    category: mappedCategory,
    subcategory: mappedSubcategory,
    contentType: baseMetadata.contentType,
    resolution,
    aspectRatio,
    aiPrompt,
    aiDisclosureRequired: isAI,
    aiPolicyWarning,
    aiDisclosureText,
    validationWarnings,
  };
}

export function formatPlatformCSVRow(
  filename: string,
  adapted: PlatformAdaptedMetadata,
  profile: PlatformProfile
): string[] {
  const kwString = adapted.keywords.join(profile.keywordRules.delimiter);
  const isAI = adapted.aiDisclosureRequired;

  switch (profile.id) {
    case 'adobe-stock':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(kwString),
        escapeCsvField(adapted.category),
        escapeCsvField(''),
      ];
    case 'shutterstock':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField(`${adapted.category},${adapted.subcategory}`),
        escapeCsvField('no'),
        escapeCsvField('no'),
        escapeCsvField(adapted.contentType === 'Photo' ? 'no' : 'yes'),
      ];
    case 'freepik':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(kwString),
        escapeCsvField(isAI ? adapted.aiPrompt || adapted.description : ''),
        escapeCsvField(isAI ? 'Generative AI' : ''),
      ];
    case 'vecteezy':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField('Pro'),
      ];
    case '123rf':
      return [
        escapeCsvField(filename),
        escapeCsvField(filename),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField(''),
      ];
    case 'depositphotos':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField('no'),
        escapeCsvField('no'),
      ];
    case 'dreamstime':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.description),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.subcategory),
        escapeCsvField(''),
        escapeCsvField(kwString),
        escapeCsvField('0'),
        escapeCsvField('1'),
        escapeCsvField('0'),
        escapeCsvField('0'),
        escapeCsvField(''),
        escapeCsvField('0'),
        escapeCsvField(''),
        escapeCsvField(''),
      ];
    case 'istock':
    case 'getty-images':
      return [
        escapeCsvField(filename),
        escapeCsvField(new Date().toISOString().slice(0, 10)),
        escapeCsvField(adapted.description),
        escapeCsvField(''),
        escapeCsvField(''),
        escapeCsvField(adapted.title),
        escapeCsvField(kwString),
      ];
    case 'alamy':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.keywords.slice(0, 10).join(profile.keywordRules.delimiter)),
        escapeCsvField(adapted.keywords.slice(10).join(profile.keywordRules.delimiter)),
        escapeCsvField(adapted.category),
        escapeCsvField('N'),
      ];
    case 'pond5':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField(''),
        escapeCsvField(''),
        escapeCsvField(''),
      ];
    case 'envato':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.contentType),
      ];
    case 'bigstock':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.subcategory),
      ];
    case 'miricanvas':
    case 'pikbest':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(kwString),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.contentType),
        escapeCsvField(isAI ? 'Yes' : 'No'),
      ];
    case 'canva':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(kwString),
        escapeCsvField(adapted.description),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.contentType),
      ];
    case 'pngtree':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(kwString),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.contentType),
        escapeCsvField(isAI ? 'AI Creation' : 'Original'),
      ];
    case 'zedge':
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.resolution),
        escapeCsvField(adapted.aspectRatio),
        escapeCsvField(adapted.contentType),
        escapeCsvField(isAI ? 'AI Generated (#aiart)' : 'Original Media'),
      ];
    case 'universal':
    default:
      return [
        escapeCsvField(filename),
        escapeCsvField(adapted.title),
        escapeCsvField(adapted.description),
        escapeCsvField(kwString),
        escapeCsvField(adapted.tags.join(' ')),
        escapeCsvField(adapted.category),
        escapeCsvField(adapted.subcategory),
        escapeCsvField(adapted.contentType),
        escapeCsvField(isAI ? 'Yes' : 'No'),
        escapeCsvField(adapted.aiDisclosureText),
      ];
  }
}

export function buildPlatformBatchCSV(
  items: { filename: string; adapted: PlatformAdaptedMetadata }[],
  profile: PlatformProfile
): string {
  const headerLine = profile.csvHeaders.map((h) => escapeCsvField(h)).join(',');
  const rows = items.map((item) => formatPlatformCSVRow(item.filename, item.adapted, profile).join(','));
  // Prepend UTF-8 BOM so Excel and stock portals preserve UTF-8 encoding cleanly
  return `\uFEFF${headerLine}\n${rows.join('\n')}\n`;
}

export type CustomCsvFieldToken =
  | 'filename'
  | 'title'
  | 'description'
  | 'keywords'
  | 'tags'
  | 'category'
  | 'subcategory'
  | 'contentType'
  | 'resolution'
  | 'aspectRatio'
  | 'aiDisclosure'
  | 'aiPrompt'
  | 'creator'
  | 'copyright'
  | 'date';

export interface CustomCsvColumnMapping {
  headerName: string;
  fieldToken: CustomCsvFieldToken;
}

export interface CustomCsvTemplate {
  id: string;
  name: string;
  delimiter: ',' | ';' | '\t';
  keywordLimit: number;
  columns: CustomCsvColumnMapping[];
}

export const DEFAULT_CUSTOM_CSV_TEMPLATE: CustomCsvTemplate = {
  id: 'custom-agency-csv',
  name: 'Custom Agency CSV Template',
  delimiter: ',',
  keywordLimit: 50,
  columns: [
    { headerName: 'File_Name', fieldToken: 'filename' },
    { headerName: 'SEO_Title', fieldToken: 'title' },
    { headerName: 'Caption_Description', fieldToken: 'description' },
    { headerName: 'Keywords_List', fieldToken: 'keywords' },
    { headerName: 'Primary_Category', fieldToken: 'category' },
    { headerName: 'Resolution', fieldToken: 'resolution' },
    { headerName: 'AI_Prompt', fieldToken: 'aiPrompt' },
    { headerName: 'AI_Disclosure', fieldToken: 'aiDisclosure' },
    { headerName: 'Creator', fieldToken: 'creator' },
    { headerName: 'Copyright', fieldToken: 'copyright' },
  ],
};

export function buildCustomTemplateCSV(
  items: {
    filename: string;
    adapted: PlatformAdaptedMetadata;
    creator?: string;
    copyright?: string;
    date?: string;
  }[],
  template: CustomCsvTemplate
): string {
  const delim = template.delimiter || ',';
  const headerLine = template.columns.map((c) => escapeCsvField(c.headerName)).join(delim);
  const rows = items.map((item) => {
    const kws = item.adapted.keywords.slice(0, template.keywordLimit).join(', ');
    return template.columns
      .map((col) => {
        switch (col.fieldToken) {
          case 'filename':
            return escapeCsvField(item.filename);
          case 'title':
            return escapeCsvField(item.adapted.title);
          case 'description':
            return escapeCsvField(item.adapted.description);
          case 'keywords':
            return escapeCsvField(kws);
          case 'tags':
            return escapeCsvField(item.adapted.tags.join(' '));
          case 'category':
            return escapeCsvField(item.adapted.category);
          case 'subcategory':
            return escapeCsvField(item.adapted.subcategory);
          case 'contentType':
            return escapeCsvField(item.adapted.contentType);
          case 'resolution':
            return escapeCsvField(item.adapted.resolution);
          case 'aspectRatio':
            return escapeCsvField(item.adapted.aspectRatio);
          case 'aiDisclosure':
            return escapeCsvField(item.adapted.aiDisclosureRequired ? 'Yes' : 'No');
          case 'aiPrompt':
            return escapeCsvField(item.adapted.aiPrompt);
          case 'creator':
            return escapeCsvField(item.creator || '');
          case 'copyright':
            return escapeCsvField(item.copyright || '');
          case 'date':
            return escapeCsvField(item.date || new Date().toISOString().slice(0, 10));
          default:
            return escapeCsvField('');
        }
      })
      .join(delim);
  });

  return `\uFEFF${headerLine}\n${rows.join('\n')}\n`;
}

