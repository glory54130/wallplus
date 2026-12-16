const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("wallplusOverlay", {
  setInteractive: (interactive) => {
    ipcRenderer.send("overlay:set-interactive", Boolean(interactive));
  },
  openLauncher: () => {
    ipcRenderer.send("overlay:open-launcher");
  },
  quit: () => {
    ipcRenderer.send("overlay:quit");
  },
  startOverlay: (wallId, baseUrl) => {
    ipcRenderer.send("overlay:start", { wallId, baseUrl });
  },
});
