import { contextBridge, ipcRenderer } from "electron";
contextBridge.exposeInMainWorld("yipan", {
  read: () => ipcRenderer.sendSync("book:read"),
  save: (payload: string, version: number) =>
    ipcRenderer.sendSync("book:save", payload, version),
  directory: () => ipcRenderer.invoke("market:directory"),
  refresh: () => ipcRenderer.send("market:refresh"),
  subscribe: (fn: () => void) => ipcRenderer.on("book:update", () => fn()),
});
