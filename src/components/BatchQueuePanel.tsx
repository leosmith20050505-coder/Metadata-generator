import React, { useState } from 'react';
import {
  Upload,
  Play,
  Pause,
  Square,
  RotateCcw,
  Trash2,
  Search,
  Layers,
  CheckSquare,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Edit3,
  Sparkles,
} from 'lucide-react';
import { KeywordStyle, StockMetadataResult, formatFileSize } from '../utils/metadataUtils';
import { PlatformAdaptedMetadata, PlatformId } from '../utils/platformProfiles';
import { SAMPLE_STOCK_ASSETS, SampleStockAsset } from '../utils/sampleCanvasImage';
import {
  AdobeDistinctContentReviewReport,
  AdobeStockVisualSearchResult,
  ContributorSimilarityDecision,
  DirectSimilarImageMatch,
  ImageSimilarityFingerprint,
  SimilarityReviewStatus,
} from '../utils/similarityChecker';
import { ExtensionVisualSearchSession } from '../utils/chromeExtensionBridge';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface BatchImageJob {
  id: string;
  signature: string;
  file: File;
  dataUrl: string;
  filename: string;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  status: JobStatus;
  progress: number;
  error?: string;
  selected: boolean;
  baseMetadata: StockMetadataResult | null;
  platformOverrides?: Partial<Record<PlatformId, Partial<PlatformAdaptedMetadata>>>;
  fingerprint?: ImageSimilarityFingerprint;
  similarityReviewStatus?: SimilarityReviewStatus;
  contributorDecision?: ContributorSimilarityDecision;
  similarityMatches?: DirectSimilarImageMatch[];
  similarityCheckedAt?: string;
  adobeVisualSearch?: AdobeStockVisualSearchResult | null;
  adobeGuidelineReport?: AdobeDistinctContentReviewReport | null;
  extensionVisualSession?: ExtensionVisualSearchSession | null;
  fromLocalCache?: boolean;
  generationDurationMs?: number;
  modelUsed?: string;
}

interface BatchQueuePanelProps {
  jobs: BatchImageJob[];
  activeJobId: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  uploadError: string | null;
  keywordStyle: KeywordStyle;
  contributorNotes: string;
  concurrency: number;
  isBatchRunning: boolean;
  isBatchPaused: boolean;
  onFilesSelect: (files: File[]) => void;
  onSelectActiveJob: (id: string) => void;
  onToggleSelectJob: (id: string) => void;
  onSelectAllJobs: (select: boolean) => void;
  onRemoveJob: (id: string) => void;
  onRemoveSelectedJobs: () => void;
  onClearAllJobs: () => void;
  onLoadSampleAsset: (sample: SampleStockAsset) => void;
  onLoadSampleBatch: () => void;
  onChangeKeywordStyle: (style: KeywordStyle) => void;
  onChangeContributorNotes: (notes: string) => void;
  onChangeConcurrency: (c: number) => void;
  onStartBatch: () => void;
  onAnalyzeActiveJob: () => void;
  onPauseBatch: () => void;
  onResumeBatch: () => void;
  onCancelBatch: () => void;
  onRetryFailed: () => void;
  onOpenBulkEdit: () => void;
}

const STYLE_OPTIONS: { value: KeywordStyle; label: string; summary: string }[] = [
  {
    value: 'factual',
    label: 'Factual',
    summary: 'Strictly literal objects, materials, actions, and setting.',
  },
  {
    value: 'descriptive',
    label: 'Descriptive',
    summary: 'Balanced subjects, lighting, composition, colors, and mood.',
  },
  {
    value: 'commercial',
    label: 'Commercial',
    summary: 'High-demand buyer search themes alongside visual subjects.',
  },
];

