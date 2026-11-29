import React, { useState } from 'react';
import { X, RotateCcw, Check } from 'lucide-react';
import {
  AIDisclosurePolicy,
  DEFAULT_PLATFORM_PROFILES,
  PlatformId,
  PlatformProfile,
} from '../utils/platformProfiles';

interface PlatformProfileModalProps {
  isOpen: boolean;
  profiles: PlatformProfile[];
  initialPlatformId: PlatformId;
  onClose: () => void;
  onSaveProfile: (updated: PlatformProfile) => void;
  onResetAllProfiles: () => void;
}

export const PlatformProfileModal: React.FC<PlatformProfileModalProps> = ({
  isOpen,
  profiles,
  initialPlatformId,
  onClose,
  onSaveProfile,
  onResetAllProfiles,
}) => {
  const [selectedId, setSelectedId] = useState<PlatformId>(initialPlatformId);
  const currentProfile =
    profiles.find((p) => p.id === selectedId) || profiles[0] || DEFAULT_PLATFORM_PROFILES[0];

  const [maxTitle, setMaxTitle] = useState<number>(currentProfile.titleRules.maxLength);
  const [allowPunctuation, setAllowPunctuation] = useState<boolean>(
    currentProfile.titleRules.allowPunctuation
  );
  const [maxDesc, setMaxDesc] = useState<number>(currentProfile.descriptionRules.maxLength);
  const [minKw, setMinKw] = useState<number>(currentProfile.keywordRules.minCount);
  const [maxKw, setMaxKw] = useState<number>(currentProfile.keywordRules.maxCount);
  const [aiPolicy, setAiPolicy] = useState<AIDisclosurePolicy>(currentProfile.aiPolicy);
  const [csvHeadersStr, setCsvHeadersStr] = useState<string>(currentProfile.csvHeaders.join(', '));

  const handleSelectPlatform = (id: PlatformId) => {
    setSelectedId(id);
    const target = profiles.find((p) => p.id === id);
    if (target) {
      setMaxTitle(target.titleRules.maxLength);
      setAllowPunctuation(target.titleRules.allowPunctuation);
      setMaxDesc(target.descriptionRules.maxLength);
      setMinKw(target.keywordRules.minCount);
      setMaxKw(target.keywordRules.maxCount);
      setAiPolicy(target.aiPolicy);
      setCsvHeadersStr(target.csvHeaders.join(', '));
    }
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHeaders = csvHeadersStr
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean);

    const updated: PlatformProfile = {
      ...currentProfile,
      titleRules: {
        ...currentProfile.titleRules,
        maxLength: Math.max(20, Math.min(300, Number(maxTitle) || 150)),
        allowPunctuation,
      },
      descriptionRules: {
        ...currentProfile.descriptionRules,
        maxLength: Math.max(30, Math.min(1000, Number(maxDesc) || 300)),
      },
      keywordRules: {
        ...currentProfile.keywordRules,
        minCount: Math.max(1, Math.min(50, Number(minKw) || 5)),
        maxCount: Math.max(5, Math.min(80, Number(maxKw) || 49)),
      },
      aiPolicy,
      csvHeaders: parsedHeaders.length > 0 ? parsedHeaders : currentProfile.csvHeaders,
    };

    onSaveProfile(updated);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configure Platform Metadata Rules"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="bg-[#0D1322] border border-slate-700 rounded-xl max-w-2xl w-full p-6 flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Platform Metadata Engine Configuration
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Customize title limits, description limits, keyword caps, AI policies, and CSV column headers for any of the 19 platforms.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close platform configuration modal"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg bg-slate-800/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="config-platform-select"
              className="block text-xs font-semibold text-slate-200 mb-1.5"
            >
              Select Platform Profile to Inspect or Customize
            </label>
            <select
              id="config-platform-select"
              value={selectedId}
              onChange={(e) => handleSelectPlatform(e.target.value as PlatformId)}
              className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-100 focus:outline-none focus:border-teal-400 cursor-pointer"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.verificationStatus === 'verified' ? 'Verified Official CSV Spec' : 'Provisional / Configurable Profile'} ({p.keywordRules.maxCount} max kw)
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-400 mt-1.5">{currentProfile.verificationNote}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="config-title-max"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Title Max Character Limit
              </label>
              <input
                id="config-title-max"
                type="number"
                min={20}
                max={300}
                value={maxTitle}
                onChange={(e) => setMaxTitle(Number(e.target.value))}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-mono tabular-nums text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="config-desc-max"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Description Max Character Limit
              </label>
              <input
                id="config-desc-max"
                type="number"
                min={30}
                max={1000}
                value={maxDesc}
                onChange={(e) => setMaxDesc(Number(e.target.value))}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-mono tabular-nums text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="config-kw-min"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Minimum Keywords Count
              </label>
              <input
                id="config-kw-min"
                type="number"
                min={1}
                max={50}
                value={minKw}
                onChange={(e) => setMinKw(Number(e.target.value))}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-mono tabular-nums text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="config-kw-max"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Maximum Keywords Limit
              </label>
              <input
                id="config-kw-max"
                type="number"
                min={5}
                max={80}
                value={maxKw}
                onChange={(e) => setMaxKw(Number(e.target.value))}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-mono tabular-nums text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="config-ai-policy"
                className="block text-xs font-semibold text-slate-200 mb-1"
              >
                Generative AI Content Policy
              </label>
              <select
                id="config-ai-policy"
                value={aiPolicy}
                onChange={(e) => setAiPolicy(e.target.value as AIDisclosurePolicy)}
                className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs text-slate-100"
              >
                <option value="allowed_with_disclosure">Allowed with Mandatory AI Disclosure</option>
                <option value="restricted_channel">Restricted / Special Channel Verification</option>
                <option value="prohibited">Prohibited (Warn if AI-Generated)</option>
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPunctuation}
                  onChange={(e) => setAllowPunctuation(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-teal-400"
                />
                <span>Allow punctuation in platform Title</span>
              </label>
            </div>
          </div>

          <div>
            <label
              htmlFor="config-csv-headers"
              className="block text-xs font-semibold text-slate-200 mb-1"
            >
              CSV Column Headers (Comma-Separated)
            </label>
            <input
              id="config-csv-headers"
              type="text"
              value={csvHeadersStr}
              onChange={(e) => setCsvHeadersStr(e.target.value)}
              className="w-full rounded-lg bg-[#070B14] border border-slate-800 px-3 py-2 text-xs font-mono text-slate-200"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onResetAllProfiles}
              className="px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All 19 Profiles to Default</span>
            </button>

            <div className="flex items-center gap-2">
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
                <span>Save Profile Rules</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
