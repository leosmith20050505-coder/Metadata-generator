import React, { useEffect, useState } from 'react';
import {
  Monitor,
  Download,
  X,
  CheckCircle2,
  Keyboard,
  FolderOpen,
  Sparkles,
  Wifi,
  WifiOff,
  ExternalLink,
  Globe,
  Copy,
  Terminal,
} from 'lucide-react';
import {
  DESKTOP_KEYBOARD_SHORTCUTS,
  buildGitHubPagesDeploymentZipBundle,
  buildGitHubPushCommands,
} from '../utils/desktopPackageBuilder';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

interface DesktopAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPWA: () => Promise<boolean>;
  onDownloadDesktopBundle: () => void;
  initialSection?: 'github' | 'desktop';
}

export const DesktopAppModal: React.FC<DesktopAppModalProps> = ({
  isOpen,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallPWA,
  onDownloadDesktopBundle,
}) => {
  const [githubUser, setGithubUser] = useState('leosmith20050505-coder');
  const [githubRepo, setGithubRepo] = useState('Metadata-generator');
  const [copiedGitCmds, setCopiedGitCmds] = useState(false);

  if (!isOpen) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const ghInfo = buildGitHubPushCommands(githubUser, githubRepo);

  const handleCopyGitCommands = async () => {
    try {
      await navigator.clipboard.writeText(ghInfo.gitCommands);
      setCopiedGitCmds(true);
      setTimeout(() => setCopiedGitCmds(false), 2500);
    } catch {
      // ignore clipboard error
    }
  };

  const handleDownloadGitHubKit = () => {
    const zipBytes = buildGitHubPagesDeploymentZipBundle(githubUser, githubRepo, appUrl);
    const blob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GitHub-Pages-Deploy-Kit-${ghInfo.cleanRepo}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GitHub Pages Hosting and Desktop Application Setup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-2xl rounded-md border border-[#1E2A3D] bg-[#0B101B] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#1A2333] bg-[#080D17] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-[#0284C7] text-white flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight">
                GitHub Pages Hosting &amp; Desktop App Setup
              </h2>
              <p className="text-[11px] text-slate-400">
                Push to GitHub &amp; auto-host on GitHub Pages, or install as a Desktop App
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-desktop-app-modal"
            onClick={onClose}
            aria-label="Close Desktop Application Modal"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#162238] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex flex-col gap-4 text-xs">
          {/* Section 1: GitHub Push & GitHub Pages Auto-Deploy */}
          <div className="rounded border border-emerald-800/70 bg-emerald-950/25 p-3.5 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold uppercase">
                  GitHub Pages Ready (.github/workflows/deploy-github-pages.yml included)
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-white mt-1.5">
                  1. Push to GitHub &amp; Host on GitHub Pages
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                  This project is pre-configured with relative asset paths (<code className="text-emerald-300 font-mono">base: &apos;./&apos;</code>), <code className="text-emerald-300 font-mono">.nojekyll</code>, and an automated <strong>GitHub Actions</strong> workflow that builds and deploys to GitHub Pages on every push to <code className="text-emerald-300 font-mono">main</code>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="gh-username-input"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
                >
                  Your GitHub Username
                </label>
                <input
                  id="gh-username-input"
                  data-testid="gh-username-input"
                  type="text"
                  value={githubUser}
                  onChange={(e) => setGithubUser(e.target.value)}
                  placeholder="e.g. leosmith2005"
                  className="w-full px-2.5 py-1.5 rounded bg-[#070B13] border border-[#1E2A3D] text-slate-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="gh-repo-input"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
                >
                  Repository Name
                </label>
                <input
                  id="gh-repo-input"
                  data-testid="gh-repo-input"
                  type="text"
                  value={githubRepo}
                  onChange={(e) => setGithubRepo(e.target.value)}
                  placeholder="e.g. stock-metadata-studio"
                  className="w-full px-2.5 py-1.5 rounded bg-[#070B13] border border-[#1E2A3D] text-slate-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="rounded border border-[#1E2A3D] bg-[#06090F] p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
                  <Terminal className="w-3 h-3 text-emerald-400" />
                  <span>Terminal Commands to Push Your Site to GitHub:</span>
                </span>
                <button
                  type="button"
                  data-testid="copy-git-commands-btn"
                  onClick={handleCopyGitCommands}
                  className="px-2 py-0.5 rounded bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedGitCmds ? 'Copied Commands!' : 'Copy Git Commands'}</span>
                </button>
              </div>
              <pre
                data-testid="git-commands-preview"
                className="text-[11px] font-mono text-emerald-300 overflow-x-auto whitespace-pre leading-relaxed select-all"
              >
                {ghInfo.gitCommands}
              </pre>
            </div>

            <div className="rounded border border-[#1E2A3D] bg-[#070B13] px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-[11px] text-slate-300">
                <span className="text-slate-400">Your GitHub Pages Live URL: </span>
                <code className="text-emerald-300 font-mono break-all">{ghInfo.pagesUrl}</code>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  In GitHub Repo: Go to <strong>Settings &rarr; Pages &rarr; Source</strong> and select <strong>GitHub Actions</strong>.
                </div>
              </div>
              <button
                type="button"
                data-testid="download-github-kit-btn"
                onClick={handleDownloadGitHubKit}
                className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download GitHub Pages Kit (.zip)</span>
              </button>
            </div>
          </div>

          {/* Section 2: Native Desktop App Launcher & Electron Bundle */}
          <div className="rounded border border-sky-800/70 bg-sky-950/30 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-mono font-bold uppercase">
                  Windows / macOS / Linux Desktop App
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-white mt-1.5">
                  2. Download Desktop App Launcher &amp; Electron Package (.zip)
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                  Includes a one-click Windows Desktop Launcher (
                  <code className="text-sky-300 font-mono">Launch-Stock-Metadata-Desktop.bat</code>
                  ), macOS/Linux Launcher (
                  <code className="text-sky-300 font-mono">.command</code>
                  ), and Electron Desktop Wrapper (
                  <code className="text-sky-300 font-mono">electron/main.cjs</code>
                  ) that opens a dedicated 1480×920 native desktop window.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="download-desktop-bundle-btn"
                onClick={onDownloadDesktopBundle}
                className="px-3.5 py-2 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Desktop App Package (.zip)</span>
              </button>

              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  data-testid="install-pwa-desktop-btn"
                  onClick={() => {
                    onInstallPWA();
                  }}
                  className="px-3.5 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>One-Click Install Desktop App</span>
                </button>
              )}

              {isInstalled && (
                <span className="px-3 py-1.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Running in Installed Desktop App Mode</span>
                </span>
              )}
            </div>
          </div>

          {/* Section 3: Direct Browser / Standalone Window Install */}
          <div className="rounded border border-[#1E2A3D] bg-[#070B13] p-3.5 flex flex-col gap-2">
            <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
              <span>3. Install Directly to Start Menu / Desktop Dock (PWA)</span>
            </h3>
            {isIOS ? (
              <p className="text-[11px] text-slate-300 leading-relaxed">
                On Safari: Tap the <strong>Share</strong> button in the toolbar and choose{' '}
                <strong>Add to Home Screen / Add to Dock</strong> to run as a standalone app.
              </p>
            ) : (
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Open{' '}
                <a
                  href={appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-400 underline font-mono break-all"
                >
                  {appUrl}
                </a>{' '}
                (or your GitHub Pages URL <code className="text-emerald-300 font-mono">{ghInfo.pagesUrl}</code>) in Chrome or Edge and click the{' '}
                <strong>Install Adobe Stock Metadata Studio Desktop</strong> icon in the address bar
                to pin it directly to your Windows Taskbar, Start Menu, or macOS Applications Dock.
              </p>
            )}
          </div>

          {/* Desktop Keyboard Shortcuts Table */}
          <div className="rounded border border-[#1E2A3D] bg-[#070B13] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Keyboard className="w-3.5 h-3.5 text-amber-400" />
                <span>Desktop Keyboard Shortcuts</span>
              </h3>
              <span className="text-[10px] font-mono text-slate-400">
                Active across main workspace
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DESKTOP_KEYBOARD_SHORTCUTS.map((sc) => (
                <div
                  key={sc.keys}
                  className="rounded border border-[#1A2333] bg-[#0B101B] p-2 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] font-semibold text-slate-200">{sc.label}</div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                      {sc.description}
                    </div>
                  </div>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#162032] border border-[#26354D] text-sky-300 font-mono text-[10px] shrink-0">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#1A2333] bg-[#080D17] flex items-center justify-between text-[11px]">
          <span className="text-slate-400 flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
            <span>Supports GitHub Pages static hosting, desktop folder batch import &amp; offline caching</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded bg-[#162032] hover:bg-[#1E2D45] border border-[#26354D] text-slate-200 font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export const DesktopStatusBar: React.FC<{
  filesCount: number;
  completedCount: number;
  pendingCount: number;
  activeModel: string;
  activePlatformName: string;
  isLight: boolean;
  onOpenDesktopModal: () => void;
}> = ({
  filesCount,
  completedCount,
  pendingCount,
  activeModel,
  activePlatformName,
  isLight,
  onOpenDesktopModal,
}) => {
  const isOnline = useOnlineStatus();

  return (
    <footer
      aria-label="Desktop Application Status Bar"
      className={`h-7 border-t px-3 text-[10px] font-mono flex items-center justify-between gap-2 select-none sticky bottom-0 z-30 ${
        isLight
          ? 'bg-slate-200 border-slate-300 text-slate-700'
          : 'bg-[#070B13] border-[#1A2333] text-slate-400'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 truncate">
        <span
          className={`inline-flex items-center gap-1 font-semibold ${
            isOnline ? 'text-emerald-400' : 'text-amber-400'
          }`}
        >
          {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          <span>{isOnline ? 'ONLINE · DESKTOP READY' : 'OFFLINE · CACHED MODE'}</span>
        </span>
        <span className="hidden sm:inline text-slate-600">|</span>
        <span className="hidden sm:inline text-sky-400">
          <Sparkles className="w-2.5 h-2.5 inline mr-1" />
          Engine: {activeModel}
        </span>
        <span className="hidden md:inline text-slate-600">|</span>
        <span className="hidden md:inline">
          Target: <strong className="text-slate-200">{activePlatformName}</strong>
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden lg:inline text-slate-400">
          Shortcuts: <kbd className="text-sky-300">Ctrl+O</kbd> Files ·{' '}
          <kbd className="text-sky-300">Ctrl+Shift+O</kbd> Folder ·{' '}
          <kbd className="text-sky-300">Ctrl+G</kbd> Generate ·{' '}
          <kbd className="text-sky-300">Ctrl+E</kbd> Export
        </span>
        <span>
          Queue: {completedCount}/{filesCount} Done ({pendingCount} Pending)
        </span>
        <button
          type="button"
          onClick={onOpenDesktopModal}
          className="text-sky-400 hover:text-sky-300 underline cursor-pointer"
        >
          Desktop App
        </button>
      </div>
    </footer>
  );
};
