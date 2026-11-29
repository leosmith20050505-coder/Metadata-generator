import React, { useState } from 'react';
import {
  Copy,
  Check,
  RefreshCw,
  Plus,
  X,
  ArrowUp,
  ArrowDown,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import {
  MAX_KEYWORDS,
  addKeywordToList,
  removeKeywordFromList,
  updateKeywordInList,
  moveKeywordInList,
  formatKeywordsCommaSeparated,
} from '../utils/metadataUtils';

interface KeywordsManagerProps {
  keywords: string[];
  maxKeywords?: number;
  platformName?: string;
  tags?: string[];
  isRegeneratingKeywords: boolean;
  onChangeKeywords: (next: string[]) => void;
  onRegenerateKeywords: () => void;
}

export const KeywordsManager: React.FC<KeywordsManagerProps> = ({
  keywords,
  maxKeywords = MAX_KEYWORDS,
  platformName = 'Adobe Stock',
  tags,
  isRegeneratingKeywords,
  onChangeKeywords,
  onRegenerateKeywords,
}) => {
  const [newKeywordInput, setNewKeywordInput] = useState('');
  const [keywordError, setKeywordError] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [copiedKeywords, setCopiedKeywords] = useState(false);

  const visibleKeywords = keywords.slice(0, maxKeywords);

  const handleCopyAllKeywords = async () => {
    const csvText = formatKeywordsCommaSeparated(visibleKeywords);
    try {
      await navigator.clipboard.writeText(csvText);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = csvText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedKeywords(true);
    setTimeout(() => setCopiedKeywords(false), 2000);
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    setKeywordError(null);
    const { keywords: updated, error } = addKeywordToList(
      visibleKeywords,
      newKeywordInput,
      maxKeywords
    );
    if (error) {
      setKeywordError(error);
      return;
    }
    onChangeKeywords(updated);
    setNewKeywordInput('');
  };

  const handleRemoveKeyword = (index: number) => {
    setKeywordError(null);
    if (editingIndex === index) {
      setEditingIndex(null);
    }
    onChangeKeywords(removeKeywordFromList(visibleKeywords, index));
  };

  const handleStartEdit = (index: number, currentVal: string) => {
    setKeywordError(null);
    setEditingIndex(index);
    setEditingValue(currentVal);
  };

  const handleCommitEdit = (index: number) => {
    const { keywords: updated, error } = updateKeywordInList(visibleKeywords, index, editingValue);
    if (error) {
      setKeywordError(error);
      return;
    }
    setKeywordError(null);
    onChangeKeywords(updated);
    setEditingIndex(null);
  };

  const handleMoveKeyword = (fromIndex: number, toIndex: number) => {
    setKeywordError(null);
    onChangeKeywords(moveKeywordInList(visibleKeywords, fromIndex, toIndex));
  };

  const isAtMax = visibleKeywords.length >= maxKeywords;

  return (
    <div
      id="keywords-panel"
      className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-5 flex flex-col gap-4"
    >
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="text-base font-semibold text-slate-100">
              Prioritized Stock Keywords ({platformName})
            </h3>
            <span
              data-testid="keyword-count-indicator"
              className="text-xs font-mono tabular-nums text-teal-300"
            >
              {visibleKeywords.length} / {maxKeywords} Keywords
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Ordered by relevance (#01 highest search weight). Top 10 primary keywords are highlighted in teal.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRegenerateKeywords}
            disabled={isRegeneratingKeywords}
            className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRegeneratingKeywords ? 'animate-spin' : ''}`} />
            <span>{isRegeneratingKeywords ? 'Regenerating...' : 'Regenerate Keywords'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyAllKeywords}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedKeywords ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied {visibleKeywords.length} Keywords</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy All Keywords (CSV)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Add New Keyword Form */}
      <form onSubmit={handleAddKeyword} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={newKeywordInput}
            onChange={(e) => {
              setNewKeywordInput(e.target.value);
              if (keywordError) setKeywordError(null);
            }}
            placeholder={
              isAtMax
                ? `Maximum ${maxKeywords} keywords reached — remove a keyword below to add a custom term`
                : 'Add custom English keyword (e.g., golden hour, minimalist, copy space)...'
            }
            aria-label="Add custom keyword"
            className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400 transition-colors"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Keyword</span>
        </button>
      </form>

      {keywordError && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-950/50 border border-rose-800/80 text-rose-200 text-xs flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{keywordError}</span>
        </div>
      )}

      {/* Numbered Keyword Grid */}
      <div
        data-testid="keywords-list-container"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[460px] overflow-y-auto pr-1"
      >
        {visibleKeywords.map((kw, index) => {
          const rankNumber = String(index + 1).padStart(2, '0');
          const isTop10 = index < 10;
          const isEditing = editingIndex === index;

          return (
            <div
              key={`${rankNumber}-${kw}`}
              className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg border transition-colors ${
                isTop10
                  ? 'bg-teal-950/20 border-teal-800/60 hover:border-teal-500/70'
                  : 'bg-[#070B14] border-slate-800/90 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  className={`text-[11px] font-mono tabular-nums font-semibold shrink-0 ${
                    isTop10 ? 'text-teal-400' : 'text-slate-500'
                  }`}
                >
                  #{rankNumber}
                </span>

                {isEditing ? (
                  <input
                    type="text"
                    value={editingValue}
                    autoFocus
                    aria-label={`Edit keyword #${rankNumber}`}
                    onChange={(e) => setEditingValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCommitEdit(index);
                      } else if (e.key === 'Escape') {
                        setEditingIndex(null);
                      }
                    }}
                    onBlur={() => handleCommitEdit(index)}
                    className="w-full bg-slate-900 border border-teal-400 rounded px-2 py-0.5 text-xs text-slate-100 focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => handleStartEdit(index, kw)}
                    title="Click to edit keyword"
                    aria-label={`Edit keyword #${rankNumber} ${kw}`}
                    className="text-left text-xs font-medium text-slate-200 hover:text-teal-300 truncate flex-1 cursor-pointer"
                  >
                    {kw}
                  </button>
                )}
              </div>

              {/* Reorder, Edit, and Remove Controls */}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStartEdit(index, kw)}
                  aria-label={`Edit '${kw}'`}
                  className="p-1 text-slate-500 hover:text-slate-200 rounded transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveKeyword(index, index - 1)}
                  disabled={index === 0}
                  aria-label={`Move '${kw}' up`}
                  className="p-1 text-slate-500 hover:text-slate-200 disabled:opacity-25 rounded transition-colors cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveKeyword(index, index + 1)}
                  disabled={index === visibleKeywords.length - 1}
                  aria-label={`Move '${kw}' down`}
                  className="p-1 text-slate-500 hover:text-slate-200 disabled:opacity-25 rounded transition-colors cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveKeyword(index)}
                  aria-label={`Remove '${kw}'`}
                  className="p-1 text-slate-500 hover:text-rose-400 rounded transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Comma-separated preview strip for one-glance copy inspection */}
      <div className="pt-3 border-t border-slate-800/80 flex flex-col gap-3">
        <div>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span>{platformName} Comma-Separated Paste String</span>
            <span className="font-mono tabular-nums">
              {formatKeywordsCommaSeparated(visibleKeywords).length} chars
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#070B14] border border-slate-800/90 text-xs text-slate-300 font-mono leading-relaxed select-all break-words">
            {formatKeywordsCommaSeparated(visibleKeywords)}
          </div>
        </div>

        {tags && tags.length > 0 && (
          <div>
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Normalized Social / Universal Tags</span>
              <span className="font-mono tabular-nums">{tags.length} tags</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#070B14] border border-slate-800/90 text-xs text-teal-300/90 font-mono leading-relaxed select-all break-words">
              {tags.join(' ')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
