'use strict';

const { app, BaseWindow, WebContentsView, Menu, ipcMain, session, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { ElectronBlocker } = require('@ghostery/adblocker-electron');
const policy = require('./policy');

const HOME = 'https://cinejoy.pk/';
const BAR_HEIGHT = 46;
const BACKGROUND = '#0b0d0c';
const ENGINE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const IS_MAC = process.platform === 'darwin';

let win = null;
let chromeView = null;
let siteView = null;
let blocker = null;
let blockedCount = 0;
let htmlFullscreen = false;
let statePushTimer = null;

// ---------------------------------------------------------------- settings

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { shield: true, bounds: null };

function loadSettings() {
  try {
    settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) };
  } catch {
    // First run or unreadable file: keep defaults.
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
  } catch (error) {
    console.error('Could not save settings:', error.message);
  }
}

// ---------------------------------------------------------------- ad block

/**
 * Loads the filter engine. A cached copy is used while it is fresh; otherwise
 * new lists are downloaded. A stale cache still beats no blocking when offline.
 */
async function loadBlocker() {
  const cachePath = path.join(app.getPath('userData'), 'adblock-engine.bin');
  const readCache = async () => ElectronBlocker.deserialize(await fs.promises.readFile(cachePath));

  let age = Infinity;
  try {
    age = Date.now() - (await fs.promises.stat(cachePath)).mtimeMs;
  } catch {
    // No cache yet.
  }

  if (age < ENGINE_MAX_AGE_MS) {
    try {
      return await readCache();
    } catch {
      // Cache was written by another engine version: fall through and refetch.
    }
  }

  try {
    const fresh = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch);
    await fs.promises.writeFile(cachePath, fresh.serialize());
    return fresh;
  } catch (error) {
    console.error('Could not download filter lists:', error.message);
    try {
      return await readCache();
    } catch {
      return null;
    }
  }
}

function applyShield(siteSession) {
  if (!blocker) return;
  const active = blocker.isBlockingEnabled(siteSession);
  if (settings.shield && !active) blocker.enableBlockingInSession(siteSession);
  if (!settings.shield && active) blocker.disableBlockingInSession(siteSession);
}

function countBlocked() {
  blockedCount += 1;
  pushState();
}

// ---------------------------------------------------------------- window

function layout() {
  if (!win) return;
  const { width, height } = win.getContentBounds();
  chromeView.setVisible(!htmlFullscreen);
  if (htmlFullscreen) {
    siteView.setBounds({ x: 0, y: 0, width, height });
  } else {
    chromeView.setBounds({ x: 0, y: 0, width, height: BAR_HEIGHT });
    siteView.setBounds({ x: 0, y: BAR_HEIGHT, width, height: Math.max(0, height - BAR_HEIGHT) });
  }
}

function currentState() {
  const contents = siteView.webContents;
  return {
    platform: process.platform,
    fullscreen: win.isFullScreen(),
    title: contents.getTitle(),
    loading: contents.isLoading(),
    canGoBack: contents.navigationHistory.canGoBack(),
    canGoForward: contents.navigationHistory.canGoForward(),
    shield: settings.shield,
    shieldReady: blocker !== null,
    blocked: blockedCount,
  };
}

/** Blocked requests arrive in bursts, so state updates are batched. */
function pushState() {
  if (statePushTimer || !win) return;
  statePushTimer = setTimeout(() => {
    statePushTimer = null;
    if (win && !chromeView.webContents.isDestroyed()) {
      chromeView.webContents.send('chrome:state', currentState());
    }
  }, 120);
}

function runAction(action) {
  if (!win) return;
  const contents = siteView.webContents;
  const history = contents.navigationHistory;
  switch (action) {
    case 'back':
      if (history.canGoBack()) history.goBack();
      break;
    case 'forward':
      if (history.canGoForward()) history.goForward();
      break;
    case 'reload':
      if (contents.isLoading()) contents.stop();
      else contents.reload();
      break;
    case 'home':
      contents.loadURL(HOME);
      break;
    case 'toggle-shield':
      settings.shield = !settings.shield;
      saveSettings();
      applyShield(contents.session);
      contents.reload();
      pushState();
      break;
  }
}

function guardSite(contents) {
  const context = () => ({ shieldOn: settings.shield });

  contents.setWindowOpenHandler(({ url }) => {
    const action = policy.popupAction(url, context());
    if (action === 'navigate') contents.loadURL(url);
    else if (action === 'external') shell.openExternal(url);
    else countBlocked();
    return { action: 'deny' };
  });

  const guardNavigation = (event, url) => {
    if (url.startsWith('file:') || policy.allowTopNavigation(url, context())) return;
    event.preventDefault();
    countBlocked();
  };
  contents.on('will-navigate', guardNavigation);
  contents.on('will-redirect', (event, url, _isInPlace, isMainFrame) => {
    if (isMainFrame) guardNavigation(event, url);
  });

  contents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    const ABORTED = -3;
    if (!isMainFrame || code === ABORTED || url.startsWith('file:')) return;
    contents.loadFile(path.join(__dirname, 'chrome', 'offline.html'), {
      query: { url, reason: description },
    });
  });

  contents.on('enter-html-full-screen', () => {
    htmlFullscreen = true;
    win.setFullScreen(true);
    layout();
  });
  contents.on('leave-html-full-screen', () => {
    htmlFullscreen = false;
    win.setFullScreen(false);
    layout();
  });

  for (const event of [
    'did-start-loading',
    'did-stop-loading',
    'did-navigate',
    'did-navigate-in-page',
    'page-title-updated',
  ]) {
    contents.on(event, pushState);
  }
}

