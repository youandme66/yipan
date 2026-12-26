const { app, BrowserWindow, net, powerMonitor } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "yipan-test-"));
app.setPath("userData", profile);
app.setAppPath(path.resolve(__dirname, ".."));
let instant = "2026-12-24T14:36:03";
const real = process.argv.includes("--live");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let calls = 0;
if (!real) {
  Date.now = () => Date.parse(instant + "+08:00");
  net.fetch = async (url) => {
    if (url.includes("cninfo")) return new Response('{"stockList":[]}');
    calls++;
    return new Response(
      url
        .split("q=")[1]
        .split(",")
        .map((key) => {
          const row = Array(49).fill("0");
          row[0] = "v_" + key + '="1';
          row[2] = key.slice(2);
          row[3] = row[5] = instant.includes("25T") ? "11" : "10";
          row[6] = "100";
          row[30] = instant.replace(/\D/g, "");
          return row.join("~") + ";";
        })
        .join("\n"),
    );
  };
}
const timer = setTimeout(() => app.exit(2), 55000);
app.on("browser-window-created", (_, win) => {
  win.on("ready-to-show", () => win.hide());
  const c = win.webContents;
  c.on("console-message", (data) => {
    console.log(data.message);
  });
  c.on("did-finish-load", async () => {
    try {
      const run = (script) =>
        c.executeJavaScript(script).catch((err) => {
          console.error(script);
          throw err;
        });
      await wait(500);
      console.log(await run("document.body.innerText.slice(0,150)"));
      assert(await run("!!document.querySelector('#search')"));
      if (real) {
        for (let n = 0; n < 46; n++) {
          await wait(1000);
          if (await run("window.yipan.directory().then(x=>!!x)")) break;
        }
        console.log(
          "directory",
          await run("window.yipan.directory().then(x=>x?.rows.length)"),
        );
        return;
      }
      const click = (action) =>
        run(`document.querySelector('[data-do="${action}"]').click()`);
      const go = (v) =>
        run(`document.querySelector('[data-go="${v}"]').click()`);
      const buy = async (stock, action) => {
        await run(
          `(()=>{let el=document.querySelector('#search');el.value='${stock}';el.dispatchEvent(new Event('input'))})()`,
        );
        await click(action);
        await wait(120);
      };
      const read = () => run("window.yipan.read()");
      await buy("000001", "reserve");
      assert.equal(calls, 0);
      await go("groups");
      await click("new");
      await run("document.querySelector('#title').value='尾盘观察'");
      await click("groupok");
      await buy("浦发银行", "buy");
      assert.equal((await read()).trades[0].g, 1);
      assert.equal((await read()).trades[0].by, 10);
      await go("today");
      for (const code of [
        "600519",
        "300750",
        "000858",
        "002594",
        "601318",
        "600036",
        "601899",
        "600030",
        "000725",
        "000333",
      ])
        await buy(code, "reserve");
      for (const [w, h] of [
        [1366, 768],
        [1440, 900],
      ]) {
        c.enableDeviceEmulation({
          screenPosition: "desktop",
          screenSize: { width: w, height: h },
          viewSize: { width: w, height: h },
          deviceScaleFactor: 1,
          scale: 1,
        });
        await wait(250);
        const metrics = await run(
          `(()=>{let top=document.querySelector('.th').getBoundingClientRect().top,limit=document.querySelector('.listbox').getBoundingClientRect().bottom;return [innerWidth,innerHeight,top,[...document.querySelectorAll('.gridrow.data')].filter(e=>e.getBoundingClientRect().bottom<=Math.min(limit,innerHeight)).length,document.documentElement.scrollWidth]})()`,
        );
        console.log(metrics);
        assert.equal(metrics[0],w)
        assert.equal(metrics[1],h)
        assert(
          metrics[2] <= 220 && metrics[3] >= 8 && metrics[4] === metrics[0],
        );
      }
      win.close();
      assert(!win.isDestroyed() && !win.isVisible());
      for (const tick of [
        "24T14:50",
        "24T14:53",
        "24T15:00",
        "25T09:25",
        "25T10:00",
        "25T10:01",
      ]) {
        instant = "2026-12-" + tick + ":03";
        powerMonitor.emit("resume");
        await wait(160);
      }
      const { trades } = await read();
      assert(trades.every((t) => t.status === "sold" && t.out === 11));
      assert.deepEqual(
        trades.at(-1).points.map((p) => p.time),
        ["14:50", "14:53", "15:00", "09:25", "10:00"],
      );
      console.log("Tray and orders OK", calls);
      await go("review");
      await go("groups");
      await click("group:1");
      await click("compare");
      await click("dismiss");
      await go("settings");
      console.log("Review, strategy comparison and settings OK");
    } catch (e) {
      console.error(e);
      process.exitCode = 1;
    } finally {
      clearTimeout(timer);
      app.exit(process.exitCode || 0);
    }
  });
});
require("../out/main/index.js");
