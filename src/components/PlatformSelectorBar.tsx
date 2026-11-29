import React from 'react';
import { Sliders, CheckSquare, Square } from 'lucide-react';
import { PlatformId, PlatformProfile } from '../utils/platformProfiles';

interface PlatformSelectorBarProps {
  profiles: PlatformProfile[];
  selectedPlatformIds: PlatformId[];
  activePlatformTab: PlatformId;
  onTogglePlatform: (id: PlatformId) => void;
  onSelectPreset: (ids: PlatformId[]) => void;
  onSetActivePlatformTab: (id: PlatformId) => void;
  onOpenProfileConfigurator: (id?: PlatformId) => void;
}

export const PlatformSelectorBar: React.FC<PlatformSelectorBarProps> = ({
  profiles,
  selectedPlatformIds,
  activePlatformTab,
  onTogglePlatform,
  onSelectPreset,
  onSetActivePlatformTab,
  onOpenProfileConfigurator,
}) => {
  const verifiedIds = profiles
    .filter((p) => p.verificationStatus === 'verified')
    .map((p) => p.id);
  const allIds = profiles.map((p) => p.id);

  return (
    <section
      aria-label="Target Stock Marketplaces Selection"
      className="bg-[#0D1322] border border-slate-800/90 rounded-xl p-5 mb-6 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-100">
              Target Stock Platforms (19 Marketplaces)
            </h2>
            <span
              data-testid="selected-platforms-count"
              className="text-xs font-mono tabular-nums text-teal-400"
            >
              {selectedPlatformIds.length} / {profiles.length} Active
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Select target platforms independently. Official CSV specs are marked Verified; portals without public CSV specs (including Zedge Wallpaper Studio) are labeled Provisional and customizable.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectPreset(['adobe-stock'])}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-[#070B14] hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Adobe Stock Only
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset(verifiedIds)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-[#070B14] hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Verified CSV Only ({verifiedIds.length})
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset(allIds)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-[#070B14] hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Select All 19
          </button>
          <button
            type="button"
            onClick={() => onOpenProfileConfigurator(activePlatformTab)}
            className="px-3 py-1.5 text-xs font-semibold text-violet-200 bg-violet-950/70 hover:bg-violet-900/80 border border-violet-700/60 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Configure Platform Rules</span>
          </button>
        </div>
      </div>

      {/* 19-Platform Selector Grid */}
      <div
        role="group"
        aria-label="19 Stock Platforms"
        className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2"
      >
        {profiles.map((profile) => {
          const isSelected = selectedPlatformIds.includes(profile.id);
          const isProvisional = profile.verificationStatus === 'provisional';

          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => {
                onTogglePlatform(profile.id);
                if (!isSelected) {
                  onSetActivePlatformTab(profile.id);
                }
              }}
              aria-pressed={isSelected}
              className={`text-left px-3 py-2 rounded-lg border transition-colors flex flex-col justify-between gap-1 cursor-pointer ${
                isSelected
                  ? 'bg-violet-950/40 border-violet-500/80 text-slate-100'
                  : 'bg-[#070B14] border-slate-800/90 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="text-xs font-semibold truncate">{profile.name}</span>
                {isSelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                )}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center gap-1.5 truncate">
                <span>{profile.keywordRules.maxCount} kw</span>
                <span aria-hidden="true">·</span>
                <span className={isProvisional ? 'text-amber-400/90' : 'text-teal-400/90'}>
                  {isProvisional ? 'Provisional' : 'Verified CSV'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
