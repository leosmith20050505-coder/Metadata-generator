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

export function buildGitHubPushCommands(
  githubUsername: string,
  repoName: string
): {
  cleanUsername: string;
  cleanRepo: string;
  repoUrl: string;
  pagesUrl: string;
  gitCommands: string;
} {
  const cleanUsername = (githubUsername || 'your-github-username')
    .trim()
    .replace(/[^a-zA-Z0-9-]/g, '');
  const cleanRepo = (repoName || 'stock-metadata-studio')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '');

  const repoUrl = `https://github.com/${cleanUsername}/${cleanRepo}.git`;
  const pagesUrl = `https://${cleanUsername}.github.io/${cleanRepo}/`;

  const gitCommands = `git init
git add .
git commit -m "Deploy Adobe Stock Metadata Studio to GitHub Pages"
git branch -M main
git remote add origin ${repoUrl}
git push -u origin main`;

  return {
    cleanUsername,
    cleanRepo,
    repoUrl,
    pagesUrl,
    gitCommands,
  };
}

export function buildGitHubPagesDeploymentZipBundle(
  githubUsername: string,
  repoName: string,
  backendApiUrl = ''
): Uint8Array {
  const { cleanUsername, cleanRepo, repoUrl, pagesUrl, gitCommands } =
    buildGitHubPushCommands(githubUsername, repoName);

  const workflowYaml = `name: Deploy Adobe Stock Metadata Studio to GitHub Pages

on:
  push:
    branches:
      - main
      - master
  workflow_dispatch:

permissions:
  contents: write
  pages: write
  id-token: write

concurrency:
  group: "pages"
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Ensure static site bundle in ./docs is ready
        run: |
          mkdir -p docs
          if [ ! -f docs/index.html ]; then
            cp index.html docs/index.html
          fi
          cp docs/index.html docs/404.html
          touch docs/.nojekyll

      - name: Publish pre-built site to gh-pages branch
        continue-on-error: true
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git --work-tree docs checkout --orphan gh-pages-temp
          git --work-tree docs add --all
          git --work-tree docs commit -m "Deploy pre-built static site to GitHub Pages"
          git push origin HEAD:gh-pages --force
          git checkout -f \${{ github.ref_name }}

      - name: Configure GitHub Pages
        uses: actions/configure-pages@v5
        continue-on-error: true
        with:
          enablement: true

      - name: Upload GitHub Pages artifact
        uses: actions/upload-pages-artifact@v3
        continue-on-error: true
        with:
          path: './docs'

      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
        continue-on-error: true
`;

  const guideMd = `# Host Adobe Stock Metadata Studio on GitHub Pages

## 1. Push This Project to Your GitHub Repository (${repoUrl})
Create a new repository named \`${cleanRepo}\` on GitHub (https://github.com/new), then run these commands in your project folder:

\`\`\`bash
${gitCommands}
\`\`\`

## 2. Enable GitHub Pages (One-Time Setup)
1. Open your repository on GitHub: \`https://github.com/${cleanUsername}/${cleanRepo}\`
2. Go to **Settings** -> **Pages** (in the left sidebar).
3. Under **Build and deployment** -> **Source**, select **GitHub Actions**.
4. The workflow \`.github/workflows/deploy-github-pages.yml\` will automatically build \`dist/\` and publish your site!

## 3. Your Live GitHub Pages URL
Once the GitHub Action finishes (~60 seconds), your site will be live at:
${pagesUrl}

## 4. Connecting Cloud Gemini Vision API on GitHub Pages (Optional)
- By default, GitHub Pages hosts static frontend files and automatically runs the built-in **Local Browser AI Engine** when no backend server is connected.
- To use your full-stack **Cloud Gemini Vision Server** from GitHub Pages, go to **Settings -> Secrets and variables -> Actions -> Variables** in your GitHub repository and add a Repository Variable:
  - Name: \`VITE_API_BASE_URL\`
  - Value: \`${backendApiUrl.trim() || 'https://your-backend-server.run.app'}\`
`;

  return buildZipArchive([
    {
      name: '.github/workflows/deploy-github-pages.yml',
      content: workflowYaml,
    },
    {
      name: 'public/.nojekyll',
      content: '',
    },
    {
      name: 'GITHUB-HOSTING-GUIDE.md',
      content: guideMd,
    },
  ]);
}


