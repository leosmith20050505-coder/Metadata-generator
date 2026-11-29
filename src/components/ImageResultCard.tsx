import React, { useState } from 'react';
import {
  Trash2,
  Copy,
  Check,
  RefreshCw,
  Plus,
  X,
  Edit3,
  Download,
  Sparkles,
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowUp,
} from 'lucide-react';
import {
  ADOBE_STOCK_CATEGORIES,
  AdobeStockCategory,
  CONTENT_TYPES,
  ContentType,
  StockMetadataResult,
  addKeywordToList,
  deduplicateKeywordsList,
  formatFileSize,
  promoteKeywordToTop10,
  removeKeywordFromList,
} from '../utils/metadataUtils';
import {
  PlatformAdaptedMetadata,
  PlatformId,
  PlatformProfile,
  ZEDGE_WALLPAPER_CATEGORIES,
  getZedgeTagRole,
  isKeywordStuffedDescription,
  isProhibitedZedgeTag,
} from '../utils/platformProfiles';
import { BatchImageJob } from './BatchQueuePanel';

interface ImageResultCardProps {
  job: BatchImageJob;
  index: number;
  activeProfile: PlatformProfile;
  adaptedMetadata: PlatformAdaptedMetadata | null;
  isLight: boolean;
  onToggleSelect: (id: string) => void;
  onRemoveJob: (id: string) => void;
  onRegenerateJob: (id: string) => void;
  onUpdateJobBaseMetadata: (id: string, updated: StockMetadataResult) => void;
  onUpdateJobPlatformOverride: (
    id: string,
    platformId: PlatformId,
    override: Partial<PlatformAdaptedMetadata>
  ) => void;
  onExportSingleEmbeddedImage: (job: BatchImageJob) => void;
}

