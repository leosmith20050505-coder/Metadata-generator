import React, { useState } from 'react';
import { Upload, RefreshCw, Trash2, Sparkles, AlertCircle, Image as ImageIcon } from 'lucide-react';
import { KeywordStyle, formatFileSize } from '../utils/metadataUtils';
import { SAMPLE_STOCK_ASSETS, SampleStockAsset } from '../utils/sampleCanvasImage';

export interface UploadedImageState {
  file: File;
  dataUrl: string;
  filename: string;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
}

interface ImageUploaderCardProps {
  image: UploadedImageState | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  uploadError: string | null;
  keywordStyle: KeywordStyle;
  contributorNotes: string;
  isAnalyzing: boolean;
  hasMetadata: boolean;
  onFileSelect: (file: File) => void;
  onRemoveImage: () => void;
  onLoadSampleAsset: (sample: SampleStockAsset) => void;
  onChangeKeywordStyle: (style: KeywordStyle) => void;
  onChangeContributorNotes: (notes: string) => void;
  onAnalyze: () => void;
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

export const ImageUploaderCard: React.FC<ImageUploaderCardProps> = ({
  image,
  fileInputRef,
  uploadError,
  keywordStyle,
  contributorNotes,
  isAnalyzing,
  hasMetadata,
  onFileSelect,
  onRemoveImage,
  onLoadSampleAsset,
  onChangeKeywordStyle,
  onChangeContributorNotes,
  onAnalyze,
}) => {
  const [isDragging, setIsDragging] = useState(false);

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
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      onFileSelect(droppedFile);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      onFileSelect(selected);
    }
    e.target.value = '';
  };

  const activeStyleSummary =
    STYLE_OPTIONS.find((s) => s.value === keywordStyle)?.summary || STYLE_OPTIONS[1].summary;

  return (
    <section
      aria-label="Image Upload and Analysis Controls"
      className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-6 flex flex-col gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[200px]">
          <h2 className="text-lg font-semibold text-slate-100">01. Source Visual Asset</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Supported formats: JPG, JPEG, PNG, WEBP · Max 20 MB
          </p>
        </div>
        {image && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isAnalyzing}
              className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              Replace Image
            </button>
            <button
              type="button"
              onClick={onRemoveImage}
              disabled={isAnalyzing}
              aria-label="Remove uploaded image"
              className="px-3 py-1.5 text-xs font-medium text-rose-300 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800/60 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>
        )}
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        id="stock-image-upload-input"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Upload stock image file"
      />

      {/* Validation Error Alert */}
      {uploadError && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-rose-950/50 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">{uploadError}</div>
        </div>
      )}

      {/* Dropzone or Preview */}
      {!image ? (
        <div className="flex flex-col gap-4">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
              isDragging
                ? 'border-teal-400 bg-teal-950/20'
                : 'border-slate-700/80 bg-[#090E1A] hover:border-violet-500/70'
            }`}
          >
            <div className="mx-auto w-12 h-12 rounded-xl bg-violet-950/60 border border-violet-700/50 flex items-center justify-center text-violet-300 mb-4">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              Drag and drop your stock image here, or browse files
            </p>
            <p className="text-xs text-slate-400 mt-1">
              High-resolution photos, digital illustrations, and rasterized vector previews
            </p>
            <div className="mt-5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Browse Image File
              </button>
            </div>
          </div>

          {/* Quick Test Stock Asset Loader for Instant Evaluation */}
          <div className="pt-2 border-t border-slate-800/80">
            <p className="text-xs font-medium text-slate-400 mb-2.5">
              Or load a sample contributor asset to test live Gemini vision analysis:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {SAMPLE_STOCK_ASSETS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onLoadSampleAsset(sample)}
                  className="text-left p-2.5 rounded-lg bg-[#090E1A] hover:bg-slate-800/80 border border-slate-800 hover:border-teal-500/50 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-200 group-hover:text-teal-300">
                    <ImageIcon className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    <span className="truncate">{sample.label}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 truncate">
                    {sample.categoryHint} · {sample.filename.split('.').pop()?.toUpperCase()}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="relative rounded-lg overflow-hidden bg-[#070B14] border border-slate-800 flex items-center justify-center max-h-72 min-h-48">
            <img
              src={image.dataUrl}
              alt={`Uploaded preview of ${image.filename}`}
              referrerPolicy="no-referrer"
              className="max-h-72 w-auto object-contain"
            />
          </div>

          {/* Clean unboxed metadata bar (Zero-Pill Discipline) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
            <span className="font-medium text-slate-200 truncate max-w-[240px]" title={image.filename}>
              {image.filename}
            </span>
            <div className="flex items-center gap-2 font-mono tabular-nums text-slate-400">
              <span>{formatFileSize(image.fileSize)}</span>
              <span aria-hidden="true">·</span>
              <span>{image.mimeType.replace('image/', '').toUpperCase()}</span>
              {image.width && image.height && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {image.width}×{image.height}px
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Advanced Contributor Options */}
      <div className="pt-4 border-t border-slate-800/80 flex flex-col gap-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-slate-200">
              Keyword Strategy & Vocabulary Style
            </label>
            <span className="text-[11px] text-teal-400 font-medium capitalize">
              {keywordStyle} mode
            </span>
          </div>

          {/* Segmented Interactive Mode Control */}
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
                  className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
          <p className="text-xs text-slate-400 mt-1.5">{activeStyleSummary}</p>
        </div>

        {/* Optional Contributor Notes */}
        <div>
          <label
            htmlFor="contributor-notes-input"
            className="block text-xs font-semibold text-slate-200 mb-1.5"
          >
            Optional Contributor Context Notes
          </label>
          <textarea
            id="contributor-notes-input"
            rows={2}
            value={contributorNotes}
            onChange={(e) => onChangeContributorNotes(e.target.value)}
            placeholder="Add factual context Gemini cannot infer alone (e.g., 'Matcha green tea ceremony, handcrafted ceramic bowl')..."
            className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400 transition-colors resize-none"
          />
        </div>

        {/* Primary Analyze CTA */}
        <button
          type="button"
          onClick={onAnalyze}
          disabled={!image || isAnalyzing}
          className="w-full py-3 px-4 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-teal-500 hover:from-violet-500 hover:to-teal-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Analyzing Image with Gemini Vision...</span>
            </>
          ) : hasMetadata ? (
            <>
              <RefreshCw className="w-4 h-4" />
              <span>Generate Metadata Again</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Analyze Image & Generate 49 Keywords</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
