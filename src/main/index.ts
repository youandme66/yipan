import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  Tray,
  powerMonitor,
  net,
} from "electron";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  fresh,
  clock,
  apply,
  due,
  expire,
  parseQuotes,
  symbol,
  codeOK,
  validate,
} from "../market.mjs";

const title = "一键工坊·翌盘";
let win: BrowserWindow,
  tray: Tray,
  quitting = false;
const show = () => {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
};
function start() {
  const sql = new DatabaseSync(join(app.getPath("userData"), "yipan.sqlite"));
  sql.exec(
    "CREATE TABLE IF NOT EXISTS local_data (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  );
  const read = (key: string) => {
    const row = sql
      .prepare("SELECT value FROM local_data WHERE key=?")
      .get(key);
    return row ? JSON.parse(String(row.value)) : null;
  };
  const write = (key: string, value: unknown) =>
    sql
      .prepare("INSERT OR REPLACE INTO local_data VALUES (?,?)")
      .run(key, JSON.stringify(value));
  let book = read("book") ?? fresh(),
    version = 0,
    running = false;
  const notify = () => {
    if (win && !win.isDestroyed()) win.webContents.send("book:update");
  };
  const commit = (next) => {
    write("book", next);
    book = next;
    version++;
  };
  const icon = join(app.getAppPath(), "resources/icon.png");
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    title,
    width: 1440,
    height: 900,
    minWidth: 820,
    minHeight: 600,
    icon,
    backgroundColor: "#e4edfc",
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("will-attach-webview", (e) => e.preventDefault());
  win.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on("show", notify);
  tray = new Tray(icon);
  tray.setToolTip(title + " · 双击打开");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "打开翌盘", click: show },
      { type: "separator" },
      { label: "完全退出", click: () => app.quit() },
    ]),
  );
  tray.on("click", show);
  tray.on("double-click", show);
  win.on("session-end", () => {
    quitting = true;
  });
  const allowed = (e) =>
    e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame;
  ipcMain.on("book:read", (e) => {
    e.returnValue = allowed(e) ? { ...book, ...clock(), version } : null;
  });
  ipcMain.on("book:save", (e, raw, rev) => {
    let saved: number | false = false;
    try {
      if (allowed(e) && rev === version) {
        const data = JSON.parse(raw);
        if (validate(data)) {
          commit(data);
          saved = version;
          setImmediate(tick);
        }
      }
    } catch (err) {
      console.error(err);
    }
    e.returnValue = saved;
  });
  const get = async (url: string) => {
    const response = await net.fetch(url, {
      signal: AbortSignal.timeout(url.includes("cninfo") ? 45000 : 9000),
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) throw new Error("行情请求失败 " + response.status);
    return response;
  };
  let loading = false;
  async function directory() {
    if (loading) return;
    loading = true;
    try {
      const result = (await (
        await get("https://www.cninfo.com.cn/new/data/szse_stock.json")
      ).json()) as { stockList: { code: string; zwjc: string }[] };
      const rows = result.stockList
        .filter((s) => codeOK(s.code) && s.zwjc)
        .map((s) => ({ code: s.code, name: s.zwjc }));
      if (rows.length > 1000) {
        write("directory", { date: clock().d, rows });
        notify();
      }
    } catch (err) {
      console.warn(err);
    } finally {
      loading = false;
    }
  }
  ipcMain.handle("market:directory", (e) =>
    allowed(e) ? read("directory") : null,
  );
  ipcMain.on("market:refresh", (e) => {
    if (allowed(e)) void directory();
  });
  let previous = "",
    retries = 0;
  async function tick() {
    if (running || quitting) return;
    running = true;
    try {
      const now = clock(),
        key = now.d + now.t,
        changed = key !== previous;
      if (changed) {
        if (
          previous.slice(0, 8) !== String(now.d) &&
          read("directory")?.date !== now.d
        )
          void directory();
        retries = 0;
        previous = key;
      }
      const active = book.trades.filter((t) =>
        ["wait", "hold"].includes(t.status),
      );
      const updates = structuredClone(active);
      for (const t of updates) expire(t, now);
      const codes = [
        ...new Set<string>(updates.filter((t) => due(t, now)).map((t) => t.i)),
      ];
      if (codes.length) {
        const rev = version;
        const quotes = new Map();
        for (let i = 0; i < codes.length; i += 50) {
          try {
            const res = await get(
              "https://qt.gtimg.cn/q=" +
                codes
                  .slice(i, i + 50)
                  .map(symbol)
                  .join(","),
            );
            const text = new TextDecoder("gbk").decode(await res.arrayBuffer());
            for (const [k, v] of parseQuotes(text)) quotes.set(k, v);
          } catch (err) {
            console.warn(err);
          }
        }
        if (quitting) return;
        if (rev !== version || clock().t !== now.t) {
          setImmediate(tick);
          return;
        }
        for (const t of updates) apply(t, quotes.get(t.i), now);
        if (updates.some((t) => due(t, now)) && retries++ < 2)
          setTimeout(tick, 8000);
      }
      if (JSON.stringify(active) !== JSON.stringify(updates)) {
        const map = new Map<number, unknown>(updates.map((t) => [t.id, t]));
        commit({ ...book, trades: book.trades.map((t) => map.get(t.id) ?? t) });
        notify();
      } else if (changed) notify();
    } catch (err) {
      console.error(err);
    } finally {
      running = false;
    }
  }
  function schedule() {
    setTimeout(
      () => {
        void tick();
        schedule();
      },
      60100 - (Date.now() % 60000),
    );
  }
  powerMonitor.on("resume", () => void tick());
  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("activate", show);
  app.on("second-instance", show);
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL)
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void win.loadFile(join(__dirname, "../renderer/index.html"));
  void tick();
  schedule();
}
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start);