export const ImageResultCard: React.FC<ImageResultCardProps> = ({
  job,
  index,
  activeProfile,
  adaptedMetadata,
  isLight,
  onToggleSelect,
  onRemoveJob,
  onRegenerateJob,
  onUpdateJobBaseMetadata,
  onUpdateJobPlatformOverride,
  onExportSingleEmbeddedImage,
}) => {
  const [copiedField, setCopiedField] = useState<
    'title' | 'description' | 'keywords' | 'top10' | null
  >(null);
  const [newKeywordInput, setNewKeywordInput] = useState('');
  const [keywordError, setKeywordError] = useState<string | null>(null);
  const [isRawKeywordEdit, setIsRawKeywordEdit] = useState(false);
  const [rawKeywordText, setRawKeywordText] = useState('');

  const meta = job.baseMetadata;
  const displayTitle = adaptedMetadata?.title ?? meta?.title ?? '';
  const displayDescription = adaptedMetadata?.description ?? meta?.description ?? '';
  const displayKeywords = adaptedMetadata?.keywords ?? meta?.keywords ?? [];
  const maxKw = activeProfile.keywordRules.maxCount;
  const isZedgeMode = activeProfile.id === 'zedge';
  const titleWordsCount = displayTitle.trim()
    ? displayTitle.trim().split(/\s+/).length
    : 0;
  const isZedgeTitleOptimal = titleWordsCount >= 3 && titleWordsCount <= 5;
  const isZedgeDescStuffed =
    isZedgeMode &&
    displayDescription.trim().length > 0 &&
    isKeywordStuffedDescription(displayDescription);

  const copyText = async (
    text: string,
    field: 'title' | 'description' | 'keywords' | 'top10'
  ) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const ensureBaseMeta = (): StockMetadataResult => {
    if (meta) return meta;
    return {
      title: '',
      description: '',
      keywords: [],
      category: 'Lifestyle',
      contentType: 'Photo',
      generativeAIDisclosure: {
        isLikelyGenerativeAI: false,
        confidence: 'Medium',
        suggestion: 'Standard commercial media.',
        checklistNote: 'Verify releases before submission.',
      },
      aiPrompt: '',
    };
  };

  const handleTitleChange = (val: string) => {
    const base = ensureBaseMeta();
    if (activeProfile.id === 'adobe-stock' || !meta) {
      onUpdateJobBaseMetadata(job.id, { ...base, title: val });
    } else {
      onUpdateJobPlatformOverride(job.id, activeProfile.id, { title: val });
    }
  };

  const handleDescriptionChange = (val: string) => {
    const base = ensureBaseMeta();
    if (activeProfile.id === 'adobe-stock' || !meta) {
      onUpdateJobBaseMetadata(job.id, { ...base, description: val });
    } else {
      onUpdateJobPlatformOverride(job.id, activeProfile.id, { description: val });
    }
  };

  const handleKeywordsUpdate = (nextKw: string[]) => {
    const base = ensureBaseMeta();
    if (activeProfile.id === 'adobe-stock' || !meta) {
      onUpdateJobBaseMetadata(job.id, { ...base, keywords: nextKw });
    } else {
      onUpdateJobPlatformOverride(job.id, activeProfile.id, { keywords: nextKw });
    }
  };

  const handleAddKeyword = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setKeywordError(null);
    if (!newKeywordInput.trim()) return;

    const parts = newKeywordInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const sceneContext = `${displayTitle} ${displayDescription}`;
    let current = [...displayKeywords];
    for (const part of parts) {
      if (isZedgeMode && isProhibitedZedgeTag(part, sceneContext)) {
        setKeywordError(
          `Blocked by Zedge Content Policy: "${part}" is a prohibited promotional, brand, or misleading trending-bait tag.`
        );
        return;
      }
      const res = addKeywordToList(current, part, maxKw);
      if (res.error && parts.length === 1) {
        setKeywordError(res.error);
        return;
      }
      current = res.keywords;
    }
    handleKeywordsUpdate(current);
    setNewKeywordInput('');
  };

  const handleRemoveKeyword = (idx: number) => {
    setKeywordError(null);
    handleKeywordsUpdate(removeKeywordFromList(displayKeywords, idx));
  };

  const handlePromoteKeyword = (idx: number) => {
    setKeywordError(null);
    handleKeywordsUpdate(promoteKeywordToTop10(displayKeywords, idx));
  };

  const handleToggleRawEdit = () => {
    if (!isRawKeywordEdit) {
      setRawKeywordText(displayKeywords.join(', '));
      setIsRawKeywordEdit(true);
    } else {
      const sceneContext = `${displayTitle} ${displayDescription}`;
      const rawList = deduplicateKeywordsList(rawKeywordText.split(','));
      const filteredList = isZedgeMode
        ? rawList.filter((t) => !isProhibitedZedgeTag(t, sceneContext))
        : rawList;
      const parsed = filteredList.slice(0, maxKw);
      handleKeywordsUpdate(parsed);
      setIsRawKeywordEdit(false);
    }
  };

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0C1220] border-[#1B263B] text-slate-100';
  const inputBg = isLight
    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-sky-500'
    : 'bg-[#070B13] border-[#1E293B] text-slate-100 focus:border-[#0EA5E9]';

  return (
    <article
      id={`card-${job.id}`}
      data-testid={`image-result-card-${index}`}
      aria-label={`Metadata result card for ${job.filename}`}
      className={`rounded-md border p-4 transition-colors ${cardBg}`}
    >
      <div className="flex flex-col md:flex-row gap-4 items-start">
        {/* LEFT COLUMN: Thumbnail, Filename, Dimensions & Processing Status */}
        <div className="w-full md:w-44 shrink-0 flex flex-col gap-2">
          <div className="relative rounded border border-[#1E293B] bg-[#070B13] p-1.5 flex items-center justify-center h-36 overflow-hidden group">
            {/* Selection Checkbox (Top-Left) */}
            <label
              className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 border border-slate-700 text-[10px] font-mono text-slate-200 cursor-pointer"
              title="Select image for bulk actions"
            >
              <input
                type="checkbox"
                checked={job.selected}
                onChange={() => onToggleSelect(job.id)}
                aria-label={`Select ${job.filename}`}
                className="rounded border-slate-600 bg-slate-900 text-sky-500 cursor-pointer"
              />
              <span>#{index + 1}</span>
            </label>

            {/* Red Trash Remove Button (Top-Right, matching FreeMetadata reference) */}
            <button
              type="button"
              onClick={() => onRemoveJob(job.id)}
              aria-label={`Remove ${job.filename}`}
              title="Remove image"
              className="absolute top-2 right-2 z-10 w-6 h-6 rounded bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <img
              src={job.dataUrl}
              alt={job.filename}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="max-h-32 w-auto object-contain rounded-sm"
            />
          </div>

          {/* Filename & Dimensions */}
          <div className="px-0.5">
            <div className="text-[11px] font-medium truncate" title={job.filename}>
              {job.filename}
            </div>
            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span>{formatFileSize(job.fileSize)}</span>
              {job.width && job.height && (
                <>
                  <span>·</span>
                  <span>
                    {job.width}×{job.height}
                  </span>
                </>
              )}
              <span>·</span>
              <span>{job.mimeType.replace('image/', '').toUpperCase()}</span>
            </div>
          </div>

          {/* Processing Status Badge + Fast Engine Indicator */}
          <div className="flex flex-col gap-1">
            {job.status === 'completed' && (
              <span className="w-full py-1 px-2 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[10px] font-mono font-semibold inline-flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>
                  DONE
                  {job.fromLocalCache
                    ? ' · CACHED'
                    : job.generationDurationMs
                    ? ` · ${(job.generationDurationMs / 1000).toFixed(1)}s`
                    : ''}
                </span>
              </span>
            )}
            {job.status === 'processing' && (
              <span className="w-full py-1 px-2 rounded bg-sky-950/80 border border-sky-700/60 text-sky-300 text-[10px] font-mono font-semibold inline-flex items-center justify-center gap-1">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>ANALYZING ({job.progress}%)</span>
              </span>
            )}
            {job.status === 'pending' && (
              <span className="w-full py-1 px-2 rounded bg-amber-950/70 border border-amber-700/50 text-amber-300 text-[10px] font-mono font-semibold inline-flex items-center justify-center gap-1">
                <Clock className="w-3 h-3" />
                <span>READY / PENDING</span>
              </span>
            )}
            {job.status === 'failed' && (
              <span
                className="w-full py-1 px-2 rounded bg-rose-950/80 border border-rose-700/60 text-rose-300 text-[10px] font-mono font-semibold inline-flex items-center justify-center gap-1"
                title={job.error}
              >
                <AlertCircle className="w-3 h-3" />
                <span>FAILED</span>
              </span>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Editable Title, Description, Blue Pill Keyword Tags & Actions */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-3">
          {/* 1. TITLE ROW */}
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`card-title-${job.id}`}
                className="text-[11px] font-semibold text-slate-400 flex flex-wrap items-center gap-1.5"
              >
                <span className="font-mono text-slate-500">T</span>
                <span>Title ({activeProfile.shortName})</span>
                {isZedgeMode && (
                  <span
                    className={`px-1.5 py-0.2 rounded border text-[10px] font-mono font-semibold ${
                      titleWordsCount === 0
                        ? 'bg-slate-900 border-slate-700 text-slate-400'
                        : isZedgeTitleOptimal
                        ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-300'
                        : 'bg-amber-950/70 border-amber-700/60 text-amber-300'
                    }`}
                  >
                    {titleWordsCount} words (3–5 target · [Style/Mood] + [Main Subject] + [Color/Spec])
                  </span>
                )}
              </label>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400">
                  {displayTitle.length} / {activeProfile.titleRules.maxLength} chars
                </span>
                <button
                  type="button"
                  onClick={() => onExportSingleEmbeddedImage(job)}
                  disabled={!meta}
                  title="Download single image with embedded EXIF/IPTC/XMP SEO metadata"
                  className="px-2 py-0.5 rounded bg-sky-950/80 hover:bg-sky-900 border border-sky-700/70 text-sky-300 text-[10px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-2.5 h-2.5" />
                  <span>SEO File</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText(displayTitle, 'title')}
                  className="px-2 py-0.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedField === 'title' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <input
              id={`card-title-${job.id}`}
              type="text"
              value={displayTitle}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder={
                isZedgeMode
                  ? 'Concise 3–5 word Zedge title (e.g., Minimalist Dark AMOLED Mountains)...'
                  : 'Click Generate Metadata to analyze image and create an SEO title...'
              }
              className={`w-full rounded border px-3 py-1.5 text-xs font-semibold focus:outline-none ${inputBg}`}
            />
          </div>

          {/* 2. DESCRIPTION ROW */}
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`card-desc-${job.id}`}
                className="text-[11px] font-semibold text-slate-400 flex flex-wrap items-center gap-1.5"
              >
                <span className="font-mono text-slate-500">≡</span>
                <span>Description</span>
                {isZedgeMode && (
                  <span className="px-1.5 py-0.2 rounded bg-sky-950/70 border border-sky-800/60 text-sky-300 text-[10px] font-medium">
                    Zedge Policy: Complete Sentences (No Keyword Blocks)
                  </span>
                )}
              </label>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400">
                  {displayDescription.length} / {activeProfile.descriptionRules.maxLength} chars
                </span>
                <button
                  type="button"
                  onClick={() => copyText(displayDescription, 'description')}
                  className="px-2 py-0.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedField === 'description' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <input
              id={`card-desc-${job.id}`}
              type="text"
              value={displayDescription}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              placeholder={
                isZedgeMode
                  ? 'Write complete sentences describing the item (never paste comma-separated keywords)...'
                  : 'Concise factual description...'
              }
              className={`w-full rounded border px-3 py-1.5 text-xs focus:outline-none ${inputBg}`}
            />
            {isZedgeDescStuffed && (
              <div className="text-[11px] text-amber-400">
                Zedge Description Field Policy: Descriptions must be written in complete sentences—avoid comma-separated keyword lists.
              </div>
            )}
          </div>

          {/* 3. KEYWORDS SECTION WITH TOP 10 PRIORITY (#1-#10 MOST IMPORTANT) + PILL TAGS */}
          <div className="flex flex-col gap-2 pt-0.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-amber-400">
                  {isZedgeMode ? 'Zedge Search Tags' : 'Keywords'}
                </span>
                <span className="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-mono font-bold">
                  {displayKeywords.length}
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  / {maxKw} max
                </span>
                {isZedgeMode ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 text-[10px] font-semibold">
                    2–10 Tags Required · Mix: 3–4 Subject + 2–3 Style/Mood + 2–3 Broad Category
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/60 text-amber-300 text-[10px] font-semibold">
                    First 10 (#1–#10) = Highest Search Weight
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleRawEdit}
                  className="px-2 py-0.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{isRawKeywordEdit ? 'Save Tags' : 'Edit'}</span>
                </button>

                {displayKeywords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => copyText(displayKeywords.slice(0, 10).join(', '), 'top10')}
                    title="Copy the first 10 most important keywords (#1–#10)"
                    className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-600/70 text-[11px] font-semibold text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedField === 'top10' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>{isZedgeMode ? 'Copied 10 Tags' : 'Copied Top 10'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>{isZedgeMode ? 'Copy 10 Tags' : 'Copy Top 10'}</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => copyText(displayKeywords.join(', '), 'keywords')}
                  className="px-2 py-0.5 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedField === 'keywords' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy All</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {keywordError && (
              <div className="text-[11px] text-rose-400">{keywordError}</div>
            )}

            {isRawKeywordEdit ? (
              <textarea
                rows={3}
                value={rawKeywordText}
                onChange={(e) => setRawKeywordText(e.target.value)}
                aria-label={`Edit comma-separated keywords for ${job.filename}`}
                className={`w-full rounded border px-3 py-2 text-xs font-mono focus:outline-none ${inputBg}`}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {displayKeywords.map((kw, kwIdx) => {
                  const isTop10 = kwIdx < 10;
                  const zedgeRole = isZedgeMode ? getZedgeTagRole(kw, kwIdx) : null;
                  return (
                    <span
                      key={`${kw}-${kwIdx}`}
                      title={
                        isZedgeMode
                          ? `Zedge Tag #${kwIdx + 1} (${zedgeRole})`
                          : isTop10
                          ? `Top 10 Most Important Keyword (#${kwIdx + 1} highest search ranking weight)`
                          : `Keyword #${kwIdx + 1} (click ↑ to promote to #1 in Top 10)`
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium shadow-2xs transition-colors ${
                        isTop10
                          ? 'bg-[#0369A1] hover:bg-[#0284C7] border border-amber-400/80 text-white font-semibold'
                          : 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
                      }`}
                    >
                      {isTop10 && (
                        <span className="px-1 rounded-full bg-amber-400 text-slate-950 font-mono text-[9px] font-extrabold leading-tight">
                          #{kwIdx + 1}
                        </span>
                      )}
                      {zedgeRole && (
                        <span className="px-1 rounded bg-slate-950/60 text-sky-200 font-mono text-[9px]">
                          {zedgeRole}
                        </span>
                      )}
                      <span>{kw}</span>
                      {kwIdx > 0 && (
                        <button
                          type="button"
                          onClick={() => handlePromoteKeyword(kwIdx)}
                          aria-label={`Promote keyword ${kw} to #1`}
                          title="Move to #1 (Top 10 Most Important)"
                          className="text-amber-200 hover:text-white ml-0.5 cursor-pointer"
                        >
                          <ArrowUp className="w-2.5 h-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveKeyword(kwIdx)}
                        aria-label={`Remove keyword ${kw}`}
                        className="text-sky-200 hover:text-white ml-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}

                {/* Inline Add Keyword Control */}
                <form onSubmit={handleAddKeyword} className="inline-flex items-center gap-1">
                  <input
                    type="text"
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    placeholder="+ add tag..."
                    aria-label={`Add keyword to ${job.filename}`}
                    className={`w-24 rounded-full border px-2.5 py-0.5 text-[11px] focus:outline-none ${inputBg}`}
                  />
                  {newKeywordInput.trim() && (
                    <button
                      type="submit"
                      className="px-2 py-0.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>Add</span>
                    </button>
                  )}
                </form>
              </div>
            )}
          </div>

          {/* 4. FOOTER ROW: Compact Category, Content Type, Zedge Specs, AI Disclosure & Blue Regenerate Button */}
          <div className="pt-2 border-t border-[#1B263B]/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              {/* Category Selector */}
              {activeProfile.id === 'zedge' ? (
                <select
                  aria-label={`Zedge Wallpaper Category for ${job.filename}`}
                  value={adaptedMetadata?.category || ZEDGE_WALLPAPER_CATEGORIES[0]}
                  onChange={(e) =>
                    onUpdateJobPlatformOverride(job.id, 'zedge', {
                      category: e.target.value,
                    })
                  }
                  className={`rounded border px-2 py-1 text-[11px] ${inputBg}`}
                >
                  {ZEDGE_WALLPAPER_CATEGORIES.map((zcat) => (
                    <option key={zcat} value={zcat}>
                      {zcat}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label={`Category for ${job.filename}`}
                  value={meta?.category || 'Lifestyle'}
                  onChange={(e) => {
                    const base = ensureBaseMeta();
                    onUpdateJobBaseMetadata(job.id, {
                      ...base,
                      category: e.target.value as AdobeStockCategory,
                    });
                  }}
                  className={`rounded border px-2 py-1 text-[11px] ${inputBg}`}
                >
                  {ADOBE_STOCK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}

              {/* Content Type Selector */}
              <select
                aria-label={`Content Type for ${job.filename}`}
                value={meta?.contentType || 'Photo'}
                onChange={(e) => {
                  const base = ensureBaseMeta();
                  onUpdateJobBaseMetadata(job.id, {
                    ...base,
                    contentType: e.target.value as ContentType,
                  });
                }}
                className={`rounded border px-2 py-1 text-[11px] ${inputBg}`}
              >
                {CONTENT_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>

              {/* Zedge Resolution & Aspect Pill */}
              {activeProfile.id === 'zedge' && adaptedMetadata && (
                <span className="px-2 py-0.5 rounded bg-sky-950/60 border border-sky-800/60 text-sky-300 font-mono text-[10px]">
                  {adaptedMetadata.resolution} · {adaptedMetadata.aspectRatio.split(' ')[0]}
                </span>
              )}

              {/* AI Disclosure Checkbox */}
              <label className="inline-flex items-center gap-1.5 text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(meta?.generativeAIDisclosure.isLikelyGenerativeAI)}
                  onChange={(e) => {
                    const base = ensureBaseMeta();
                    onUpdateJobBaseMetadata(job.id, {
                      ...base,
                      generativeAIDisclosure: {
                        ...base.generativeAIDisclosure,
                        isLikelyGenerativeAI: e.target.checked,
                      },
                    });
                  }}
                  className="rounded border-slate-700 bg-slate-900 text-sky-500"
                />
                <span>AI Created</span>
              </label>

              {/* Editorial Checkbox */}
              <label className="inline-flex items-center gap-1.5 text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(meta?.isEditorial)}
                  onChange={(e) => {
                    const base = ensureBaseMeta();
                    onUpdateJobBaseMetadata(job.id, {
                      ...base,
                      isEditorial: e.target.checked,
                    });
                  }}
                  className="rounded border-slate-700 bg-slate-900 text-sky-500"
                />
                <span>Editorial</span>
              </label>
            </div>

            {/* Regenerate Button (Bottom-Right, matching FreeMetadata reference) */}
            <button
              type="button"
              onClick={() => onRegenerateJob(job.id)}
              disabled={job.status === 'processing'}
              className="px-3.5 py-1.5 rounded bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              {job.status === 'processing' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
