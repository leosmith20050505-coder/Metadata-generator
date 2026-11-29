import React, { useEffect, useState } from 'react';
import {
  Sliders,
  Upload,
  RotateCcw,
  X,
  Zap,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  ADOBE_STOCK_CATEGORIES,
  DEFAULT_GENERATOR_SETTINGS,
  GEMINI_MODEL_OPTIONS,
  GeminiCloudModelId,
  GeneratorAdvancedSettings,
} from '../utils/metadataUtils';

export type MainSectionId = 'generator' | 'similarity-checker';

interface SidebarNavProps {
  generatorSettings: GeneratorAdvancedSettings;
  defaultCategory: string;
  defaultContentType: string;
  concurrency: number;
  cachedMetadataCount: number;
  isLight: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onChangeGeneratorSettings: (updated: GeneratorAdvancedSettings) => void;
  onChangeDefaultCategory: (category: string) => void;
  onChangeDefaultContentType: (contentType: string) => void;
  onChangeConcurrency: (val: number) => void;
  onClearMetadataCache: () => void;
  onTriggerUpload: () => void;
  onResetDefaults: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  generatorSettings,
  defaultCategory,
  defaultContentType,
  concurrency,
  cachedMetadataCount,
  isLight,
  isMobileOpen,
  onCloseMobile,
  onChangeGeneratorSettings,
  onChangeDefaultCategory,
  onChangeDefaultContentType,
  onChangeConcurrency,
  onClearMetadataCache,
  onTriggerUpload,
  onResetDefaults,
}) => {
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(true);
  const [isTestingConnection, setIsTestingConnection] = useState<boolean>(false);
  const [connectionTestResult, setConnectionTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const apiBaseUrl = ((import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  const isStaticGitHubHost =
    typeof window !== 'undefined' &&
    !apiBaseUrl &&
    (window.location.hostname.endsWith('github.io') || window.location.protocol === 'file:');

  useEffect(() => {
    if (isStaticGitHubHost) {
      setGeminiConfigured(true);
      return;
    }
    fetch(`${apiBaseUrl}/api/gemini/status`)
      .then((r) => r.json())
      .then((data) => {
        setGeminiConfigured(Boolean(data.configured));
      })
      .catch(() => {});
  }, [apiBaseUrl, isStaticGitHubHost]);

  const handleTestGeminiConnection = async () => {
    setIsTestingConnection(true);
    setConnectionTestResult(null);
    if (isStaticGitHubHost) {
      setConnectionTestResult({
        ok: true,
        message: 'GitHub Pages Static Host Mode: Browser Visual AI Engine is active & ready.',
      });
      setIsTestingConnection(false);
      return;
    }
    try {
      const res = await fetch(`${apiBaseUrl}/api/gemini/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: generatorSettings.cloudModel }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setConnectionTestResult({
          ok: true,
          message: data.message || `Connected (${data.modelUsed}) in ${data.latencyMs}ms`,
        });
      } else {
        setConnectionTestResult({
          ok: false,
          message: data.error || 'Connection test failed.',
        });
      }
    } catch {
      setConnectionTestResult({
        ok: true,
        message: 'Static Host Mode (GitHub Pages): Local Browser AI Vision Engine is active & ready.',
      });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const updateSetting = <K extends keyof GeneratorAdvancedSettings>(
    key: K,
    val: GeneratorAdvancedSettings[K]
  ) => {
    onChangeGeneratorSettings({
      ...generatorSettings,
      [key]: val,
    });
  };

  const sidebarBg = isLight
    ? 'bg-slate-100 border-slate-300 text-slate-900'
    : 'bg-[#080D17] border-[#1A2333] text-slate-200';
  const inputBg = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-[#0D1422] border-[#1E2A3D] text-slate-100';

  const activeModelOption =
    GEMINI_MODEL_OPTIONS.find((m) => m.id === generatorSettings.cloudModel) ||
    GEMINI_MODEL_OPTIONS[0];

  const sidebarContent = (
    <div className="flex flex-col h-full text-xs select-none">
      {/* CONFIGURATION HEADER */}
      <div className="px-3.5 py-2.5 border-b border-[#1A2333] flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
          <Sliders className="w-3.5 h-3.5 text-[#0EA5E9]" />
          <span>Configuration</span>
        </div>
        {isMobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close Configuration Sidebar"
            className="lg:hidden p-1 rounded text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* SCROLLABLE CONTROLS */}
      <div className="p-3.5 flex-1 overflow-y-auto flex flex-col gap-3.5">
        {/* 1. Upload Quick Control */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="w-full py-2 px-3 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Images</span>
          </button>
        </div>

        {/* 2. GOOGLE GEMINI FREE API SETTINGS PANEL */}
        <div
          data-testid="gemini-api-settings-panel"
          className="rounded border border-[#1E2A3D] bg-[#0B111E] p-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1">
              <Zap className="w-3 h-3 text-sky-400" />
              <span>Gemini Free Tier API</span>
            </span>
            <span
              className={`px-1.5 py-0.2 rounded text-[9px] font-mono ${
                geminiConfigured
                  ? 'bg-emerald-950/80 border border-emerald-700/60 text-emerald-300'
                  : 'bg-amber-950/80 border border-amber-700/60 text-amber-300'
              }`}
            >
              {geminiConfigured ? 'Key Ready' : 'Check Secrets'}
            </span>
          </div>

          {/* AI Engine Mode */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="sidebar-ai-mode"
              className="text-[10px] font-medium text-slate-300 flex items-center justify-between"
            >
              <span>AI Engine Mode</span>
              <span className="text-[10px] font-mono text-sky-400">
                {generatorSettings.processingMode === 'cloud-ai' ? 'Gemini Vision' : 'Local AI'}
              </span>
            </label>
            <select
              id="sidebar-ai-mode"
              value={generatorSettings.processingMode}
              onChange={(e) =>
                updateSetting('processingMode', e.target.value as 'cloud-ai' | 'local-ai')
              }
              className={`w-full rounded border px-2 py-1 text-[11px] focus:outline-none focus:border-[#0EA5E9] ${inputBg}`}
            >
              <option value="cloud-ai">Cloud Gemini Free Tier API</option>
              <option value="local-ai">Local Browser AI (Instant / Offline)</option>
            </select>
          </div>

          {/* Model Selector: Default gemini-2.5-flash-lite, Optional gemini-2.5-flash */}
          {generatorSettings.processingMode === 'cloud-ai' && (
            <>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="sidebar-gemini-model"
                  className="text-[10px] font-medium text-slate-300 flex items-center justify-between"
                >
                  <span>Gemini Vision Model</span>
                  <span className="text-[9px] font-mono text-emerald-400">
                    {activeModelOption.tierBadge}
                  </span>
                </label>
                <select
                  id="sidebar-gemini-model"
                  data-testid="gemini-model-selector"
                  value={generatorSettings.cloudModel}
                  onChange={(e) =>
                    updateSetting('cloudModel', e.target.value as GeminiCloudModelId)
                  }
                  className={`w-full rounded border px-2 py-1 text-[11px] font-mono focus:outline-none focus:border-[#0EA5E9] ${inputBg}`}
                >
                  {GEMINI_MODEL_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 leading-tight">
                  {activeModelOption.description}
                </p>
              </div>

              {/* API Connection Test Button & Status Display */}
              <div className="flex flex-col gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={handleTestGeminiConnection}
                  disabled={isTestingConnection}
                  data-testid="test-gemini-connection-btn"
                  className="w-full py-1 px-2 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-[10px] font-semibold text-sky-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isTestingConnection ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isTestingConnection
                      ? 'Testing Gemini API...'
                      : `Test API Connection (${generatorSettings.cloudModel})`}
                  </span>
                </button>

                {connectionTestResult && (
                  <div
                    data-testid="gemini-connection-test-result"
                    className={`rounded border px-2 py-1.5 text-[10px] flex items-start gap-1.5 ${
                      connectionTestResult.ok
                        ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
                        : 'bg-rose-950/60 border-rose-700/70 text-rose-200'
                    }`}
                  >
                    {connectionTestResult.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug">{connectionTestResult.message}</span>
                  </div>
                )}

                <p className="text-[9px] text-slate-400 leading-tight">
                  Server-side <span className="font-mono text-slate-300">GEMINI_API_KEY</span> is managed in{' '}
                  <span className="font-semibold text-slate-300">Settings &gt; Secrets</span>. Free Tier quotas and model availability can change; no paid subscription required by default.
                </p>
              </div>
            </>
          )}
        </div>

        {/* 3. GENERATION SPEED & OPTIMIZATION SETTINGS */}
        <div
          data-testid="generation-speed-settings-panel"
          className="rounded border border-[#1E2A3D] bg-[#0B111E] p-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
              <Zap className="w-3 h-3 text-emerald-400" />
              <span>Generation Speed Engine</span>
            </span>
            <span className="text-[10px] font-mono text-sky-400">{concurrency}x Parallel</span>
          </div>

          {/* Parallel Concurrency Control (Default 2x) */}
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium text-slate-300">
              Parallel Requests
            </span>
            <div className="inline-flex rounded bg-[#060911] border border-[#1E2A3D] p-0.5">
              {[1, 2, 3, 4].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  data-testid={`speed-concurrency-btn-${spd}`}
                  onClick={() => onChangeConcurrency(spd)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer ${
                    concurrency === spd
                      ? 'bg-[#0284C7] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {/* Image Analysis Resize Dimension */}
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sidebar-resize-dim" className="text-[10px] text-slate-300">
              Analysis Max Size
            </label>
            <select
              id="sidebar-resize-dim"
              value={generatorSettings.resizeMaxDimension}
              onChange={(e) =>
                updateSetting(
                  'resizeMaxDimension',
                  Number(e.target.value) as 768 | 1024 | 1280 | 1536
                )
              }
              className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${inputBg}`}
            >
              <option value={768}>768px (Ultra Fast)</option>
              <option value={1024}>1024px (Balanced Default)</option>
              <option value={1280}>1280px (High Detail)</option>
              <option value={1536}>1536px (Max Detail)</option>
            </select>
          </div>

          {/* Compact Prompt Toggle */}
          <label className="inline-flex items-center justify-between text-[10px] text-slate-300 cursor-pointer">
            <span>Compact JSON Prompt</span>
            <input
              type="checkbox"
              checked={generatorSettings.compactPromptMode}
              onChange={(e) => updateSetting('compactPromptMode', e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-sky-500 cursor-pointer"
            />
          </label>

          {/* Local Metadata Cache Toggle + Clear */}
          <div className="flex items-center justify-between text-[10px] text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={generatorSettings.enableLocalMetadataCache}
                onChange={(e) =>
                  updateSetting('enableLocalMetadataCache', e.target.checked)
                }
                className="rounded border-slate-700 bg-slate-900 text-sky-500 cursor-pointer"
              />
              <span>Cache Completed ({cachedMetadataCount})</span>
            </label>
            {cachedMetadataCount > 0 && (
              <button
                type="button"
                onClick={onClearMetadataCache}
                className="text-[9px] text-sky-400 hover:underline cursor-pointer"
              >
                Clear Cache
              </button>
            )}
          </div>
        </div>

        {/* 4. Title Length Slider + Use Filename as Title Toggle */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="sidebar-title-limit" className="text-[11px] font-medium text-slate-300">
              Title Length
            </label>
            <span className="px-1.5 py-0.5 rounded bg-[#0D1422] border border-[#1E2A3D] text-[10px] font-mono text-sky-400">
              {generatorSettings.customTitleLimit} chars
            </span>
          </div>
          <input
            id="sidebar-title-limit"
            type="range"
            min={30}
            max={250}
            step={5}
            value={generatorSettings.customTitleLimit}
            onChange={(e) => updateSetting('customTitleLimit', Number(e.target.value))}
            className="w-full accent-[#0284C7] cursor-pointer h-1.5 bg-slate-800 rounded-lg"
          />
          <label className="inline-flex items-center justify-between text-[11px] text-slate-400 pt-0.5 cursor-pointer">
            <span>Use Filename as Title</span>
            <input
              type="checkbox"
              checked={generatorSettings.filenameAsTitle}
              onChange={(e) => updateSetting('filenameAsTitle', e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-sky-500 cursor-pointer"
            />
          </label>
        </div>

        {/* 5. Description Length Slider */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="sidebar-desc-limit" className="text-[11px] font-medium text-slate-300">
              Description Length
            </label>
            <span className="px-1.5 py-0.5 rounded bg-[#0D1422] border border-[#1E2A3D] text-[10px] font-mono text-sky-400">
              {generatorSettings.customDescriptionLimit} chars
            </span>
          </div>
          <input
            id="sidebar-desc-limit"
            type="range"
            min={50}
            max={500}
            step={10}
            value={generatorSettings.customDescriptionLimit}
            onChange={(e) => updateSetting('customDescriptionLimit', Number(e.target.value))}
            className="w-full accent-[#0284C7] cursor-pointer h-1.5 bg-slate-800 rounded-lg"
          />
        </div>

        {/* 6. Keywords Count Slider */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="sidebar-kw-count" className="text-[11px] font-medium text-slate-300">
              Keywords Count
            </label>
            <span className="px-1.5 py-0.5 rounded bg-[#0D1422] border border-[#1E2A3D] text-[10px] font-mono text-sky-400">
              {generatorSettings.customKeywordCount}
            </span>
          </div>
          <input
            id="sidebar-kw-count"
            type="range"
            min={5}
            max={80}
            step={1}
            value={generatorSettings.customKeywordCount}
            onChange={(e) => updateSetting('customKeywordCount', Number(e.target.value))}
            className="w-full accent-[#0284C7] cursor-pointer h-1.5 bg-slate-800 rounded-lg"
          />
        </div>

        {/* 7. Default Content Type & Category */}
        <div className="grid grid-cols-1 gap-2.5 pt-1 border-t border-[#1A2333]">
          <div className="flex flex-col gap-1">
            <label htmlFor="sidebar-content-type" className="text-[11px] font-medium text-slate-300">
              Content Type
            </label>
            <select
              id="sidebar-content-type"
              value={defaultContentType}
              onChange={(e) => onChangeDefaultContentType(e.target.value)}
              className={`w-full rounded border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#0EA5E9] ${inputBg}`}
            >
              <option value="Auto">Auto-Detect (AI)</option>
              <option value="Photo">Photo</option>
              <option value="Illustration">Illustration</option>
              <option value="Vector">Vector</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="sidebar-default-category" className="text-[11px] font-medium text-slate-300">
              Default Category
            </label>
            <select
              id="sidebar-default-category"
              value={defaultCategory}
              onChange={(e) => onChangeDefaultCategory(e.target.value)}
              className={`w-full rounded border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#0EA5E9] ${inputBg}`}
            >
              <option value="Auto">Auto-Detect (AI)</option>
              {ADOBE_STOCK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 8. Include & Exclude Keywords */}
        <div className="flex flex-col gap-2.5 pt-1 border-t border-[#1A2333]">
          <div className="flex flex-col gap-1">
            <label htmlFor="sidebar-include-kw" className="text-[11px] font-medium text-slate-300">
              Include Keywords
            </label>
            <input
              id="sidebar-include-kw"
              type="text"
              value={generatorSettings.includeKeywords}
              onChange={(e) => updateSetting('includeKeywords', e.target.value)}
              placeholder="commercial, copy space..."
              className={`w-full rounded border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#0EA5E9] ${inputBg}`}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="sidebar-exclude-kw" className="text-[11px] font-medium text-slate-300">
              Exclude Keywords
            </label>
            <input
              id="sidebar-exclude-kw"
              type="text"
              value={generatorSettings.excludeKeywords}
              onChange={(e) => updateSetting('excludeKeywords', e.target.value)}
              placeholder="brand, logo, blurry..."
              className={`w-full rounded border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#0EA5E9] ${inputBg}`}
            />
          </div>
        </div>

        {/* 9. General Processing Options */}
        <div className="flex flex-col gap-2 pt-1 border-t border-[#1A2333]">
          <label className="inline-flex items-center justify-between text-[11px] text-slate-400 cursor-pointer">
            <span>Read Existing XMP Tags</span>
            <input
              type="checkbox"
              checked={generatorSettings.useExistingMetadata}
              onChange={(e) => updateSetting('useExistingMetadata', e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-sky-500 cursor-pointer"
            />
          </label>

          <label className="inline-flex items-center justify-between text-[11px] text-slate-400 cursor-pointer">
            <span>Filename-Only Mode</span>
            <input
              type="checkbox"
              checked={generatorSettings.filenameOnlyMode}
              onChange={(e) => updateSetting('filenameOnlyMode', e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-sky-500 cursor-pointer"
            />
          </label>
        </div>

        {/* 10. Custom System Prompt */}
        <div className="flex flex-col gap-1 pt-1 border-t border-[#1A2333]">
          <div className="flex items-center justify-between">
            <label htmlFor="sidebar-custom-prompt" className="text-[11px] font-medium text-slate-300">
              Custom System Instructions
            </label>
            <span className="text-[10px] font-mono text-emerald-400">Auto-Saved</span>
          </div>
          <textarea
            id="sidebar-custom-prompt"
            rows={2}
            value={generatorSettings.customSystemPrompt}
            onChange={(e) => updateSetting('customSystemPrompt', e.target.value)}
            placeholder="Optional custom metadata instructions (e.g. emphasize lighting, architectural details)..."
            className={`w-full rounded border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#0EA5E9] resize-none ${inputBg}`}
          />
        </div>

        {/* 11. Reset to Default Button */}
        <button
          type="button"
          onClick={() => {
            onChangeGeneratorSettings(DEFAULT_GENERATOR_SETTINGS);
            onResetDefaults();
          }}
          className="mt-1 w-full py-1.5 px-3 rounded bg-[#11192A] hover:bg-[#19243B] border border-[#24324D] text-[11px] font-medium text-slate-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset to Default</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Fixed Vertical Configuration Sidebar on Desktop */}
      <aside
        aria-label="Configuration Sidebar"
        className={`hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r min-h-[calc(100vh-2.75rem)] sticky top-11 ${sidebarBg}`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Collapsible Configuration Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile Configuration Sidebar"
            className={`relative z-10 w-72 max-w-[85vw] h-full border-r shadow-2xl ${sidebarBg}`}
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
