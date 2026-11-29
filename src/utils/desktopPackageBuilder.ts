import { buildZipArchive } from './exportFormats';

export interface DesktopShortcutSpec {
  keys: string;
  macKeys: string;
  label: string;
  description: string;
}

export const DESKTOP_KEYBOARD_SHORTCUTS: DesktopShortcutSpec[] = [
  {
    keys: 'Ctrl + O',
    macKeys: '⌘ + O',
    label: 'Open Images',
    description: 'Open file picker to add JPG, PNG, WEBP, SVG, TIFF, or MP4 files.',
  },
  {
    keys: 'Ctrl + Shift + O',
    macKeys: '⌘ + ⇧ + O',
    label: 'Import Folder',
    description: 'Load an entire local desktop folder of stock images into the batch queue.',
  },
  {
    keys: 'Ctrl + G',
    macKeys: '⌘ + G',
    label: 'Generate Metadata',
    description: 'Run full-image Gemini Vision analysis on pending or selected images.',
  },
  {
    keys: 'Ctrl + E',
    macKeys: '⌘ + E',
    label: 'Export CSV',
    description: 'Download CSV metadata file formatted for the active stock marketplace.',
  },
  {
    keys: 'Ctrl + Shift + E',
    macKeys: '⌘ + ⇧ + E',
    label: 'Export All ZIP',
    description: 'Download multi-marketplace ZIP bundle containing CSVs, Excel workbook, and JSON.',
  },
];

export function buildDesktopLauncherZipBundle(appOriginUrl: string): Uint8Array {
  const cleanUrl = (appOriginUrl || 'http://localhost:3000').trim();

  const windowsBat = `@echo off
title Adobe Stock Metadata Studio — Desktop Application
echo Launching Adobe Stock Metadata Studio in Native Desktop App Window...

where msedge >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  start "" msedge --app="${cleanUrl}" --window-size=1480,920
  exit /b 0
)

if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="${cleanUrl}" --window-size=1480,920
  exit /b 0
)

if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="${cleanUrl}" --window-size=1480,920
  exit /b 0
)

start "" "${cleanUrl}"
`;

  const macCommand = `#!/bin/bash
# Adobe Stock Metadata Studio — macOS / Linux Desktop App Launcher
APP_URL="${cleanUrl}"

if [ -d "/Applications/Google Chrome.app" ]; then
  /Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --app="$APP_URL" --window-size=1480,920 >/dev/null 2>&1 &
  exit 0
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  /Applications/Microsoft\\ Edge.app/Contents/MacOS/Microsoft\\ Edge --app="$APP_URL" --window-size=1480,920 >/dev/null 2>&1 &
  exit 0
elif command -v google-chrome >/dev/null 2>&1; then
  google-chrome --app="$APP_URL" --window-size=1480,920 >/dev/null 2>&1 &
  exit 0
else
  open "$APP_URL" 2>/dev/null || xdg-open "$APP_URL" 2>/dev/null
fi
`;

  const electronMainCjs = `const { app, BrowserWindow, Menu, shell } = require('electron');

const APP_URL = process.env.STOCK_STUDIO_URL || '${cleanUrl}';

function createDesktopWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#06090F',
    title: 'Adobe Stock Metadata Studio — Desktop Application',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL(APP_URL);
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(createDesktopWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

  const desktopReadme = `======================================================================
ADOBE STOCK METADATA STUDIO — DESKTOP APPLICATION PACKAGE
======================================================================

OPTION 1: INSTANT NATIVE DESKTOP LAUNCHER (NO INSTALL REQUIRED)
----------------------------------------------------------------------
- Windows: Double-click "Launch-Stock-Metadata-Desktop.bat"
  Opens Adobe Stock Metadata Studio in a dedicated frameless Desktop
  App Window (1480x920) with taskbar pinning support.

- macOS / Linux: Double-click "Launch-Stock-Metadata-Desktop.command"
  (On macOS, run: chmod +x Launch-Stock-Metadata-Desktop.command)

OPTION 2: INSTALL AS STANDALONE DESKTOP PWA
----------------------------------------------------------------------
1. Open ${cleanUrl} in Google Chrome or Microsoft Edge.
2. Click "Install Desktop App" in the top bar (or the install icon
   on the right side of the browser address bar).
3. The app installs to your Windows Start Menu / Desktop or macOS
   Applications folder and launches in its own native window.

OPTION 3: RUN LOCAL ELECTRON DESKTOP APP
----------------------------------------------------------------------
1. In your project folder, run:
   npm install
   npm run dev
2. In a second terminal, run:
   npx electron electron/main.cjs

DESKTOP KEYBOARD SHORTCUTS
----------------------------------------------------------------------
- Ctrl + O (Cmd + O)           : Open Images
- Ctrl + Shift + O             : Import Local Image Folder
- Ctrl + G (Cmd + G)           : Generate Metadata (Full-Image Vision)
- Ctrl + E (Cmd + E)           : Export Active Marketplace CSV
- Ctrl + Shift + E             : Export All 19 Marketplaces ZIP
======================================================================
`;

  return buildZipArchive([
    {
      name: 'Launch-Stock-Metadata-Desktop.bat',
      content: windowsBat,
    },
    {
      name: 'Launch-Stock-Metadata-Desktop.command',
      content: macCommand,
    },
    {
      name: 'electron/main.cjs',
      content: electronMainCjs,
    },
    {
      name: 'DESKTOP-README.txt',
      content: desktopReadme,
    },
  ]);
}

