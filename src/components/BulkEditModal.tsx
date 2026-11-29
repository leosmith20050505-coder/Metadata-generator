import React, { useState } from 'react';
import { X, Check } from 'lucide-react';
import {
  ADOBE_STOCK_CATEGORIES,
  CONTENT_TYPES,
  AdobeStockCategory,
  ContentType,
} from '../utils/metadataUtils';
import { BulkEditOperation } from '../utils/exportFormats';

interface BulkEditModalProps {
  isOpen: boolean;
  targetCount: number;
  onClose: () => void;
  onApplyBulkEdit: (op: BulkEditOperation) => void;
}

export const BulkEditModal: React.FC<BulkEditModalProps> = ({
  isOpen,
  targetCount,
  onClose,
  onApplyBulkEdit,
}) => {
  const [prependInput, setPrependInput] = useState('');
  const [appendInput, setAppendInput] = useState('');
  const [removeInput, setRemoveInput] = useState('');
  const [titlePrefix, setTitlePrefix] = useState('');
  const [titleSuffix, setTitleSuffix] = useState('');
  const [categoryOverride, setCategoryOverride] = useState<string>('');
  const [contentTypeOverride, setContentTypeOverride] = useState<string>('');
  const [aiOverride, setAiOverride] = useState<string>('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const op: BulkEditOperation = {};

    if (prependInput.trim()) {
      op.prependKeywords = prependInput.split(',').map((k) => k.trim()).filter(Boolean);
    }
    if (appendInput.trim()) {
      op.appendKeywords = appendInput.split(',').map((k) => k.trim()).filter(Boolean);
    }
    if (removeInput.trim()) {
      op.removeKeywords = removeInput.split(',').map((k) => k.trim()).filter(Boolean);
    }
    if (titlePrefix.trim()) {
      op.titlePrefix = titlePrefix.trim();
    }
    if (titleSuffix.trim()) {
      op.titleSuffix = titleSuffix.trim();
    }
    if (categoryOverride) {
      op.category = categoryOverride as AdobeStockCategory;
    }
    if (contentTypeOverride) {
      op.contentType = contentTypeOverride as ContentType;
    }
    if (aiOverride === 'yes') {
      op.isLikelyGenerativeAI = true;
    } else if (aiOverride === 'no') {
      op.isLikelyGenerativeAI = false;
    }

    onApplyBulkEdit(op);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Edit Metadata Across Images"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="bg-[#0D1322] border border-slate-700 rounded-xl max-w-xl w-full p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Bulk Metadata Editor ({targetCount} Images)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Apply batch keyword, category, content type, or AI disclosure changes across {targetCount} completed images.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk editor"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg bg-slate-800/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div>
            <label
              htmlFor="bulk-prepend-kw"
              className="block text-xs font-semibold text-slate-200 mb-1"
            >
              Prepend High-Priority Keywords (Comma-Separated, inserted at #01)
            </label>
            <input
              id="bulk-prepend-kw"
              type="text"
              value={prependInput}
              onChange={(e) => setPrependInput(e.target.value)}
              placeholder="e.g., mountain landscape, alpine, scenic..."
              className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="bulk-append-kw"
              className="block text-xs font-semibold text-slate-200 mb-1"
            >
              Append Secondary Keywords (Comma-Separated)
            </label>
            <input
              id="bulk-append-kw"
              type="text"
              value={appendInput}
              onChange={(e) => setAppendInput(e.target.value)}
              placeholder="e.g., copy space, commercial background..."
              className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="bulk-remove-kw"
              className="block text-xs font-semibold text-slate-200 mb-1"
            >
              Remove Specific Keywords (Comma-Separated)
            </label>
            <input
              id="bulk-remove-kw"
              type="text"
              value={removeInput}
              onChange={(e) => setRemoveInput(e.target.value)}
              placeholder="e.g., unwanted term, old tag..."
              className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="bulk-title-prefix"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Title Prefix (Optional)
              </label>
              <input
                id="bulk-title-prefix"
                type="text"
                value={titlePrefix}
                onChange={(e) => setTitlePrefix(e.target.value)}
                placeholder="e.g., Editorial:"
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="bulk-title-suffix"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Title Suffix (Optional)
              </label>
              <input
                id="bulk-title-suffix"
                type="text"
                value={titleSuffix}
                onChange={(e) => setTitleSuffix(e.target.value)}
                placeholder="e.g., in 4K Resolution"
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="bulk-category-select"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Set Category
              </label>
              <select
                id="bulk-category-select"
                value={categoryOverride}
                onChange={(e) => setCategoryOverride(e.target.value)}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="">Keep Existing</option>
                {ADOBE_STOCK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bulk-content-type-select"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Set Content Type
              </label>
              <select
                id="bulk-content-type-select"
                value={contentTypeOverride}
                onChange={(e) => setContentTypeOverride(e.target.value)}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="">Keep Existing</option>
                {CONTENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bulk-ai-select"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Generative AI Flag
              </label>
              <select
                id="bulk-ai-select"
                value={aiOverride}
                onChange={(e) => setAiOverride(e.target.value)}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="">Keep Existing</option>
                <option value="yes">Mark as AI-Generated</option>
                <option value="no">Mark as Non-AI Media</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Bulk Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