export const BatchQueuePanel: React.FC<BatchQueuePanelProps> = ({
  jobs,
  activeJobId,
  fileInputRef,
  uploadError,
  keywordStyle,
  contributorNotes,
  concurrency,
  isBatchRunning,
  isBatchPaused,
  onFilesSelect,
  onSelectActiveJob,
  onToggleSelectJob,
  onSelectAllJobs,
  onRemoveJob,
  onRemoveSelectedJobs,
  onClearAllJobs,
  onLoadSampleAsset,
  onLoadSampleBatch,
  onChangeKeywordStyle,
  onChangeContributorNotes,
  onChangeConcurrency,
  onStartBatch,
  onAnalyzeActiveJob,
  onPauseBatch,
  onResumeBatch,
  onCancelBatch,
  onRetryFailed,
  onOpenBulkEdit,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | JobStatus>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 24;

  const activeJob = jobs.find((j) => j.id === activeJobId) || jobs[0] || null;

  const totalCount = jobs.length;
  const pendingCount = jobs.filter((j) => j.status === 'pending').length;
  const processingCount = jobs.filter((j) => j.status === 'processing').length;
  const completedCount = jobs.filter((j) => j.status === 'completed').length;
  const failedCount = jobs.filter((j) => j.status === 'failed').length;
  const selectedCount = jobs.filter((j) => j.selected).length;

  const filteredJobs = jobs.filter((job) => {
    if (statusFilter !== 'all' && job.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const matchName = job.filename.toLowerCase().includes(q);
    const matchTitle = job.baseMetadata?.title.toLowerCase().includes(q) || false;
    const matchKw = job.baseMetadata?.keywords.some((k) => k.toLowerCase().includes(q)) || false;
    return matchName || matchTitle || matchKw;
  });

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedJobs = filteredJobs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files || []);
    if (droppedFiles.length > 0) {
      onFilesSelect(droppedFiles);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length > 0) {
      onFilesSelect(selectedFiles);
    }
    e.target.value = '';
  };

  const overallPercent =
    totalCount > 0 ? Math.round(((completedCount + processingCount * 0.5) / totalCount) * 100) : 0;

  return (
    <section
      id="dropZone"
      aria-label="Image Upload and Analysis Controls"
      className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-5 flex flex-col gap-5"
    >
      {/* Top Heading & Replace/Remove Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[200px]">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-100">01. DropZone &amp; Batch Queue</h2>
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold text-teal-300 bg-teal-950/60 border border-teal-700/60 rounded">
              #dropZone
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Single or Bulk Upload (10, 50, 100+ files) · JPG, JPEG, PNG, WEBP, SVG, TIFF, MP4, WEBM, MOV · XMP/IPTC Ready
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {jobs.length > 0 ? 'Add / Replace Files' : 'Browse Files'}
          </button>
          {activeJob && (
            <button
              type="button"
              onClick={() => onRemoveJob(activeJob.id)}
              disabled={activeJob.status === 'processing'}
              aria-label="Remove uploaded image"
              className="px-2.5 py-1.5 text-xs font-medium text-rose-300 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800/60 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          )}
        </div>
      </div>

      {/* Hidden Multi-File Input */}
      <input
        ref={fileInputRef}
        id="stock-image-upload-input"
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,.svg,.avif,.gif,.bmp,.tif,.tiff,.mp4,.webm,.mov,image/*,video/*"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Upload stock image file"
      />

      {/* Upload Error Alert */}
      {uploadError && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-950/50 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">{uploadError}</div>
        </div>
      )}

      {/* Multi-Image Dropzone + Active Image Preview */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          isDragging
            ? 'border-teal-400 bg-teal-950/20'
            : 'border-slate-700/80 bg-[#090E1A] hover:border-violet-500/70'
        }`}
      >
        {!activeJob ? (
          <div className="py-3">
            <div className="mx-auto w-11 h-11 rounded-xl bg-violet-950/60 border border-violet-700/50 flex items-center justify-center text-violet-300 mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              Drag and drop 1 to 100+ stock images here, or browse files
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Duplicates are automatically detected and skipped
            </p>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Browse Image Files
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 text-left">
            <div className="relative rounded-lg overflow-hidden bg-[#070B14] border border-slate-800 flex items-center justify-center max-h-52 min-h-36">
              <img
                src={activeJob.dataUrl}
                alt={`Uploaded preview of ${activeJob.filename}`}
                referrerPolicy="no-referrer"
                className="max-h-52 w-auto object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span
                className="font-medium text-slate-200 truncate max-w-[220px]"
                title={activeJob.filename}
              >
                {activeJob.filename}
              </span>
              <div className="flex items-center gap-1.5 font-mono tabular-nums text-slate-400">
                <span>{formatFileSize(activeJob.fileSize)}</span>
                <span aria-hidden="true">·</span>
                <span>{activeJob.mimeType.replace('image/', '').toUpperCase()}</span>
                {activeJob.width && activeJob.height && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeJob.width}×{activeJob.height}px
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Sample Assets & Sample Batch Loader */}
      <div className="pt-2 border-t border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <p className="text-xs font-medium text-slate-400">
            Load sample contributor assets to test single or batch workflow:
          </p>
          <button
            type="button"
            onClick={onLoadSampleBatch}
            className="px-2.5 py-1 text-xs font-semibold text-teal-300 bg-teal-950/50 hover:bg-teal-900/60 border border-teal-700/60 rounded-md transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Layers className="w-3 h-3" />
            <span>Load 3-Asset Sample Batch</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {SAMPLE_STOCK_ASSETS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadSampleAsset(sample)}
              className="text-left p-2 rounded-lg bg-[#090E1A] hover:bg-slate-800/80 border border-slate-800 hover:border-teal-500/50 transition-colors group cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200 group-hover:text-teal-300">
                <ImageIcon className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span className="truncate">{sample.label}</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                {sample.categoryHint} · {sample.filename.split('.').pop()?.toUpperCase()}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Batch Queue Gallery, Concurrency, Search, Filter & Controls */}
      {jobs.length > 0 && (
        <div className="pt-3 border-t border-slate-800/80 flex flex-col gap-3.5">
          {/* Status Summary Counters & Concurrency Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-slate-300">
              <span>Queue: {totalCount}</span>
              <span aria-hidden="true">·</span>
              <span className="text-teal-400">Done: {completedCount}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">Pending: {pendingCount}</span>
              {failedCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-400">Failed: {failedCount}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="concurrency-select" className="text-[11px] text-slate-400">
                Concurrency:
              </label>
              <select
                id="concurrency-select"
                value={concurrency}
                onChange={(e) => onChangeConcurrency(Number(e.target.value))}
                className="bg-[#070B14] border border-slate-800 rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-200 cursor-pointer"
              >
                <option value={1}>1x Worker</option>
                <option value={2}>2x Workers</option>
                <option value={3}>3x Workers</option>
                <option value={5}>5x Workers</option>
              </select>
            </div>
          </div>

          {/* Overall Progress Bar */}
          <div className="w-full bg-[#070B14] border border-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-violet-500 to-teal-400 h-full transition-all duration-200"
              style={{ width: `${overallPercent}%` }}
            />
          </div>

          {/* Batch Queue Execution Toolbar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {!isBatchRunning ? (
              <button
                type="button"
                onClick={onStartBatch}
                disabled={pendingCount === 0 && failedCount === 0}
                className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Process Batch Queue ({pendingCount})</span>
              </button>
            ) : isBatchPaused ? (
              <button
                type="button"
                onClick={onResumeBatch}
                className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume Queue</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onPauseBatch}
                className="px-3 py-1.5 text-xs font-semibold text-amber-200 bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/60 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            )}

            {isBatchRunning && (
              <button
                type="button"
                onClick={onCancelBatch}
                className="px-2.5 py-1.5 text-xs font-medium text-rose-300 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/60 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3 h-3" />
                <span>Cancel</span>
              </button>
            )}

            {failedCount > 0 && (
              <button
                type="button"
                onClick={onRetryFailed}
                className="px-2.5 py-1.5 text-xs font-medium text-amber-200 bg-amber-950/50 hover:bg-amber-900/60 border border-amber-800/60 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry Failed ({failedCount})</span>
              </button>
            )}

            {completedCount > 0 && (
              <button
                type="button"
                onClick={onOpenBulkEdit}
                className="px-2.5 py-1.5 text-xs font-medium text-violet-200 bg-violet-950/60 hover:bg-violet-900/70 border border-violet-700/60 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>Bulk Edit ({selectedCount > 0 ? selectedCount : completedCount})</span>
              </button>
            )}
          </div>

          {/* Search & Status Filter Controls */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search filenames, titles, or keywords..."
                aria-label="Search queued images"
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | JobStatus)}
              aria-label="Filter queue by job status"
              className="rounded-lg bg-[#070B14] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
            >
              <option value="all">All ({totalCount})</option>
              <option value="pending">Pending ({pendingCount})</option>
              <option value="processing">Processing ({processingCount})</option>
              <option value="completed">Completed ({completedCount})</option>
              <option value="failed">Failed ({failedCount})</option>
            </select>
          </div>

          {/* Batch Selection Bar */}
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectAllJobs(true)}
                className="hover:text-slate-200 underline cursor-pointer"
              >
                Select All
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => onSelectAllJobs(false)}
                className="hover:text-slate-200 underline cursor-pointer"
              >
                Deselect
              </button>
              {selectedCount > 0 && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={onRemoveSelectedJobs}
                    className="text-rose-400 hover:text-rose-300 underline cursor-pointer"
                  >
                    Remove Selected ({selectedCount})
                  </button>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClearAllJobs}
              className="text-slate-500 hover:text-rose-300 cursor-pointer"
            >
              Clear Queue
            </button>
          </div>

          {/* Thumbnail Queue Gallery (Chunked Pagination for 100s/1000s of images) */}
          <div
            data-testid="batch-thumbnail-gallery"
            className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1"
          >
            {paginatedJobs.map((job) => {
              const isActive = job.id === activeJob?.id;
              return (
                <div
                  key={job.id}
                  onClick={() => onSelectActiveJob(job.id)}
                  className={`flex items-center justify-between gap-2.5 p-2 rounded-lg border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-violet-950/35 border-teal-500/80'
                      : 'bg-[#070B14] border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={job.selected}
                      aria-label={`Select ${job.filename}`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => onToggleSelectJob(job.id)}
                      className="rounded border-slate-700 bg-slate-900 text-teal-400 shrink-0"
                    />
                    <img
                      src={job.dataUrl}
                      alt={job.filename}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded object-cover bg-slate-900 border border-slate-800 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-200 truncate">
                        {job.filename}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
                        <span>{formatFileSize(job.fileSize)}</span>
                        {job.width && job.height && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {job.width}×{job.height}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        {job.status === 'completed' && (
                          <span className="text-teal-400 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Completed
                          </span>
                        )}
                        {job.status === 'processing' && (
                          <span className="text-violet-300 inline-flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" /> Analyzing...
                          </span>
                        )}
                        {job.status === 'pending' && (
                          <span className="text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Pending
                          </span>
                        )}
                        {job.status === 'failed' && (
                          <span className="text-rose-400 inline-flex items-center gap-1" title={job.error}>
                            <AlertCircle className="w-3 h-3" /> Failed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveJob(job.id);
                    }}
                    aria-label={`Cancel or remove ${job.filename} from queue`}
                    title="Cancel / Remove job"
                    className="p-1 text-slate-500 hover:text-rose-400 rounded cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2 py-1 rounded bg-[#070B14] border border-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Prev Page
              </button>
              <span>
                Page {safePage} / {totalPages} ({filteredJobs.length} items)
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2 py-1 rounded bg-[#070B14] border border-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Next Page
              </button>
            </div>
          )}
        </div>
      )}

      {/* Advanced Contributor Options */}
      <div className="pt-3 border-t border-slate-800/80 flex flex-col gap-3.5">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-slate-200">
              Keyword Strategy &amp; Vocabulary Style
            </label>
            <span className="text-[11px] text-teal-400 font-medium capitalize">
              {keywordStyle} mode
            </span>
          </div>

          <div
            role="group"
            aria-label="Keyword generation style"
            className="grid grid-cols-3 gap-1.5 p-1 bg-[#070B14] border border-slate-800 rounded-lg"
          >
            {STYLE_OPTIONS.map((option) => {
              const active = keywordStyle === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onChangeKeywordStyle(option.value)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="contributor-notes-input"
            className="block text-xs font-semibold text-slate-200 mb-1"
          >
            Optional Contributor Context Notes
          </label>
          <textarea
            id="contributor-notes-input"
            rows={2}
            value={contributorNotes}
            onChange={(e) => onChangeContributorNotes(e.target.value)}
            placeholder="Add factual context Gemini cannot infer alone (applies to single or batch analysis)..."
            className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400 transition-colors resize-none"
          />
        </div>

        {/* Single-Image Primary Analyze CTA (Preserves exact existing button label & workflow) */}
        <button
          type="button"
          onClick={onAnalyzeActiveJob}
          disabled={!activeJob || activeJob.status === 'processing'}
          className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-teal-500 hover:from-violet-500 hover:to-teal-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
        >
          {activeJob?.status === 'processing' ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Analyzing Image with Gemini Vision...</span>
            </>
          ) : activeJob?.baseMetadata ? (
            <>
              <RefreshCw className="w-4 h-4" />
              <span>Generate Metadata Again</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Analyze Image &amp; Generate 49 Keywords</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
