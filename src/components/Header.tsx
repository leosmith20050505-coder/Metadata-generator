import React from 'react';

interface HeaderProps {
  hasMetadata: boolean;
  historyCount: number;
  onTriggerUpload: () => void;
  onExportCSV: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  hasMetadata,
  historyCount,
  onTriggerUpload,
  onExportCSV,
  onNavigateSection,
}) => {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 sm:gap-8 px-4 sm:px-6 py-3.5 sm:py-4 bg-[#070B14]/90 backdrop-blur-md border-b border-slate-800/80">
      {/* Zone 1: Single text element wordmark */}
      <a
        href="#workspace"
        onClick={(e) => {
          e.preventDefault();
          onNavigateSection('workspace');
        }}
        className="text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-teal-300 transition-colors"
      >
        Adobe Stock Metadata Studio
      </a>

      {/* Zone 2: 4 concise single-line text navigation links */}
      <nav
        aria-label="Primary Navigation"
        className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
      >
        <a
          href="#dropZone"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('dropZone');
          }}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          DropZone
        </a>
        <a
          href="#keywords-panel"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('keywords-panel');
          }}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Keywords
        </a>
        <a
          href="#categories-reference"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('categories-reference');
          }}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Categories
        </a>
        <a
          href="#session-history"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('session-history');
          }}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 font-mono tabular-nums"
        >
          History ({historyCount})
        </a>
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center shrink-0">
        {hasMetadata ? (
          <button
            type="button"
            onClick={onExportCSV}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 cursor-pointer"
          >
            Export CSV
          </button>
        ) : (
          <button
            type="button"
            onClick={onTriggerUpload}
            className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 cursor-pointer"
          >
            Upload Image
          </button>
        )}
      </div>
    </header>
  );
};
