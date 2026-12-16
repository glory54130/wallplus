const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } = require("electron");
const path = require("path");

const DEFAULT_BASE_URL = "https://wallplus.vercel.app";

let launcherWin = null;
let overlayWin = null;
let tray = null;
let keepOnTopTimer = null;
let currentWallId = "";
let currentBaseUrl = DEFAULT_BASE_URL;

// Single-instance guard
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (launcherWin && !launcherWin.isDestroyed()) {
      launcherWin.show();
      launcherWin.focus();
    } else {
      createLauncherWindow();
    }
  });
}

function getIconPath() {
  return path.join(__dirname, "icon.ico");
}

function createTray() {
  if (tray) return;
  const icon = nativeImage.createFromPath(getIconPath());
  tray = new Tray(icon);
  tray.setToolTip("Wallplus 透明彈幕小幫手");
  updateTrayMenu();
  tray.on("double-click", () => {
    createLauncherWindow();
  });
}

function updateTrayMenu() {
  if (!tray) return;
  const hasOverlay = Boolean(overlayWin && !overlayWin.isDestroyed());
  const isVisible = hasOverlay && overlayWin.isVisible();

  const menu = Menu.buildFromTemplate([
    {
      label: currentWallId
        ? `目前課堂：${currentWallId}`
        : "Wallplus 透明彈幕小幫手",
      enabled: false,
    },
    { type: "separator" },
    {
      label: "切換課堂代碼...",
      click: () => createLauncherWindow(),
    },
    ...(hasOverlay
      ? [
          {
            label: isVisible ? "暫時隱藏透明覆蓋層" : "顯示透明覆蓋層",
            click: () => {
              if (!overlayWin || overlayWin.isDestroyed()) return;
              if (overlayWin.isVisible()) {
                overlayWin.hide();
              } else {
                overlayWin.showInactive();
                overlayWin.setAlwaysOnTop(true, "screen-saver");
              }
              updateTrayMenu();
            },
          },
          {
            label: "重新連線彈幕",
            click: () => {
              if (overlayWin && !overlayWin.isDestroyed()) {
                overlayWin.reload();
              }
            },
          },
        ]
      : []),
    { type: "separator" },
    {
      label: "關閉 Wallplus 透明彈幕小幫手",
      click: () => {
        app.isQuiting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function createLauncherWindow() {
  if (launcherWin && !launcherWin.isDestroyed()) {
    launcherWin.show();
    launcherWin.focus();
    return;
  }

  launcherWin = new BrowserWindow({
    width: 440,
    height: 410,
    resizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    icon: getIconPath(),
    title: "Wallplus 透明彈幕小幫手",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  launcherWin.loadFile(path.join(__dirname, "launcher.html"));
  launcherWin.on("closed", () => {
    launcherWin = null;
    if (!overlayWin || overlayWin.isDestroyed()) {
      app.quit();
    }
  });
}

function createOverlayWindow(wallId, baseUrl) {
  currentWallId = wallId;
  currentBaseUrl = (baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");

  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.close();
    overlayWin = null;
  }

  const display = screen.getPrimaryDisplay();
  const { x, y, width, height } = display.bounds;

  overlayWin = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    backgroundColor: "#00000000",
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Stay above PowerPoint F5 Full-Screen Slideshow & remain click-through by default
  overlayWin.setAlwaysOnTop(true, "screen-saver", 1);
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.setIgnoreMouseEvents(true, { forward: true });

  const targetUrl = `${currentBaseUrl}/wall/${encodeURIComponent(wallId)}/overlay`;
  overlayWin.loadURL(targetUrl);

  // Periodically re-assert top z-order so entering PowerPoint F5 never hides the overlay
  if (keepOnTopTimer) clearInterval(keepOnTopTimer);
  keepOnTopTimer = setInterval(() => {
    if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) {
      overlayWin.setAlwaysOnTop(true, "screen-saver", 1);
    }
  }, 2500);

  overlayWin.on("closed", () => {
    if (keepOnTopTimer) {
      clearInterval(keepOnTopTimer);
      keepOnTopTimer = null;
    }
    overlayWin = null;
    updateTrayMenu();
  });

  if (launcherWin && !launcherWin.isDestroyed()) {
    launcherWin.hide();
  }

  updateTrayMenu();
}

ipcMain.on("overlay:start", (_event, payload) => {
  const wallId = String(payload?.wallId || "").trim();
  const baseUrl = String(payload?.baseUrl || DEFAULT_BASE_URL).trim();
  if (!wallId) return;
  createOverlayWindow(wallId, baseUrl);
});

ipcMain.on("overlay:set-interactive", (_event, interactive) => {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  if (interactive) {
    overlayWin.setIgnoreMouseEvents(false);
  } else {
    overlayWin.setIgnoreMouseEvents(true, { forward: true });
  }
});

ipcMain.on("overlay:open-launcher", () => {
  createLauncherWindow();
});

ipcMain.on("overlay:quit", () => {
  app.isQuiting = true;
  app.quit();
});

app.whenReady().then(() => {
  createTray();
  createLauncherWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
