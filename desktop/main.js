// Kitted in its own window. The page is the live site, so it updates itself with every deploy; this
// app only adds what a browser can't: a real window, and its own auto-updates (electron-updater
// reads releases from TallTeezSteez/kitted).
const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('node:fs');
const path = require('node:path');

const SITE = 'https://kitted-xi.vercel.app/';
const ORIGIN = new URL(SITE).origin;
// Stays in the window if sign-in ever redirects through Supabase.
const IN_APP_ORIGINS = new Set([ORIGIN, 'https://sruhcwplmimzmfzmtbvw.supabase.co']);
const OPEN_OUTSIDE = new Set(['http:', 'https:', 'mailto:', 'tel:']);

const OFFLINE_FILE = path.join(__dirname, 'offline.html');
const OFFLINE_URL = require('node:url').pathToFileURL(OFFLINE_FILE).href;

const WEEK = 7 * 24 * 60 * 60 * 1000;
const CHECK_TIMER = 6 * 60 * 60 * 1000;

let win = null;
let status = { state: 'none' };
let settings = { autoUpdate: true, lastAutoCheck: 0, transparency: 0 };
// Window transparency (copied from Updraft): Mocha only, 0 to TRANSPARENCY_MAX percent.
const TRANSPARENCY_MAX = 40;
const MANTLE = '#181825'; // Mocha's page color
let pageTheme = 'mocha';  // what the page last told us is active
// Solid page colors for the window behind the page while it's not see-through (no white flash).
const SOLID = { mocha: MANTLE, dark: '#12150E', light: '#EFEBE0' };

function isInApp(url) {
  try {
    return IN_APP_ORIGINS.has(new URL(url).origin);
  } catch {
    return false;
  }
}

function openOutside(url) {
  try {
    if (OPEN_OUTSIDE.has(new URL(url).protocol)) shell.openExternal(url);
  } catch {}
}

// Only the site itself (or our own offline page) may talk to the main process.
function trusted(event) {
  try {
    const url = (event.senderFrame && event.senderFrame.url) || '';
    return url === OFFLINE_URL || new URL(url).origin === ORIGIN;
  } catch {
    return false;
  }
}

// ── device settings (a small JSON file in userData) ─────────────────────────
const settingsFile = () => path.join(app.getPath('userData'), 'desktop-settings.json');

function clampTransparency(n) {
  return Number.isFinite(n) ? Math.max(0, Math.min(TRANSPARENCY_MAX, Math.round(n))) : 0;
}

function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    if (typeof raw.autoUpdate === 'boolean') settings.autoUpdate = raw.autoUpdate;
    if (typeof raw.lastAutoCheck === 'number') settings.lastAutoCheck = raw.lastAutoCheck;
    if (typeof raw.transparency === 'number') settings.transparency = clampTransparency(raw.transparency);
  } catch {}
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsFile(), JSON.stringify(settings));
  } catch (e) {
    console.error('Could not save desktop settings:', e && e.message);
  }
}

// ── window transparency (same rules as Updraft's glassFor / glassOn / macVibrancy) ──
function glassFor(percent, theme) {
  return theme === 'mocha' && percent > 0 ? { material: 'acrylic', transparent: true } : { material: 'none', transparent: false };
}
// A Mac has no backgroundMaterial: it uses vibrancy instead.
function glassOn(platform, percent, theme) {
  const glass = glassFor(percent, theme);
  return platform === 'darwin' ? { material: 'none', transparent: glass.transparent } : glass;
}
function macVibrancy(transparent) {
  return transparent ? 'under-window' : null;
}

function applyGlass() {
  if (!win || win.isDestroyed()) return;
  const glass = glassOn(process.platform, settings.transparency, pageTheme);
  try {
    if (process.platform === 'darwin') win.setVibrancy(macVibrancy(glass.transparent));
    else win.setBackgroundMaterial(glass.material);
  } catch (err) {
    console.warn('Transparency unavailable:', err && err.message);
  }
  win.setBackgroundColor(glass.transparent ? '#00000000' : SOLID[pageTheme] || MANTLE);
}

// ── updates ─────────────────────────────────────────────────────────────────
function setStatus(next) {
  status = next;
  if (win && !win.isDestroyed()) win.webContents.send('update-status', status);
}

function shortMessage(err) {
  const msg = String((err && err.message) || err || '');
  if (/net::|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|EAI_AGAIN|offline/i.test(msg)) return "Couldn't reach the update server. Check your internet and try again.";
  if (/404|No published versions|latest\.yml/i.test(msg)) return 'No updates are published yet.';
  return "Couldn't check for updates. Try again later.";
}