function createSiteSession() {
  const siteSession = session.fromPartition('persist:cinejoy');
  // Present as plain Chrome so embedded players do not treat the app as a bot.
  siteSession.setUserAgent(
    siteSession.getUserAgent().replace(/\s(Electron|cinejoy-desktop|CinejoyDesktop)\/\S+/gi, ''),
  );
  // Ad networks ask for notifications; a video site only needs fullscreen.
  siteSession.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(permission === 'fullscreen');
  });
  return siteSession;
}

async function createWindow() {
  const siteSession = createSiteSession();
  const blockerReady = loadBlocker().then((loaded) => {
    blocker = loaded;
    if (blocker) {
      blocker.on('request-blocked', countBlocked);
      blocker.on('request-redirected', countBlocked);
      applyShield(siteSession);
    }
    pushState();
  });

  win = new BaseWindow({
    width: 1280,
    height: 800,
    ...(settings.bounds || {}),
    minWidth: 720,
    minHeight: 480,
    title: 'Cinejoy',
    backgroundColor: BACKGROUND,
    ...(IS_MAC
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 15 } }
      : {
          titleBarStyle: 'hidden',
          titleBarOverlay: { color: BACKGROUND, symbolColor: '#e8ece9', height: BAR_HEIGHT },
        }),
  });

  chromeView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'chrome', 'preload.js'),
      sandbox: true,
      contextIsolation: true,
    },
  });
  siteView = new WebContentsView({
    webPreferences: { session: siteSession, sandbox: true, contextIsolation: true },
  });
  chromeView.setBackgroundColor(BACKGROUND);
  siteView.setBackgroundColor(BACKGROUND);
  win.contentView.addChildView(siteView);
  win.contentView.addChildView(chromeView);
  layout();

  guardSite(siteView.webContents);

  win.on('resize', layout);
  win.on('enter-full-screen', pushState);
  win.on('leave-full-screen', pushState);
  win.on('close', () => {
    if (!win.isFullScreen()) settings.bounds = win.getBounds();
    saveSettings();
  });
  win.on('closed', () => {
    chromeView.webContents.close();
    siteView.webContents.close();
    win = chromeView = siteView = null;
  });

  chromeView.webContents.loadFile(path.join(__dirname, 'chrome', 'index.html'));

  // Wait briefly for the filter engine so the first page load is already clean.
  await Promise.race([blockerReady, new Promise((resolve) => setTimeout(resolve, 4000))]);
  if (win) siteView.webContents.loadURL(HOME);
}

// ---------------------------------------------------------------- menu

function buildMenu() {
  const item = (label, accelerator, action) => ({ label, accelerator, click: () => runAction(action) });
  const template = [
    ...(IS_MAC ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        item('Reload', 'CmdOrCtrl+R', 'reload'),
        { type: 'separator' },
        { label: 'Actual Size', accelerator: 'CmdOrCtrl+0', click: () => siteView?.webContents.setZoomLevel(0) },
        {
          label: 'Zoom In',
          accelerator: 'CmdOrCtrl+Plus',
          click: () => siteView?.webContents.setZoomLevel(siteView.webContents.getZoomLevel() + 0.5),
        },
        {
          label: 'Zoom Out',
          accelerator: 'CmdOrCtrl+-',
          click: () => siteView?.webContents.setZoomLevel(siteView.webContents.getZoomLevel() - 0.5),
        },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        {
          label: 'Developer Tools',
          accelerator: IS_MAC ? 'Alt+Cmd+I' : 'Ctrl+Shift+I',
          click: () => siteView?.webContents.openDevTools({ mode: 'detach' }),
        },
      ],
    },
    {
      label: 'Go',
      submenu: [
        item('Back', IS_MAC ? 'Cmd+[' : 'Alt+Left', 'back'),
        item('Forward', IS_MAC ? 'Cmd+]' : 'Alt+Right', 'forward'),
        item('Home', 'CmdOrCtrl+Shift+H', 'home'),
      ],
    },
    {
      label: 'Shield',
      submenu: [item('Toggle Ad Block', 'CmdOrCtrl+Shift+B', 'toggle-shield')],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------- app

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  ipcMain.on('chrome:action', (event, action) => {
    if (chromeView && event.sender === chromeView.webContents) runAction(action);
  });
  ipcMain.on('chrome:ready', (event) => {
    if (chromeView && event.sender === chromeView.webContents) pushState();
  });

  app.whenReady().then(() => {
    loadSettings();
    buildMenu();
    createWindow();
    app.on('activate', () => {
      if (!win) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (!IS_MAC) app.quit();
  });
}

module.exports = { views: () => ({ chromeView, siteView }), state: () => currentState() };
