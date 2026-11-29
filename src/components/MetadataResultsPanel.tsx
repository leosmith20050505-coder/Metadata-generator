import React, { useState } from 'react';
import {
  Copy,
  Check,
  Download,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Archive,
  FileSpreadsheet,
  FileJson,
  FileText,
  Sliders,
} from 'lucide-react';
import {
  ADOBE_STOCK_CATEGORIES,
  CONTENT_TYPES,
  AdobeStockCategory,
  ContentType,
  StockMetadataResult,
  formatAllMetadataText,
} from '../utils/metadataUtils';
import {
  PlatformAdaptedMetadata,
  PlatformId,
  PlatformProfile,
  ZEDGE_WALLPAPER_CATEGORIES,
} from '../utils/platformProfiles';
import { KeywordsManager } from './KeywordsManager';

interface MetadataResultsPanelProps {
  metadata: StockMetadataResult | null;
  adaptedMetadata: PlatformAdaptedMetadata | null;
  activeProfile: PlatformProfile;
  selectedProfiles: PlatformProfile[];
  filename: string;
  isAnalyzing: boolean;
  regeneratingField: 'title' | 'description' | 'keywords' | null;
  completedJobsCount: number;
  selectedJobsCount: number;
  exportScope: 'selected' | 'all';
  onChangeExportScope: (scope: 'selected' | 'all') => void;
  onSelectPlatformTab: (id: PlatformId) => void;
  onOpenProfileConfigurator: (id: PlatformId) => void;
  onUpdateBaseMetadata: (updated: StockMetadataResult) => void;
  onUpdatePlatformOverride: (
    platformId: PlatformId,
    override: Partial<PlatformAdaptedMetadata>
  ) => void;
  onRegenerateField: (field: 'title' | 'description' | 'keywords') => void;
  onRegenerateAll: () => void;
  onExportPlatformCSV: (profile: PlatformProfile) => void;
  onExportGenericCSV: () => void;
  onExportJSON: () => void;
  onExportExcel: () => void;
  onExportAllPlatformsZip: () => void;
  onExportXmpEmbeddedImage: () => void;
}