function setupUpdater() {
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.autoDownload = settings.autoUpdate;
  autoUpdater.on('checking-for-update', () => setStatus({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => setStatus({ state: 'none' }));
  autoUpdater.on('update-available', (info) => setStatus({ state: 'available', version: info && info.version }));
  autoUpdater.on('download-progress', (p) => setStatus({ state: 'downloading', percent: Math.round((p && p.percent) || 0) }));
  autoUpdater.on('update-downloaded', (info) => setStatus({ state: 'ready', version: info && info.version }));
  autoUpdater.on('error', (err) => {
    console.error('Updater error:', err && err.message);
    setStatus({ state: 'error', message: shortMessage(err) });
  });
}

async function checkNow({ manual }) {
  if (!app.isPackaged) {
    setStatus({ state: 'dev' });
    return;
  }
  // Don't start over once an update is already downloaded.
  if (status.state === 'ready' || status.state === 'downloading') return;
  try {
    if (!manual) {
      settings.lastAutoCheck = Date.now();
      saveSettings();
    }
    autoUpdater.autoDownload = manual ? false : settings.autoUpdate;
    const result = await autoUpdater.checkForUpdates();
    const found = result && result.isUpdateAvailable;
    // Manual checks always download what they find, whatever the setting says.
    if (found && manual) await autoUpdater.downloadUpdate();
  } catch (err) {
    console.error('Update check failed:', err && err.message);
    setStatus({ state: 'error', message: shortMessage(err) });
  } finally {
    autoUpdater.autoDownload = settings.autoUpdate;
  }
}

function startAutoChecks() {
  if (!app.isPackaged) return;
  if (settings.autoUpdate) void checkNow({ manual: false });
  setInterval(() => {
    if (settings.autoUpdate && Date.now() - settings.lastAutoCheck >= WEEK) void checkNow({ manual: false });
  }, CHECK_TIMER);
}

ipcMain.on('app-version', (event) => {
  event.returnValue = trusted(event) ? app.getVersion() : '';
});
ipcMain.handle('auto-update:get', (e) => (trusted(e) ? settings.autoUpdate : undefined));
ipcMain.handle('auto-update:set', (e, on) => {
  if (!trusted(e)) return;
  settings.autoUpdate = !!on;
  saveSettings();
  if (app.isPackaged) autoUpdater.autoDownload = settings.autoUpdate;
});
ipcMain.handle('update:check', (e) => (trusted(e) ? checkNow({ manual: true }) : undefined));
ipcMain.handle('update:status', (e) => (trusted(e) ? status : undefined));
ipcMain.handle('update:restart', (e) => {
  if (!trusted(e)) return;
  if (!app.isPackaged || status.state !== 'ready') return;
  try {
    autoUpdater.quitAndInstall();
  } catch (e) {
    console.error('Restart to update failed:', e && e.message);
  }
});
ipcMain.handle('transparency:get', (e) => (trusted(e) ? settings.transparency : undefined));
ipcMain.handle('transparency:set', (e, percent) => {
  if (!trusted(e)) return;
  settings.transparency = clampTransparency(percent);
  saveSettings();
  applyGlass();
});
ipcMain.handle('glass:theme', (e, theme) => {
  if (!trusted(e)) return;
  pageTheme = theme === 'mocha' || theme === 'dark' || theme === 'light' ? theme : 'mocha';
  applyGlass();
});
ipcMain.handle('retry', (e) => {
  if (!trusted(e)) return;
  if (win) win.loadURL(SITE);
});

// ── window ──────────────────────────────────────────────────────────────────
function createWindow() {
  const glass = glassOn(process.platform, settings.transparency, pageTheme);
  win = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 380,
    minHeight: 600,
    title: 'Kitted',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    // Mocha's page color (or fully clear when see-through), so there's no white flash. Created with a
    // backgroundMaterial so it can switch at runtime, like Tagged's and Updraft's windows.
    backgroundColor: glass.transparent ? '#00000000' : SOLID[pageTheme],
    backgroundMaterial: glass.material,
    ...(process.platform === 'darwin' ? { vibrancy: macVibrancy(glass.transparent), visualEffectState: 'active' } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.setMenu(null);
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} KittedDesktop/${app.getVersion()}`);
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInApp(url)) win.loadURL(url);
    else openOutside(url);
    return { action: 'deny' };
  });
  const guardNavigation = (event, url) => {
    if (isInApp(url)) return;
    event.preventDefault();
    openOutside(url);
  };
  win.webContents.on('will-navigate', guardNavigation);
  win.webContents.on('will-redirect', guardNavigation);
  win.webContents.on('did-fail-load', (_e, code, _desc, _url, isMain) => {
    if (isMain && code !== -3) win.loadFile(OFFLINE_FILE);
  });
  win.on('closed', () => (win = null));
  win.loadURL(SITE);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    loadSettings();
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback, details) => {
      const fromSite = (details.requestingUrl || '').startsWith(`${ORIGIN}/`);
      callback(fromSite && permission === 'clipboard-sanitized-write');
    });
    session.defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin) =>
      requestingOrigin === ORIGIN && permission === 'clipboard-sanitized-write');
    if (app.isPackaged) setupUpdater();
    else status = { state: 'dev' };
    createWindow();
    startAutoChecks();
    app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
  });
  app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
}
