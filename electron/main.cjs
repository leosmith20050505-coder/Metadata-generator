const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

const APP_URL = process.env.STOCK_STUDIO_URL || 'http://localhost:3000';

function createDesktopWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#06090F',
    title: 'Adobe Stock Metadata Studio — Desktop Application',
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Open Images...',
          accelerator: 'CmdOrCtrl+O',
          click: () => win.webContents.executeJavaScript('window.dispatchEvent(new CustomEvent("desktop:open-files"))'),
        },
        {
          label: 'Import Image Folder...',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => win.webContents.executeJavaScript('window.dispatchEvent(new CustomEvent("desktop:open-folder"))'),
        },
        { type: 'separator' },
        {
          label: 'Generate Metadata (All Pending)',
          accelerator: 'CmdOrCtrl+G',
          click: () => win.webContents.executeJavaScript('window.dispatchEvent(new CustomEvent("desktop:generate"))'),
        },
        { type: 'separator' },
        {
          label: 'Export Active Marketplace CSV',
          accelerator: 'CmdOrCtrl+E',
          click: () => win.webContents.executeJavaScript('window.dispatchEvent(new CustomEvent("desktop:export-csv"))'),
        },
        {
          label: 'Export All Platforms ZIP',
          accelerator: 'CmdOrCtrl+Shift+E',
          click: () => win.webContents.executeJavaScript('window.dispatchEvent(new CustomEvent("desktop:export-zip"))'),
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);

  win.loadURL(APP_URL);

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createDesktopWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createDesktopWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