export const MetadataResultsPanel: React.FC<MetadataResultsPanelProps> = ({
  metadata,
  adaptedMetadata,
  activeProfile,
  selectedProfiles,
  filename,
  isAnalyzing,
  regeneratingField,
  completedJobsCount,
  selectedJobsCount,
  exportScope,
  onChangeExportScope,
  onSelectPlatformTab,
  onOpenProfileConfigurator,
  onUpdateBaseMetadata,
  onUpdatePlatformOverride,
  onRegenerateField,
  onRegenerateAll,
  onExportPlatformCSV,
  onExportGenericCSV,
  onExportJSON,
  onExportExcel,
  onExportAllPlatformsZip,
  onExportXmpEmbeddedImage,
}) => {
  const [copiedField, setCopiedField] = useState<'title' | 'description' | 'prompt' | 'all' | null>(null);

  const copyToClipboard = async (text: string, field: 'title' | 'description' | 'prompt' | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  if (isAnalyzing) {
    return (
      <section
        aria-label="Metadata Generation In Progress"
        className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-8 flex flex-col items-center justify-center min-h-[540px] text-center"
      >
        <div className="w-12 h-12 rounded-xl bg-violet-950/80 border border-violet-700/60 flex items-center justify-center text-teal-300 mb-4">
          <RefreshCw className="w-5 h-5 animate-spin" />
        </div>
        <h2 className="text-lg font-semibold text-slate-100">
          Analyzing Visual Composition with Gemini Vision
        </h2>
        <p className="text-xs text-slate-400 max-w-md mt-1.5 leading-relaxed">
          Inspecting subject matter, lighting, environment, and conceptual themes to build platform-specific SEO titles, factual descriptions, category mappings, and prioritized keywords across {selectedProfiles.length} target platforms...
        </p>
        <div className="w-full max-w-md mt-8 flex flex-col gap-3">
          <div className="h-10 rounded-lg bg-slate-800/60 animate-pulse" />
          <div className="h-20 rounded-lg bg-slate-800/60 animate-pulse" />
          <div className="grid grid-cols-3 gap-2">
            <div className="h-8 rounded-lg bg-slate-800/60 animate-pulse" />
            <div className="h-8 rounded-lg bg-slate-800/60 animate-pulse" />
            <div className="h-8 rounded-lg bg-slate-800/60 animate-pulse" />
          </div>
        </div>
      </section>
    );
  }

  if (!metadata || !adaptedMetadata) {
    return (
      <section
        aria-label="Empty Metadata Workspace"
        className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-8 flex flex-col items-center justify-center min-h-[540px] text-center"
      >
        <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-teal-400 mb-4">
          <Sparkles className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-semibold text-slate-100" style={{ textWrap: 'balance' }}>
          Ready for Universal Multi-Platform Metadata Generation
        </h2>
        <p className="text-xs text-slate-400 max-w-md mt-2 leading-relaxed">
          Upload 1 to 100+ images on the left—or load the sample contributor batch—and click{' '}
          <strong className="text-slate-200 font-medium">Analyze Image &amp; Generate 49 Keywords</strong> or{' '}
          <strong className="text-slate-200 font-medium">Process Batch Queue</strong>.
        </p>
        <div className="mt-6 pt-6 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-6 text-left max-w-xl w-full">
          <div>
            <div className="text-xs font-semibold text-teal-400 font-mono tabular-nums">
              01 · 19 Marketplace Profiles
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Independent title limits, keyword caps (25–80), category mappings, Zedge wallpaper specs, and AI policies.
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-violet-400 font-mono tabular-nums">
              02 · Batch Queue &amp; Bulk Edit
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Process multiple assets with pause/resume/retry and bulk-edit keywords across images.
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-teal-400 font-mono tabular-nums">
              03 · CSV, Excel, JSON &amp; ZIP
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Download platform-specific CSVs, multi-sheet Excel workbooks, JSON, or a complete ZIP bundle.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const displayTitle = adaptedMetadata.title;
  const displayDescription = adaptedMetadata.description;
  const displayKeywords = adaptedMetadata.keywords;
  const isProvisional = activeProfile.verificationStatus === 'provisional';

  const handleTitleChange = (val: string) => {
    if (activeProfile.id === 'adobe-stock') {
      onUpdateBaseMetadata({ ...metadata, title: val });
    } else {
      onUpdatePlatformOverride(activeProfile.id, { title: val });
    }
  };

  const handleDescriptionChange = (val: string) => {
    if (activeProfile.id === 'adobe-stock') {
      onUpdateBaseMetadata({ ...metadata, description: val });
    } else {
      onUpdatePlatformOverride(activeProfile.id, { description: val });
    }
  };

  const handleKeywordsChange = (nextKw: string[]) => {
    if (activeProfile.id === 'adobe-stock') {
      onUpdateBaseMetadata({ ...metadata, keywords: nextKw });
    } else {
      onUpdatePlatformOverride(activeProfile.id, { keywords: nextKw });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Multi-Platform Tabs Bar & Export Center */}
      <section
        aria-label="Platform Metadata Tabs and Multi-Format Export Center"
        className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-5 flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Platform-Specific Metadata Tabs ({selectedProfiles.length} Selected)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Inspecting asset: <strong className="text-slate-200 font-mono">{filename}</strong>
            </p>
          </div>

          {/* Export Scope & Multi-Format Export Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Export image scope"
              value={exportScope}
              onChange={(e) => onChangeExportScope(e.target.value as 'selected' | 'all')}
              className="rounded-lg bg-[#070B14] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
            >
              <option value="all">Export All Completed ({completedJobsCount})</option>
              <option value="selected">
                Export Checked Only ({selectedJobsCount > 0 ? selectedJobsCount : completedJobsCount})
              </option>
            </select>

            <button
              type="button"
              onClick={onExportAllPlatformsZip}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Export All Platforms ZIP</span>
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              className="px-2.5 py-1.5 text-xs font-medium text-teal-300 bg-teal-950/50 hover:bg-teal-900/60 border border-teal-700/60 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={onExportGenericCSV}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Generic CSV</span>
            </button>

            <button
              type="button"
              onClick={onExportXmpEmbeddedImage}
              title="Download image with XMP/IPTC SEO Title, Description, Keywords & Category embedded directly inside the file"
              className="px-2.5 py-1.5 text-xs font-medium text-violet-200 bg-violet-950/60 hover:bg-violet-900/70 border border-violet-700/60 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
              <span>Embed XMP in Image</span>
            </button>

            <button
              type="button"
              onClick={onExportJSON}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Interactive Platform Tabs */}
        <div
          role="tablist"
          aria-label="Selected Stock Platform Tabs"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-800/80"
        >
          {selectedProfiles.map((profile) => {
            const isActive = profile.id === activeProfile.id;
            return (
              <button
                key={profile.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectPlatformTab(profile.id)}
                className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-teal-400 text-slate-950 font-semibold'
                    : 'bg-[#070B14] text-slate-400 hover:text-slate-200 border border-slate-800/80'
                }`}
              >
                {profile.name} ({profile.keywordRules.maxCount} kw)
              </button>
            );
          })}
        </div>

        {/* Active Platform Profile Rules & Verification Transparency Bar */}
        <div className="p-3 rounded-lg bg-[#070B14] border border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <span className="font-semibold text-slate-100">{activeProfile.name} Profile:</span>
            <span className={isProvisional ? 'text-amber-300' : 'text-teal-300'}>
              {isProvisional
                ? 'Provisional / Configurable Profile (No Universal Official CSV Spec)'
                : 'Verified Official CSV Spec'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-400">
              Title max {activeProfile.titleRules.maxLength}c · Desc max {activeProfile.descriptionRules.maxLength}c · Max {activeProfile.keywordRules.maxCount} kw
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenProfileConfigurator(activeProfile.id)}
            className="text-xs font-medium text-violet-300 hover:text-violet-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sliders className="w-3 h-3" />
            <span>Customize {activeProfile.shortName} Rules</span>
          </button>
        </div>

        {/* Platform AI Policy Warning or Validation Warnings */}
        {adaptedMetadata.validationWarnings.length > 0 && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-amber-950/50 border border-amber-800/80 text-amber-200 text-xs flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              {adaptedMetadata.validationWarnings.map((warn, i) => (
                <div key={i}>{warn}</div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Main Metadata Fields Card */}
      <section
        aria-label="Generated Stock Metadata Details"
        className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-5 flex flex-col gap-4"
      >
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800/80">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              02. Generated {activeProfile.name} Metadata
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              CSV Columns: <span className="font-mono text-slate-300">{activeProfile.csvHeaders.join(', ')}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRegenerateAll}
              className="px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Generate Again</span>
            </button>

            <button
              type="button"
              onClick={() =>
                copyToClipboard(
                  formatAllMetadataText(
                    {
                      ...metadata,
                      title: displayTitle,
                      description: displayDescription,
                      keywords: displayKeywords,
                    },
                    filename
                  ),
                  'all'
                )
              }
              className="px-3.5 py-2 text-xs font-medium text-slate-100 bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedField === 'all' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied All Metadata</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy All Metadata</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onExportPlatformCSV(activeProfile)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export {activeProfile.shortName} CSV</span>
            </button>
          </div>
        </div>

        {/* Editable SEO Title / Zedge Wallpaper Title */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="metadata-title-input" className="text-xs font-semibold text-slate-200">
              {activeProfile.id === 'zedge'
                ? 'Zedge Wallpaper Title (English)'
                : `${activeProfile.name} SEO Title (English)`}
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {displayTitle.length} / {activeProfile.titleRules.maxLength} chars
              </span>
              <button
                type="button"
                onClick={() => onRegenerateField('title')}
                disabled={regeneratingField === 'title'}
                className="text-xs font-medium text-violet-300 hover:text-violet-200 inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3 h-3 ${regeneratingField === 'title' ? 'animate-spin' : ''}`}
                />
                <span>{regeneratingField === 'title' ? 'Regenerating...' : 'Regenerate Title'}</span>
              </button>
              <button
                type="button"
                onClick={() => copyToClipboard(displayTitle, 'title')}
                className="text-xs font-medium text-teal-300 hover:text-teal-200 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedField === 'title' ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Title</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <input
            id="metadata-title-input"
            type="text"
            value={displayTitle}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-100 focus:outline-none focus:border-teal-400 transition-colors"
          />
        </div>

        {/* Editable Factual / SEO-Friendly Description */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="metadata-description-input"
              className="text-xs font-semibold text-slate-200"
            >
              {activeProfile.id === 'zedge'
                ? 'Zedge SEO-Friendly Wallpaper Description'
                : `Concise Factual Description (${activeProfile.name})`}
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {displayDescription.length} / {activeProfile.descriptionRules.maxLength} chars
              </span>
              <button
                type="button"
                onClick={() => onRegenerateField('description')}
                disabled={regeneratingField === 'description'}
                className="text-xs font-medium text-violet-300 hover:text-violet-200 inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3 h-3 ${regeneratingField === 'description' ? 'animate-spin' : ''}`}
                />
                <span>
                  {regeneratingField === 'description'
                    ? 'Regenerating...'
                    : 'Regenerate Description'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => copyToClipboard(displayDescription, 'description')}
                className="text-xs font-medium text-teal-300 hover:text-teal-200 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedField === 'description' ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Description</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <textarea
            id="metadata-description-input"
            rows={2}
            value={displayDescription}
            onChange={(e) => handleDescriptionChange(e.target.value)}
            className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200 focus:outline-none focus:border-teal-400 transition-colors resize-none"
          />
        </div>

        {/* Dedicated Zedge Wallpaper Specs: Wallpaper Category, Resolution & Aspect Ratio */}
        {activeProfile.id === 'zedge' && (
          <div
            data-testid="zedge-wallpaper-specs"
            className="p-4 rounded-xl bg-violet-950/25 border border-violet-800/60 grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <div>
              <label
                htmlFor="zedge-category-select"
                className="block text-xs font-semibold text-teal-300 mb-1.5"
              >
                Zedge Wallpaper Category
              </label>
              <select
                id="zedge-category-select"
                value={adaptedMetadata.category}
                onChange={(e) =>
                  onUpdatePlatformOverride('zedge', { category: e.target.value })
                }
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-medium text-slate-100 focus:outline-none focus:border-teal-400 transition-colors cursor-pointer"
              >
                {ZEDGE_WALLPAPER_CATEGORIES.map((zcat) => (
                  <option key={zcat} value={zcat} className="bg-[#0D1322] text-slate-100">
                    {zcat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="zedge-resolution-input"
                className="block text-xs font-semibold text-teal-300 mb-1.5"
              >
                Image Resolution (px)
              </label>
              <input
                id="zedge-resolution-input"
                type="text"
                value={adaptedMetadata.resolution}
                onChange={(e) =>
                  onUpdatePlatformOverride('zedge', { resolution: e.target.value })
                }
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-teal-400 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="zedge-aspect-ratio-input"
                className="block text-xs font-semibold text-teal-300 mb-1.5"
              >
                Wallpaper Aspect Ratio
              </label>
              <input
                id="zedge-aspect-ratio-input"
                type="text"
                value={adaptedMetadata.aspectRatio}
                onChange={(e) =>
                  onUpdatePlatformOverride('zedge', { aspectRatio: e.target.value })
                }
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-teal-400 transition-colors"
              />
            </div>
          </div>
        )}

        {/* Category, Subcategory & Content Type Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-800/80">
          {/* Primary Category Selector */}
          <div>
            <label
              htmlFor="metadata-category-select"
              className="block text-xs font-semibold text-slate-200 mb-1.5"
            >
              Master Category (21 Official Categories)
            </label>
            <select
              id="metadata-category-select"
              value={metadata.category}
              onChange={(e) =>
                onUpdateBaseMetadata({
                  ...metadata,
                  category: e.target.value as AdobeStockCategory,
                })
              }
              className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-medium text-slate-100 focus:outline-none focus:border-teal-400 transition-colors cursor-pointer"
            >
              {ADOBE_STOCK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[#0D1322] text-slate-100">
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Mapped Platform Category / Subcategory */}
          <div>
            <span className="block text-xs font-semibold text-slate-200 mb-1.5">
              {activeProfile.shortName} Category &amp; Resolution
            </span>
            <div className="rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-200 truncate">
              {adaptedMetadata.category} ·{' '}
              <span className="text-slate-400 font-mono">
                {adaptedMetadata.resolution} ({adaptedMetadata.aspectRatio.split(' ')[0]})
              </span>
            </div>
          </div>

          {/* Content Type Selector */}
          <div>
            <span className="block text-xs font-semibold text-slate-200 mb-1.5">
              Asset Content Type
            </span>
            <div
              role="group"
              aria-label="Asset Content Type"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#070B14] border border-slate-800 rounded-lg"
            >
              {CONTENT_TYPES.map((type) => {
                const active = metadata.contentType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      onUpdateBaseMetadata({
                        ...metadata,
                        contentType: type as ContentType,
                      })
                    }
                    aria-pressed={active}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-teal-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Generative AI Disclosure Suggestion Box */}
        <div className="p-4 rounded-xl bg-[#070B14] border border-slate-800/90 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-100">
                Generative AI Disclosure ({activeProfile.name})
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span>
                Status:{' '}
                <strong className="text-slate-200 font-medium">
                  {adaptedMetadata.aiDisclosureText}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Confidence: {metadata.generativeAIDisclosure.confidence}</span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {metadata.generativeAIDisclosure.suggestion} ({activeProfile.aiPolicySummary})
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70">
            <span className="text-[11px] text-slate-400">
              Compliance note: {metadata.generativeAIDisclosure.checklistNote}
            </span>

            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={metadata.generativeAIDisclosure.isLikelyGenerativeAI}
                onChange={(e) =>
                  onUpdateBaseMetadata({
                    ...metadata,
                    generativeAIDisclosure: {
                      ...metadata.generativeAIDisclosure,
                      isLikelyGenerativeAI: e.target.checked,
                    },
                  })
                }
                className="rounded border-slate-700 bg-slate-900 text-teal-400 focus:ring-teal-400"
              />
              <span>Flag as &ldquo;Created using Generative AI&rdquo; in Exports</span>
            </label>
          </div>
        </div>

        {/* AI Image-to-Prompt Generator (Midjourney / Flux / Freepik AI Prompt) */}
        <div className="p-4 rounded-xl bg-[#070B14] border border-slate-800/90 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="metadata-ai-prompt-input"
              className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span>AI Image-to-Prompt (Freepik Prompt Column &amp; XMP Instructions)</span>
            </label>
            <button
              type="button"
              onClick={() => copyToClipboard(adaptedMetadata.aiPrompt, 'prompt')}
              className="text-xs font-medium text-teal-300 hover:text-teal-200 inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedField === 'prompt' ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Copied Prompt</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy AI Prompt</span>
                </>
              )}
            </button>
          </div>
          <textarea
            id="metadata-ai-prompt-input"
            rows={2}
            value={adaptedMetadata.aiPrompt}
            onChange={(e) =>
              onUpdateBaseMetadata({
                ...metadata,
                aiPrompt: e.target.value,
              })
            }
            className="w-full rounded-lg bg-[#0D1322] border border-slate-800 px-3 py-2 text-xs font-mono leading-relaxed text-slate-300 focus:outline-none focus:border-teal-400 transition-colors resize-none"
          />
        </div>

        {/* Editorial Flag, Recognizable People/Buildings & Release Information */}
        <div className="p-4 rounded-xl bg-[#070B14] border border-slate-800/90 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-100">
              Editorial Flag, Recognizable People / Buildings &amp; Release Information
            </span>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(metadata.isEditorial)}
                  onChange={(e) =>
                    onUpdateBaseMetadata({ ...metadata, isEditorial: e.target.checked })
                  }
                  className="rounded border-slate-700 bg-slate-900 text-teal-400"
                />
                <span>Editorial Use Only</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(metadata.hasRecognizablePeople)}
                  onChange={(e) =>
                    onUpdateBaseMetadata({
                      ...metadata,
                      hasRecognizablePeople: e.target.checked,
                    })
                  }
                  className="rounded border-slate-700 bg-slate-900 text-teal-400"
                />
                <span>Recognizable People</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(metadata.hasRecognizableProperty)}
                  onChange={(e) =>
                    onUpdateBaseMetadata({
                      ...metadata,
                      hasRecognizableProperty: e.target.checked,
                    })
                  }
                  className="rounded border-slate-700 bg-slate-900 text-teal-400"
                />
                <span>Recognizable Buildings / Property</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="model-release-select"
                className="block text-[11px] font-semibold text-slate-300 mb-1"
              >
                Model Release Status
              </label>
              <select
                id="model-release-select"
                value={metadata.modelReleaseStatus || 'None'}
                onChange={(e) =>
                  onUpdateBaseMetadata({
                    ...metadata,
                    modelReleaseStatus: e.target.value as
                      | 'None'
                      | 'Signed Release Attached'
                      | 'Editorial Only - No Release',
                  })
                }
                className="w-full rounded-lg bg-[#0D1322] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="None">No Model Release Required</option>
                <option value="Signed Release Attached">Signed Model Release Attached</option>
                <option value="Editorial Only - No Release">Editorial Only (No Release)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="property-release-select"
                className="block text-[11px] font-semibold text-slate-300 mb-1"
              >
                Property Release Status
              </label>
              <select
                id="property-release-select"
                value={metadata.propertyReleaseStatus || 'Not Required'}
                onChange={(e) =>
                  onUpdateBaseMetadata({
                    ...metadata,
                    propertyReleaseStatus: e.target.value as
                      | 'None'
                      | 'Signed Release Attached'
                      | 'Not Required',
                  })
                }
                className="w-full rounded-lg bg-[#0D1322] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="Not Required">Property Release Not Required</option>
                <option value="Signed Release Attached">Signed Property Release Attached</option>
                <option value="None">Needs Property Release Review</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="release-notes-input"
                className="block text-[11px] font-semibold text-slate-300 mb-1"
              >
                Release Reference / File ID
              </label>
              <input
                id="release-notes-input"
                type="text"
                value={metadata.releaseNotes || ''}
                onChange={(e) =>
                  onUpdateBaseMetadata({
                    ...metadata,
                    releaseNotes: e.target.value,
                  })
                }
                placeholder="e.g. MR-2026-041.pdf"
                className="w-full rounded-lg bg-[#0D1322] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Keywords Manager Card */}
      <KeywordsManager
        keywords={displayKeywords}
        maxKeywords={activeProfile.keywordRules.maxCount}
        platformName={activeProfile.name}
        tags={
          activeProfile.id === 'universal' || activeProfile.id === 'zedge'
            ? adaptedMetadata.tags
            : undefined
        }
        isRegeneratingKeywords={regeneratingField === 'keywords'}
        onChangeKeywords={handleKeywordsChange}
        onRegenerateKeywords={() => onRegenerateField('keywords')}
      />
    </div>
  );
};
