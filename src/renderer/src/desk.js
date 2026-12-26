import shell from "./shell.html?raw";
import {
  mergeBook,
  next,
  shift,
  utc,
  trading,
  tradeOpen,
  sellValid,
  state,
  validate,
} from "../../market.mjs";
export function mountDesk(container) {
  container.innerHTML = shell;
  const bridge = window.yipan;
  let db = bridge.read(),
    directoryDate = null;
  const stocks = {};
  function remember(code, name) {
    stocks[code] = { code, name, ex: code[0] === "6" ? "沪" : "深", i: code };
  }
  for (const [code, name] of [
    ["300750", "宁德时代"],
    ["600519", "贵州茅台"],
    ["002594", "比亚迪"],
    ["601318", "中国平安"],
    ["300308", "中际旭创"],
    ["600036", "招商银行"],
    ["000858", "五粮液"],
    ["000333", "美的集团"],
    ["601899", "紫金矿业"],
    ["600030", "中信证券"],
    ["000725", "京东方Ａ"],
    ["688981", "中芯国际"],
    ["000001", "平安银行"],
    ["600000", "浦发银行"],
    ["300059", "东方财富"],
    ["600276", "恒瑞医药"],
    ["002475", "立讯精密"],
    ["600900", "长江电力"],
    ["603259", "药明康德"],
    ["002415", "海康威视"],
    ["601888", "中国中免"],
    ["000002", "万科Ａ"],
    ["601398", "工商银行"],
    ["600050", "中国联通"],
    ["601857", "中国石油"],
    ["000063", "中兴通讯"],
    ["600887", "伊利股份"],
    ["688256", "寒武纪"],
    ["600104", "上汽集团"],
    ["000651", "格力电器"],
    ["002714", "牧原股份"],
    ["300124", "汇川技术"],
    ["002230", "科大讯飞"],
    ["601288", "农业银行"],
    ["601988", "中国银行"],
    ["600809", "山西汾酒"],
    ["600111", "北方稀土"],
    ["300033", "同花顺"],
    ["600585", "海螺水泥"],
    ["000977", "浪潮信息"],
    ["688041", "海光信息"],
    ["600570", "恒生电子"],
    ["601127", "赛力斯"],
    ["000100", "TCL科技"],
    ["300274", "阳光电源"],
    ["300502", "新易盛"],
    ["600893", "航发动力"],
    ["600031", "三一重工"],
    ["300015", "爱尔眼科"],
    ["601166", "兴业银行"],
    ["601600", "中国铝业"],
    ["601919", "中远海控"],
    ["600309", "万华化学"],
    ["600690", "海尔智家"],
    ["600028", "中国石化"],
  ])
    remember(code, name);
  function syncNames() {
    for (const t of db.trades) if (!stocks[t.i]) remember(t.i, t.name);
  }
  syncNames();
  async function directory() {
    const data = await bridge.directory();
    if (data && data.date !== directoryDate) {
      for (const { code, name } of data.rows) remember(code, name);
      directoryDate = data.date;
      if (view === "settings" && !document.activeElement.matches("input"))
        render();
    }
  }

  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest(".glass,.nav,.circle.lens,.btn.primary");
    if (!el || e.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--lx", e.clientX - rect.left + "px");
    el.style.setProperty("--ly", e.clientY - rect.top + "px");
  });
  const $ = (s) => document.querySelector(s),
    $$ = (s) => Array.from(document.querySelectorAll(s)),
    app = $("#app"),
    modal = $("#modal");
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (v) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[v],
    );
  const ic = (n, s = 17) =>
    `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" fill="none"><use href="#i${n}"/></svg>`;
  const btn = (id, txt, cls = "btn", label = "") =>
    `<button class="${cls}" data-do="${id}" ${label ? `aria-label="${esc(label)}" title="${esc(label)}"` : ""}>${txt}</button>`;
  const circle = (id, icon, label, cls = "") =>
    btn(id, ic(icon), "circle " + cls, label);

  const money = (x) => (x == null ? "—" : Number(x).toFixed(2)),
    pct = (x) => (x == null ? "—" : (x > 0 ? "+" : "") + x.toFixed(2) + "%"),
    color = (x) => (x > 0 ? "pos" : x < 0 ? "neg" : ""),
    avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const pad = (n) => String(n).padStart(2, "0"),
    mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)),
    hm = (m) => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  const date = (d) => (Math.floor(d / 100) % 100) + "月" + (d % 100) + "日",
    short = (d) => pad(Math.floor(d / 100) % 100) + "/" + pad(d % 100),
    week = (d) => "日一二三四五六"[new Date(utc(d)).getUTCDay()];
  const market = () =>
    !trading(db.d)
      ? "休市"
      : tradeOpen(db.t)
        ? "交易中"
        : db.t >= "15:00"
          ? "已收盘"
          : db.t > "11:30" && db.t < "13:00"
            ? "午休"
            : "非连续竞价";
  let view = "today",
    gid = 0,
    filter = -1,
    status = "all",
    selected = 1,
    sort = 0,
    range = 7,
    dayFilter = 0,
    axis = "buy",
    query = "",
    matches = [],
    cursor = -1,
    tbuy = db.buy,
    tsell = db.sell,
    seq = 0,
    toastTimer;
  function save() {
    const v = bridge.save(JSON.stringify(db), db.version);
    if (!v) {
      db = bridge.read();
      render();
      toast("数据已更新或保存失败，请检查后再试");
      return false;
    }
    db.version = v;
    return true;
  }
  function toast(s) {
    clearTimeout(toastTimer);
    $("#toast").textContent = s;
    $("#toast").hidden = false;
    toastTimer = setTimeout(() => ($("#toast").hidden = true), 2900);
  }
  const group = (g) => db.groups.find((x) => x.id === g),
    gname = (g) => esc(group(g)?.name || "无策略"),
    find = (id) => db.trades.find((t) => t.id == id);
  const labels = {
    all: "全部",
    hold: "持有中",
    wait: "待买入",
    sold: "已卖出",
    gap: "缺卖价",
    miss: "未成交",
  };
  const chip = (t) =>
    `<span class="chip ${state(t)}"><i class="dot"></i>${labels[state(t)]}</span>`;

  function price(t, d, h) {
    return t.points.find((p) => p.d === d && p.time === h)?.v;
  }
  function value(t) {
    return t.status === "gap" ? null : t.points.at(-1)?.v;
  }
  function ret(t, v = value(t)) {
    return v == null
      ? null
      : ((Math.round(v * 100) - Math.round(t.by * 100)) * 10000 -
          Math.round(t.by * 100) * Math.round(t.fee * 100)) /
          (Math.round(t.by * 100) * 100);
  }
  function stat(list) {
    let done = list.filter((t) => state(t) === "sold"),
      rs = done.map((t) => ret(t)),
      w = rs.filter((v) => v > 0).length;
    return {
      w,
      n: rs.length,
      mean: avg(rs),
      win: rs.length ? +((100 * w) / rs.length).toFixed(1) + "%" : "—",
      loss: rs.length ? Math.min(0, ...rs) : null,
      pending: list.filter((t) => state(t) === "hold").length,
    };
  }
  function series(t) {
    return t.points.map((p, i) => ({
      ...p,
      r: ret(t, p.v),
      gap:
        i > 0 &&
        (p.d !== t.points[i - 1].d ||
          mins(p.time) !== mins(t.points[i - 1].time) + 1),
    }));
  }
  function spark(vals, clr) {
    if (!vals.length) return '<span class="muted">—</span>';
    const id = "f" + seq++,
      min = Math.min(...vals),
      diff = Math.max(0.01, Math.max(...vals) - min),
      points = vals.map(
        (v, i) =>
          `${((i / Math.max(1, vals.length - 1)) * 100).toFixed(2)},${(24 - ((v - min) / diff) * 20).toFixed(2)}`,
      );
    const path = "M" + points.join(" L");
    return `<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" style="color:${clr}"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs><path d="${path} L100,30H0Z" fill="url(#${id})"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const iconUp = (r) =>
    r > 0 ? "var(--up)" : r < 0 ? "var(--down)" : "var(--muted)";
  const statBox = (label, v, cls = "") =>
    `<div class="stat"><small>${label}</small><b class="num ${cls}">${v}</b></div>`;
  const stats = (list) => {
    let a = stat(list);
    return `<div class="stats">${statBox("胜率", a.win, "blue")}${statBox("平均收益", pct(a.mean), color(a.mean))}${statBox("盈利 / 结算", a.w + " / " + a.n)}</div>`;
  };
  const options = (name, items, v, plain = false, icon = "") =>
    `<label class="pick ${plain ? "plain" : ""}">${icon ? ic(icon, 15) : ""}<span class="clip">${esc(items.find((x) => x[0] == v)?.[1])}</span>${ic("ChevronDown", 14)}<select aria-label="${name === "strategy" ? "按策略筛选" : name === "groupSort" ? "策略排序" : "统计范围"}" id="${name}">${items.map(([k, s]) => `<option value="${k}" ${k == v ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>`;
  function chooseGroup(plain = false) {
    return options(
      "strategy",
      [[-1, "全部策略"], ...db.groups.map((g) => [g.id, g.name])],
      filter,
      plain,
      "ListFilter",
    );
  }
  const scope = () =>
    options(
      "range",
      [
        [1, "今天"],
        [7, "近 7 个交易日"],
        [30, "近 30 个交易日"],
        [0, "全部记录"],
      ],
      range,
    );
  const empty = (s, icon = "Inbox") =>
    `<div class="empty">${ic(icon === "Inbox" ? "ReceiptText" : icon, 33)}${s}</div>`;
  const today = () =>
    db.trades.filter(
      (t) =>
        t.d === db.d ||
        t.exit === db.d ||
        state(t) === "hold" ||
        state(t) === "gap",
    );
  function within(t) {
    if (!range) return true;
    let since = db.d;
    for (let n = 1; n < range; n++) since = shift(since, -1);
    return (axis === "sell" ? t.exit : t.d) >= since;
  }
  const chosen = () =>
    db.trades.filter((t) => (filter < 0 || t.g === filter) && within(t));
  function toolbar() {
    const msg = !trading(db.d)
      ? "今天休市，可查看历史交易和策略。"
      : db.t >= "14:57"
        ? "今天的买入时段已结束。"
        : tbuy <= db.t
          ? "预约时间已过，请修改买入时间或立即买入。"
          : !tradeOpen(db.t)
            ? "当前可预约，连续竞价时可立即买入。"
            : "";
    return `<div class="toolbar"><div class="search"><div class="field">${ic("Search", 18)}<input type="search" id="search" placeholder="输入股票代码或名称" aria-label="股票代码或名称" autocomplete="off" spellcheck="false" value="${esc(query)}"><span class="resolved" aria-live="polite"></span><kbd>/</kbd></div><div class="pop" id="matches"></div></div>${btn("time", `${ic("Clock3", 16)}<span class="hint">今日</span>${tbuy}${ic("ChevronDown", 14)}`, "btn entrytime", "设置本次买卖时间")}<div class="buybuttons">${btn("reserve", "预约买入", "btn soft")}${btn("buy", ic("Zap", 15) + "立即买入", "btn primary")}</div></div>${msg ? `<div class="notice">${msg}</div>` : ""}`;
  }
  function tableHead() {
    return `<div class="gridrow th"><div>股票</div><div>策略</div><div>买入价</div><div>现价 / 卖价</div><div>分时走势</div><button class="row" data-do="sort">收益率${ic(sort === 1 ? "ArrowUpRight" : sort === -1 ? "ArrowDownRight" : "ChevronsUpDown", 13)}</button><div>状态</div></div>`;
  }
  function tradeRow(t) {
    let a = stocks[t.i],
      s = state(t),
      r = ret(t),
      vs = series(t),
      v = value(t),
      wait = s === "wait",
      sold = s === "sold";
    let times = wait
      ? t.b + " 买入"
      : sold
        ? t.s + " 已卖"
        : `${db.d === t.d ? "次日" : "今日"} ${t.s}`;
    const data = vs
      .filter(
        (p, i) =>
          i % Math.max(1, Math.ceil(vs.length / 34)) === 0 ||
          i === vs.length - 1,
      )
      .map((p) => p.r);
    return `<button class="gridrow data ${t.id === selected ? "sel" : ""}" data-do="trade:${t.id}" aria-label="${esc(a.name)} ${a.code} ${labels[s]} ${pct(r)}"><span class="ticker"><span class="row"><b class="clip">${esc(a.name)}</b><span class="mobile">${chip(t)}</span></span><small class="desktop">${a.ex} ${a.code}</small><small class="mobile mobile-prices">${wait ? a.code + " · 待买入" : money(t.by) + " → " + money(v)}</small></span><span class="strategyname clip" title="${gname(t.g)}">${gname(t.g)}</span><span class="num timing">${money(wait ? null : t.by)}<small>${t.b}</small></span><span class="num timing">${money(v)}<small>${vs.at(-1)?.time || ""}</small></span><span class="spark">${spark(data, iconUp(r))}</span><span class="num ret ${color(r)}">${pct(r)}<small class="mobile">${times}</small></span><span>${chip(t)}</span></button>`;
  }

  function chart(t) {
    let a = series(t);
    if (t.status === "miss") return empty("买入未成交，不计入胜率");
    if (a.length < 2)
      return empty(
        a.length ? "已记录买入价，等待下一分钟" : "到达预约时间后开始记录分时",
        "ChartLine",
      );
    const w = 455,
      h = 198,
      l = 53,
      r = 440,
      top = 13,
      bottom = 169;
    const max = Math.max(...a.map((p) => p.r), 0),
      min = Math.min(...a.map((p) => p.r), 0);
    const gap = Math.max(0.25, Math.ceil(((max - min) / 4) * 4) / 4),
      lo = Math.floor(min / gap) * gap,
      hi = Math.ceil(max / gap) * gap;
    const col = iconUp(ret(t)),
      y = (v) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top),
      x = (i) => l + ((r - l) * i) / (a.length - 1);
    let lines = "",
      labels = "",
      path = "",
      points = [],
      dots = "",
      chunks = [];
    for (let v = lo; v <= hi + 0.001; v += gap) {
      lines += `<text x="0" y="${y(v) + 4}">${v > 0 ? "+" : ""}${v.toFixed(2)}%</text><path d="M${l} ${y(v)}H${r}" class="guide" ${v === 0 ? 'style="stroke:var(--muted)"' : ""}/>`;
    }
    for (let [i, p] of a.entries()) {
      let px = x(i),
        py = y(p.r);
      if (!i || p.gap) chunks.push([]);
      chunks.at(-1).push([px.toFixed(2), py.toFixed(2)]);
      points.push({ px, py, ...p });
      if (i && p.gap)
        lines += `<path stroke="var(--muted)" stroke-dasharray="3 5" opacity=".5" d="M${px} ${top}V${bottom}"/>`;
    }
    let last = points.at(-1);
    let ids = Array.from(
      new Set([
        0,
        ...[1, 2, 3].map((i) => Math.round((i * (a.length - 1)) / 4)),
        a.length - 1,
      ]),
    );
    if (chunks.length > 1) {
      for (let i = 1; i < a.length; i++)
        if (a[i].gap) {
          ids = ids.filter(
            (j) => j === 0 || j === a.length - 1 || Math.abs(x(j) - x(i)) > 66,
          );
          if (x(i) > l + 64 && x(i) < r - 64) ids.push(i);
        }
    }
    for (let i of ids)
      labels += `<text x="${x(i)}" y="193" text-anchor="${i === 0 ? "start" : i === a.length - 1 ? "end" : "middle"}">${a[i].time}</text>`;
    for (let c of chunks) {
      const d = "M" + c.map((p) => p.join(",")).join("L");
      path += `<path d="${d} L${c.at(-1)[0]},${bottom} H${c[0][0]}Z" fill="url(#area)"/><path d="${d}" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/>`;
      dots += `<circle cx="${c[0][0]}" cy="${c[0][1]}" r="3.5" fill="var(--surface)" stroke="${col}" stroke-width="2"/>`;
    }
    return `<div class="plot" data-id="${t.id}"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="持有收益率分时图"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity=".015"/></linearGradient></defs>${lines}${path}${dots}<circle cx="${last.px}" cy="${last.py}" r="8" fill="${col}" opacity=".14"/><circle cx="${last.px}" cy="${last.py}" r="4.3" fill="${col}" stroke="white" stroke-width="1.4"/>${labels}<g id="cross" visibility="hidden"><path d="M0 10V${bottom}" stroke="var(--ink)" stroke-opacity=".48" stroke-dasharray="4 3"/><circle r="4.5" fill="${col}" stroke="white" stroke-width="2"/></g></svg><div class="tip" hidden></div></div>`;
  }
  function scrub(e) {
    const el = e.currentTarget,
      rect = el.getBoundingClientRect(),
      a = series(find(el.dataset.id));
    let i = Math.min(
      a.length - 1,
      Math.max(
        0,
        Math.round(
          ((((e.clientX - rect.left) / rect.width) * 455 - 53) / 387) *
            (a.length - 1),
        ),
      ),
    );
    const p = a[i],
      px = 53 + (387 * i) / (a.length - 1),
      m = Math.max(...a.map((p) => p.r), 0),
      n = Math.min(...a.map((p) => p.r), 0),
      g = Math.max(0.25, Math.ceil(m - n) / 4),
      lo = Math.floor(n / g) * g,
      hi = Math.ceil(m / g) * g;
    const cross = el.querySelector("#cross");
    cross.setAttribute("visibility", "visible");
    cross.setAttribute("transform", `translate(${px} 0)`);
    cross
      .querySelector("circle")
      .setAttribute("cy", 169 - ((p.r - lo) / (hi - lo || 1)) * 156);
    const tip = el.querySelector(".tip");
    tip.hidden = false;
    tip.innerHTML = `${short(p.d)} ${p.time}<br><b>${money(p.v)}　${pct(p.r)}</b>`;
    tip.style.left =
      Math.min(
        rect.width - tip.offsetWidth,
        Math.max(
          0,
          (px / 455) * rect.width + (px > 230 ? -tip.offsetWidth - 8 : 8),
        ),
      ) + "px";
  }
  function details(t) {
    if (!t)
      return `<div class="panel">${empty("选择一笔交易查看详情", "ChartLine")}</div>`;
    const a = stocks[t.i],
      s = state(t),
      r = ret(t),
      v = value(t),
      vs = series(t),
      last = vs.at(-1),
      wait = s === "wait",
      sold = s === "sold",
      id = t.id;
    let hi = Math.max(...vs.map((p) => p.r)),
      lo = Math.min(...vs.map((p) => p.r)),
      disp = (x) => (!vs.length ? "—" : pct(x));
    function ev(label, d, time, flag = "", price = "") {
      return `<div class="event"><span class="mark ${flag}"></span><b>${label}</b><span class="muted grow">${short(d)}　${time}</span><span class="num">${price}</span></div>`;
    }
    return `<div class="sheetclose"><b>交易详情</b>${circle("close", "X", "关闭详情", "back")}</div><section class="panel chartpanel">
 <div class="spread"><div class="row"><h2 class="tickerTitle">${esc(a.name)}</h2><span class="row"><span class="ex">${a.ex}</span><span class="muted num">${a.code}</span></span></div>${chip(t)}</div>
 <div class="quote"><span class="price num ${color(r)}">${money(v)}</span><span class="delta num ${color(r)}">${pct(r)}</span><small>${s === "miss" || s === "gap" ? "不计入胜率" : wait ? "尚未买入" : sold ? "最终收益率" : "浮动收益率"}</small></div>
 <div class="spread"><b class="charttitle"><i class="dot ${color(r)}"></i>收益分时</b><span class="sub">${last ? `采样 · ${short(last.d)} ${last.time} ${sold ? "已结算" : "更新"}` : "等待首笔报价"}</span></div>
 ${t.issue ? '<p class="notice">' + esc(t.issue) + "</p>" : ""}${chart(t)}
 <div class="stats">${statBox("买入价", money(wait ? null : t.by))}${statBox("最高收益", disp(hi), wait ? "" : color(hi))}${statBox("最低收益", disp(lo), wait ? "" : color(lo))}</div></section>
 <section class="panel padded"><div class="spread"><h2>交易计划</h2><div class="row muted">${ic("Layers", 15)}<span class="clip" style="max-width:150px;font-size:13px">${esc(t.label)}</span></div></div>
 <div class="rail">${ev(wait ? "预约买入" : "模拟买入", t.d, t.b, wait ? "" : "done", s === "miss" ? "未成交" : wait ? "待执行" : money(t.by))}
 ${db.d > t.d || (db.d === t.d && db.t >= "15:00") ? ev("当日收盘", t.d, "15:00", "done", money(price(t, t.d, "15:00"))) : ""}
 ${db.d > next(t.d) || (db.d === next(t.d) && db.t >= "09:25") ? ev("开盘竞价", next(t.d), "09:25", "done", money(price(t, next(t.d), "09:25"))) : ""}
 ${ev(sold ? "模拟卖出" : "计划卖出", t.exit, t.s, sold ? "done" : "future", sold ? money(v) : s === "gap" ? "缺价" : s === "miss" ? "未执行" : "待执行")}</div>
 ${wait ? `<div class="row" style="margin-bottom:14px">${btn("edit:" + id, "修改时间", "btn soft grow")}${btn("cancel:" + id, "取消预约", "btn danger grow")}</div>` : ""}
 <div class="note spread"><span class="row muted">${ic("NotebookPen", 17)}复盘笔记</span>${btn("note:" + id, ic("PencilLine", 14) + (t.note ? "编辑" : "添加笔记"), "link row")}</div>
 ${t.note ? `<p class="notes" style="margin-top:10px">${esc(t.note)}</p>` : ""}</section>`;
  }
  function aside(t) {
    return `<aside class="details stack">${details(t)}</aside>`;
  }
  function byReturn(a, b) {
    const x = ret(a),
      y = ret(b);
    return x == null ? (y == null ? 0 : 1) : y == null ? -1 : sort * (x - y);
  }
  function tradesScreen() {
    const g = gid ? group(gid) : null;
    const list = gid
      ? db.trades.filter((t) => t.g === gid && within(t))
      : today().filter((t) => filter < 0 || t.g === filter);
    let items = list.filter((t) => status === "all" || state(t) === status);
    if (sort) items.sort(byReturn);
    else
      items.sort(
        (a, b) =>
          ["hold", "wait", "sold"].indexOf(state(a)) -
            ["hold", "wait", "sold"].indexOf(state(b)) || b.d - a.d,
      );
    if (!items.some((t) => t.id === selected)) selected = items[0]?.id;
    const wait = list.filter((t) => state(t) === "wait").length,
      held = list.filter((t) => state(t) === "hold"),
      mean = avg(held.map((t) => ret(t)));
    const tabs = Object.keys(labels)
      .filter(
        (k) => !["miss", "gap"].includes(k) || list.some((t) => state(t) === k),
      )
      .map((k) =>
        btn(
          "state:" + k,
          `${labels[k]}<span class="count">${k === "all" ? list.length : list.filter((t) => state(t) === k).length}</span>`,
          "tab " + (status === k ? "on" : ""),
        ),
      )
      .join("");
    return `<div class="workspace"><div class="stack"><section class="panel tradebox"><div class="head spread"><div class="row">${gid ? circle("groups", "ChevronLeft", "返回策略列表", "back") : ""}<h1 class="clip">${gid ? gname(gid) : "今日交易"}</h1>${!gid ? `<span class="date datebox">${ic("CalendarDays", 15)}${date(db.d)} 周${week(db.d)}</span>` : ""}</div>
 <div class="row">${gid ? btn("compare", ic("ChartNoAxesCombined", 16) + "卖出对比", "btn soft") + circle("groupedit", "Ellipsis", "管理策略", "back") : `<span class="desktop row sub">${ic("CalendarClock", 15)}次交易日 ${tsell} 卖出</span><div class="mobile">${chooseGroup(true)}</div>`}</div></div>
 ${g?.archived ? '<div class="info">策略已归档，仅供复盘</div>' : toolbar()}
 <div class="tabs">${tabs}${gid ? "" : `<div class="desktop" style="margin-left:auto">${chooseGroup(true)}</div>`}</div>
 ${tableHead()}<div class="listbox">${items.map(tradeRow).join("") || empty("暂无" + (status === "all" ? "交易" : labels[status]) + "记录")}</div>
 <div class="spread foot"><div class="row summary"><span>共 <b>${list.length}</b> 笔</span><span>持仓平均收益 <strong class="${color(mean)}">${pct(mean)}</strong></span></div><span class="row">${ic("RefreshCw", 13)}${db.t} 更新</span></div></section>
 ${gid ? `<section class="panel padded"><div class="spread"><h2>策略表现</h2>${scope()}</div><div style="padding-top:14px">${stats(list)}</div></section>` : ""}</div>${aside(find(selected))}</div>`;
  }
  let groupSort = "default";
  function groupsScreen() {
    const gs = db.groups
      .filter((g) => g.id > 0)
      .sort((a, b) => +!!a.archived - +!!b.archived);
    if (groupSort !== "default") {
      const score = (g) => {
        const a = stat(db.trades.filter((t) => t.g === g.id && within(t)));
        return a.n
          ? groupSort === "n"
            ? a.n
            : groupSort === "mean"
              ? a.mean
              : a.w / a.n
          : -Infinity;
      };
      gs.sort((a, b) => score(b) - score(a));
    }
    function card(g) {
      let list = db.trades.filter((t) => t.g === g.id && within(t)),
        a = stat(list);
      let clr = ["var(--blue)", "#7653df", "#008c9a", "#e07f25"][
          (g.id - 1) % 4
        ],
        icon = ["Orbit", "Target", "TrendingUp", "Zap"][(g.id - 1) % 4];
      let vals = list
        .filter((t) => state(t) === "sold")
        .reverse()
        .map((t) => ret(t));
      return `<button class="panel card" data-do="group:${g.id}"><div class="spread"><div class="shead"><div class="strategyicon" style="color:${clr}">${ic(icon, 21)}</div><div><h2>${esc(g.name)}</h2><small>${g.archived ? "已归档" : `${a.pending} 笔持有 · ${list.filter((t) => state(t) === "wait").length} 笔待买`}</small></div></div>${ic("ChevronRight", 19)}</div>
 ${stats(list)}<div class="spark">${vals.length > 1 ? spark(vals, clr) : '<span class="sub">结算后显示收益走势</span>'}</div><div class="spread sub"><span>单笔收益走势</span><span>最大单笔亏损 ${pct(a.loss)}</span></div></button>`;
    }
    return `<div class="stack"><div class="spread wrap strategy-tools"><h1>我的策略</h1><div class="row wrap">${options(
      "groupSort",
      [
        ["default", "默认排序"],
        ["win", "按胜率"],
        ["mean", "按平均收益"],
        ["n", "按样本数"],
      ],
      groupSort,
      true,
    )}${scope()}${btn("new", ic("Plus") + "新建策略", "btn primary")}</div></div><div class="cardgrid">${gs.map(card).join("")}</div><div class="panel padded"><div class="spread"><h2>无策略</h2>${btn("ungrouped", "查看复盘" + ic("ChevronRight", 15), "row link")}</div><div style="margin-top:14px">${stats(db.trades.filter((t) => !t.g && within(t)))}</div></div></div>`;
  }
  function reviewScreen() {
    let list = chosen().filter((t) => axis === "buy" || state(t) === "sold"),
      groupBy = (t) => (axis === "buy" ? t.d : t.exit);
    let dates = Array.from(new Set(list.map(groupBy))).sort((a, b) => b - a),
      arr = dates.map((d) => [d, list.filter((t) => groupBy(t) === d)]);
    if (!dates.includes(dayFilter)) dayFilter = 0;
    if (sort) arr.forEach(([, list]) => list.sort(byReturn));
    const rows = arr.filter(([d]) => !dayFilter || d === dayFilter),
      items = rows.flatMap((a) => a[1]);
    if (!items.some((t) => t.id === selected)) selected = items[0]?.id;
    return `<div class="workspace"><section class="panel"><div class="head spread mobile-group"><div class="row"><h1>交易复盘</h1><div class="toggle">${btn("axis:buy", "买入日", axis === "buy" ? "on" : "")}${btn("axis:sell", "卖出日", axis === "sell" ? "on" : "")}</div></div><div class="row">${chooseGroup()}${scope()}</div></div>
 <div class="summaryline bigmetrics">${stats(list)}${
   dates.length
     ? `<div class="days">${arr
         .slice(0, 7)
         .reverse()
         .map(([d, l]) => {
           let a = stat(l);
           return btn(
             "day:" + d,
             `<span>${a.win}</span><span class="bar" style="height:${(parseFloat(a.win) || 0) * 0.64}%"></span>${short(d)}`,
             d === dayFilter || !dayFilter ? "on" : "",
           );
         })
         .join(
           "",
         )}</div><div class="spread"><span class="sub">每日胜率 · 最近 ${Math.min(7, dates.length)} 个有记录日</span>${dayFilter ? btn("day:0", "全部日期", "link") : ""}</div>`
     : ""
 }</div>
 <div class="review">${
   rows
     .map(([d, l]) => {
       const a = stat(l);
       return `<div class="spread grouphead"><b>${short(d)} 周${week(d)}</b><span>${a.pending ? "暂定 " : ""}${a.win}（${a.w}/${a.n}） · 平均 <strong class="${color(a.mean)}">${pct(a.mean)}</strong> ${a.pending ? ` · 待结 ${a.pending}` : ""}</span></div>${tableHead()}${l.map(tradeRow).join("")}`;
     })
     .join("") || empty("该范围内没有交易记录")
 }</div></section>${aside(find(selected))}</div>`;
  }

  const timeBox = (id, time) =>
    `<input type="time" class="box" aria-label="${id === "tb" ? "买入时间" : "卖出时间"}" id="${id}" value="${time}" required>`;
  const timePair = (b, s) =>
    `<label class="pair"><span>今日买入时间</span>${timeBox("tb", b)}</label><label class="pair"><span>次交易日卖出时间</span>${timeBox("ts", s)}</label>`;
  function settings() {
    return `<div class="settings"><div class="stack"><section class="panel padded"><h2>全局交易设置</h2>${timePair(db.buy, db.sell)}
 <label class="pair"><span>模拟往返成本（%）<small>按收益率扣除，0 表示关闭</small></span><input type="number" class="box" min="0" max="10" step="0.01" value="${db.fee}" id="cost"></label>
 <div class="pair"><span>行情采样间隔</span><span class="muted">1 分钟</span></div><div class="spread border" style="padding-top:14px"><small>仅影响新建计划</small>${btn("defaults", "保存设置", "btn primary")}</div></section>
 <section class="panel padded"><h2>外观</h2><div class="pair"><span>界面主题</span><div class="toggle">${btn("light", "浅色", !db.dark ? "on" : "")}${btn("dark", "深色", db.dark ? "on" : "")}</div></div></section></div>
 <div class="stack"><section class="panel padded"><h2>行情与运行</h2><div class="pair">报价来源<span>腾讯财经 · 沪深 A 股</span></div><div class="pair">股票字典 · ${Object.keys(stocks).length} 只${btn("refresh", "刷新字典", "btn soft")}</div><div class="info">北京时间 · ${date(db.d)} ${db.t} · ${market()}<br>关闭窗口后在托盘继续采样。完全退出后停止，不补采缺失分钟。模拟交易不会向券商下单。</div></section>
<section class="panel padded"><h2>本机数据</h2><div class="pair"><span>交易记录<small>保存在本机 SQLite 中</small></span><span>${db.trades.length} 笔</span></div>
 <div class="row wrap">${btn("export", ic("Download", 15) + "导出备份")}${btn("import", ic("Upload", 15) + "导入备份")}<input hidden type="file" accept=".json" id="upload"></div>
 </section></div></div>`;
  }
  const navItems = [
    ["today", "LayoutDashboard", "今日"],
    ["review", "ChartColumnBig", "复盘"],
    ["groups", "Layers", "策略"],
    ["settings", "Settings", "设置"],
  ];
  $("#nav").innerHTML =
    '<div class="slider"></div>' +
    navItems
      .map(
        ([v, i, t]) =>
          `<button class="navbtn" data-go="${v}">${ic(i, 17)}${t}</button>`,
      )
      .join("");
  function render() {
    seq = 0;
    document.documentElement.classList.toggle("dark", db.dark);
    let current = view === "detail" ? "groups" : view;
    $$(".navbtn").forEach((b) => {
      b.classList.toggle("on", current === b.dataset.go);
      b.setAttribute(
        "aria-current",
        current === b.dataset.go ? "page" : "false",
      );
    });
    const nav = $(".navbtn.on");
    $(".slider").style.transform =
      `translateX(${nav.offsetLeft - $(".navbtn").offsetLeft}px)`;
    $("#topright").innerHTML =
      btn(
        "clock",
        `<i class="dot live"></i><span>${market()}</span><b class="num">${db.t}</b>${ic("ChevronDown", 14)}`,
        "clock row glass",
        "行情与运行状态",
      ) + circle("theme", db.dark ? "Sun" : "Moon", "切换明暗主题", "lens");
    app.innerHTML =
      view === "review"
        ? reviewScreen()
        : view === "groups"
          ? groupsScreen()
          : view === "settings"
            ? settings()
            : tradesScreen();
    bind();
  }
  function bind() {
    const plot = $(".plot");
    if (plot) {
      plot.onpointermove = scrub;
      plot.onpointerdown = scrub;
      plot.onpointerleave = () => {
        $("#cross").setAttribute("visibility", "hidden");
        $(".tip").hidden = true;
      };
    }
    const search = $("#search");
    if (search) {
      if (query) {
        suggest();
        $("#matches").innerHTML = "";
      }
      search.oninput = () => {
        query = search.value;
        cursor = -1;
        suggest();
      };
      search.onfocus = () => {
        cursor = -1;
        suggest();
      };
      search.onkeydown = (e) => {
        if (["ArrowUp", "ArrowDown"].includes(e.key) && matches.length) {
          e.preventDefault();
          cursor =
            (cursor + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
            matches.length;
          highlight();
        }
        if (e.key === "Enter" && matches.length)
          choose(matches[Math.max(0, cursor)].i);
        if (e.key === "Escape") $("#matches").innerHTML = "";
      };
      for (const action of ["buy", "reserve"]) {
        const b = $(`[data-do=${action}]`);
        b.disabled =
          action === "buy"
            ? !tradeOpen(db.t) || !trading(db.d)
            : tbuy <= db.t || !tradeOpen(tbuy) || !trading(db.d);
        if (b.disabled)
          b.title =
            action === "buy"
              ? "当前不在可买入时段"
              : "请选择今天稍后的有效时间";
      }
      if (tbuy <= db.t || !tradeOpen(tbuy))
        $("[data-do=time]").classList.add("danger");
    }
  }
  function highlight() {
    $$("#matches button").forEach((b, i) => {
      b.classList.toggle("active", cursor === i);
      if (i === cursor) b.scrollIntoView({ block: "nearest" });
    });
  }
  function searchFor(s) {
    let q = s.normalize("NFKC").toLowerCase().trim();
    return Object.values(stocks).filter(
      (a) =>
        a.code.includes(q) ||
        a.name.normalize("NFKC").toLowerCase().includes(q) ||
        a.code + " " + a.name.normalize("NFKC").toLowerCase() === q,
    );
  }
  function suggest() {
    const pop = $("#matches");
    matches = searchFor(query);
    $(".resolved").textContent = "";
    if (matches.length === 1 && query.trim()) {
      const a = matches[0];
      $(".resolved").textContent = query.startsWith(a.code + " ")
        ? a.ex + "市"
        : a.name + " " + a.code;
      pop.innerHTML = "";
      return;
    }
    pop.innerHTML =
      (!query ? '<p class="sub">沪深股票 · 可输入代码或名称</p>' : "") +
      (matches
        .slice(0, 8)
        .map((a) =>
          btn(
            "pick:" + a.i,
            `<span class="row"><span class="ex">${a.ex}</span>${esc(a.name)}</span><span class="sub">${a.code}</span>`,
            "spread",
          ),
        )
        .join("") ||
        '<p class="sub">股票字典无匹配，请试试 000001 或浦发银行</p>');
    matches = matches.slice(0, 8);
  }
  function choose(i) {
    query = stocks[i].code + " " + stocks[i].name;
    $("#search").value = query;
    suggest();
    cursor = -1;
  }
  function clearEntry() {
    query = "";
    tbuy = db.buy;
    tsell = db.sell;
  }
  function closeDetail() {
    $(".details")?.classList.remove("open");
    $("#shade").hidden = true;
    document.body.classList.remove("locked");
  }
  function go(v, g = 0) {
    closeDetail();
    gid = g;
    view = v;
    filter = -1;
    range = v === "groups" || g ? 30 : 7;
    status = "all";
    dayFilter = 0;
    selected = null;
    sort = 0;
    axis = "buy";
    clearEntry();
    render();
    window.scrollTo(0, 0);
  }
  function openTrade(id, show = true) {
    const t = find(id);
    if (!t) return;
    selected = t.id;
    $$(".data").forEach((el) =>
      el.classList.toggle("sel", el.dataset.do === "trade:" + id),
    );
    const aside = $(".details");
    aside.innerHTML = details(t);
    aside.scrollTop = 0;
    if (show && innerWidth <= 960) {
      aside.classList.add("open");
      $("#shade").hidden = false;
      document.body.classList.add("locked");
    }
    bind();
  }
  function submitTrade(now) {
    if (!trading(db.d) || (now && !tradeOpen(db.t)))
      return toast("请在交易时段操作");
    const a = searchFor(query);
    if (!query.trim() || a.length !== 1) {
      $("#search").focus();
      suggest();
      toast(
        a.length ? "请输入代码或名称，确认一只股票" : "未找到匹配的沪深股票",
      );
      return;
    }
    const dup = db.trades.find((t) => t.d === db.d && t.i === a[0].i);
    if (dup) {
      const original = dup.label;
      go(dup.g ? "detail" : "today", dup.g);
      openTrade(dup.id);
      toast(`今日已有记录 · ${original}`);
      return;
    }
    if (!now && tbuy <= db.t) return toast("统一时间已过，请修改预约时间");
    const t = {
      id: db.trades.reduce((n, t) => Math.max(n, t.id), 0) + 1,
      uuid: crypto.randomUUID(),
      i: a[0].i,
      g: gid,
      label: group(gid).name,
      b: now ? db.t : tbuy,
      s: tsell,
      d: db.d,
      status: "wait",
      name: a[0].name,
      exit: next(db.d),
      points: [],
      issue: now ? "正在获取报价" : "",
      by: null,
      fee: db.fee,
      note: "",
    };
    db.trades.unshift(t);
    selected = t.id;
    status = "all";
    filter = -1;
    sort = 0;
    clearEntry();
    if (!save()) return;
    render();
    $(".data.sel")?.scrollIntoView({ block: "nearest" });
    toast(a[0].name + (now ? " 已提交，等待有效报价" : ` 已预约 ${t.b} 买入`));
  }
  function show(title, html, ok = "", txt = "确定") {
    modal.innerHTML = `<div class="spread" style="margin-bottom:14px"><h2 id="dialogtitle">${title}</h2>${circle("dismiss", "X", "关闭", "back")}</div>${html}<p class="danger" id="error"></p>${ok ? `<div class="actions">${btn("dismiss", "取消")}${btn(ok, txt, "btn primary")}</div>` : ""}`;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  function error(s) {
    if (modal.open) $("#error").textContent = s;
    else toast(s);
  }
  function checkTimes(isDefault = false) {
    const b = $("#tb").value,
      s = $("#ts").value;
    if (!tradeOpen(b)) return error("买入请选择 09:30–11:29 或 13:00–14:56。");
    if (!isDefault && b <= db.t) return error("请设置今天稍后的买入时间。");
    if (!sellValid(s)) return error("请选择连续竞价时间，或 09:25、15:00。");
    return [b, s];
  }
  function clockDialog() {
    show(
      "行情与运行状态",
      `<p>上海时间 · ${date(db.d)} ${db.t} · ${market()}</p><p>仅在交易期间按分钟查询计划涉及的股票。错过时点不回填，缺价记录不计入胜率。</p><p>股票字典 · ${directoryDate || "离线基础版"} · ${Object.keys(stocks).length} 只</p>`,
    );
  }
  function compare() {
    let list = db.trades.filter(
      (t) => t.g === gid && within(t) && state(t) === "sold",
    );
    show(
      "卖出时间对比",
      `<p>${gname(gid)} · 按相同交易样本比较，仅读取持有期间的模拟价格。</p>
 <div class="row wrap" style="margin:14px 0">${["09:25", "09:30", "09:45", "10:00", "10:15"].map((time, i) => `<label class="btn"><input type="checkbox" class="moment" value="${time}" ${i < 4 ? "checked" : ""}>${time}</label>`).join("")}</div><div class="row wrap"><input type="time" class="box" id="customMoment" aria-label="自选对比时间" value="09:50"><button id="addMoment" class="btn soft">添加对比时间</button></div><div id="ct"></div>`,
    );
    function refresh() {
      const times = $$(".moment:checked")
          .map((el) => el.value)
          .sort(),
        pool = list.filter((t) =>
          times.every((h) => t.s >= h && price(t, next(t.d), h) != null),
        );
      $("#ct").innerHTML =
        times.length < 2
          ? "<p>请至少选择两个时点。</p>"
          : `<div class="compare sub"><span>假设卖出</span><span>胜率</span><span>平均收益</span></div>${times
              .map((h) => {
                let rs = pool.map((t) => ret(t, price(t, next(t.d), h)));
                return `<div class="compare num"><b>${h}</b><span>${pool.length ? +((100 * rs.filter((r) => r > 0).length) / pool.length).toFixed(1) + "%" : "—"}</span><b class="${color(avg(rs))}">${pct(avg(rs))}</b></div>`;
              })
              .join(
                "",
              )}<p style="margin-top:14px">共同样本 ${pool.length}/${list.length} · ${list.length - pool.length} 笔缺少对应采样或已提前卖出。${!pool.length ? "请减少对比时点或调整日期。" : "假设结果不计入复盘成绩。"}</p>`;
    }
    $$(".moment").forEach((el) => (el.onchange = refresh));
    refresh();
    $("#addMoment").onclick = () => {
      const h = $("#customMoment").value;
      if (!sellValid(h)) return error("请选择连续竞价时间，或 09:25、15:00。");
      error("");
      const found = $$(".moment").find((n) => n.value === h);
      if (found) found.checked = true;
      else {
        const holder = $(".moment").closest(".row");
        holder.insertAdjacentHTML(
          "beforeend",
          `<label class="btn"><input type="checkbox" class="moment" value="${h}" checked>${h}</label>`,
        );
        holder.lastElementChild.querySelector("input").onchange = refresh;
      }
      refresh();
    };
  }

  let pendingImport;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button,[data-do]");
    if (!e.target.closest(".search") && $("#matches"))
      $("#matches").innerHTML = "";
    if (!b) return;
    if (b.dataset.go) return go(b.dataset.go);
    if (!b.dataset.do) return;
    const [cmd, arg] = b.dataset.do.split(":"),
      id = Number(arg),
      t = find(id);
    if (cmd === "theme" || cmd === "light" || cmd === "dark") {
      db.dark = cmd === "theme" ? !db.dark : cmd === "dark";
      if (!save()) return;
      document.documentElement.classList.toggle("dark", db.dark);
      if (view === "settings") {
        const values = [$("#tb").value, $("#ts").value, $("#cost").value];
        render();
        ["tb", "ts", "cost"].forEach((k, i) => ($("#" + k).value = values[i]));
      } else $("#topright .circle").innerHTML = ic(db.dark ? "Sun" : "Moon");
      return;
    }
    if (cmd === "close") return closeDetail();
    if (cmd === "dismiss") return modal.close();
    if (cmd === "trade") return openTrade(id);
    if (cmd === "pick") return choose(arg);
    if (cmd === "reserve" || cmd === "buy") return submitTrade(cmd === "buy");
    if (cmd === "time" || cmd === "edit")
      return show(
        "本次买卖时间",
        timePair(t ? t.b : tbuy, t ? t.s : tsell) +
          "<p>只修改这笔计划。卖出日期为下一个交易日。</p>",
        t ? "timeok:" + id : "timeok",
        "应用",
      );
    if (
      ["cancelok", "timeok", "edit", "cancel"].includes(cmd) &&
      id &&
      (!t || state(t) !== "wait" || t.b <= db.t)
    ) {
      modal.close();
      render();
      return toast("计划已触发，无法修改");
    }
    if (cmd === "timeok") {
      const v = checkTimes();
      if (!v) return;
      if (t) {
        [t.b, t.s] = v;
        if (!save()) return;
      } else [tbuy, tsell] = v;
      modal.close();
      closeDetail();
      render();
      return;
    }
    if (cmd === "note")
      return show(
        "复盘笔记",
        `<textarea rows="5" maxlength="400" id="memo" placeholder="记录这笔交易的想法…">${esc(t.note)}</textarea>`,
        "noteok:" + id,
        "保存",
      );
    if (cmd === "noteok") {
      t.note = $("#memo").value.trim();
      if (!save()) return;
      modal.close();
      openTrade(id, false);
      toast("笔记已保存");
      return;
    }
    if (cmd === "cancel")
      return show(
        "取消预约",
        `<p>确认取消${esc(stocks[t.i].name)}今天 ${t.b} 的模拟买入？</p>`,
        "cancelok:" + id,
        "确认取消",
      );
    if (cmd === "cancelok") {
      db.trades = db.trades.filter((t) => t.id !== id);
      if (!save()) return;
      modal.close();
      closeDetail();
      render();
      toast("预约已取消");
      return;
    }
    if (cmd === "state") {
      status = arg;
      render();
      return;
    }
    if (cmd === "sort") {
      const y = $(".review")?.scrollTop || 0;
      sort = sort === 0 ? -1 : sort === -1 ? 1 : 0;
      render();
      if ($(".review")) $(".review").scrollTop = y;
      return;
    }
    if (cmd === "clock") return clockDialog();
    if (cmd === "refresh") {
      bridge.refresh();
      toast("已请求更新股票字典");
      return;
    }
    if (cmd === "defaults") {
      let v = checkTimes(true),
        fee = Number($("#cost").value);
      if (!v) return;
      if (!Number.isFinite(fee) || fee < 0 || fee > 10)
        return toast("请填写 0 到 10 之间的成本");
      [db.buy, db.sell] = v;
      db.fee = fee;
      if (!save()) return;
      clearEntry();
      toast("已保存，新建计划将使用此设置");
      return;
    }
    if (cmd === "axis") {
      axis = arg;
      dayFilter = 0;
      render();
      return;
    }
    if (cmd === "day") {
      dayFilter = id === dayFilter ? 0 : id;
      render();
      return;
    }
    if (cmd === "groups") {
      let oldRange = range;
      go("groups");
      range = oldRange;
      render();
      return;
    }
    if (cmd === "group") {
      let oldRange = range;
      go("detail", id);
      range = oldRange;
      render();
      return;
    }
    if (cmd === "ungrouped") {
      let oldRange = range;
      go("review");
      range = oldRange;
      filter = 0;
      render();
      return;
    }
    if (cmd === "compare") return compare();
    if (cmd === "new" || cmd === "groupedit") {
      show(
        gid ? "管理策略" : "新建策略",
        `<div class="stack"><label class="col">策略名称<input class="box" id="title" maxlength="24" placeholder="输入策略名称" value="${gid ? gname(gid) : ""}"></label>${gid ? btn("archive", ic("Archive", 16) + (group(gid).archived ? "恢复策略" : "归档策略"), "btn") : ""}</div>`,
        "groupok",
        gid ? "保存" : "创建并进入",
      );
      $("#title").focus();
      return;
    }
    if (cmd === "archive") {
      group(gid).archived = !group(gid).archived;
      if (!save()) return;
      modal.close();
      render();
      return;
    }
    if (cmd === "groupok") {
      const name = $("#title").value.trim();
      if (!name || db.groups.some((g) => g.name === name && g.id !== gid))
        return error("请填写未使用的策略名称。");
      if (gid) group(gid).name = name;
      else {
        gid = db.groups.length;
        db.groups.push({ id: gid, name, uuid: crypto.randomUUID() });
      }
      if (!save()) return;
      modal.close();
      go("detail", gid);
      return;
    }

    if (cmd === "export") {
      let a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(db)], { type: "application/json" }),
      );
      a.download = "一键工坊·翌盘-模拟账本.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    }
    if (cmd === "import") return $("#upload").click();
    if (cmd === "importok") {
      db = mergeBook(db, pendingImport);
      syncNames();
      if (!save()) return;
      modal.close();
      go("today");
      toast("已恢复本机备份");
      return;
    }
  });
  document.addEventListener("change", async (e) => {
    if (e.target.id === "groupSort") {
      groupSort = e.target.value;
      render();
    }
    if (e.target.id === "strategy") {
      filter = +e.target.value;
      dayFilter = 0;
      render();
    }
    if (e.target.id === "range") {
      range = +e.target.value;
      dayFilter = 0;
      render();
    }
    if (e.target.id === "upload" && e.target.files.length) {
      try {
        const f = e.target.files[0];
        e.target.value = "";
        if (f.size > 64000000) return toast("备份超过 64 MB");
        const data = JSON.parse(await f.text());
        if (!validate(data)) return toast("备份格式或内容错误");
        pendingImport = data;
        show(
          "恢复翌盘账本",
          `<p>其中 ${mergeBook(db, data).trades.length - db.trades.length} 笔可新增。备份含 ${data.trades.length} 笔交易和 ${data.groups.length - 1} 个策略。将合并新增记录，同日同股冲突保留本机记录。确认接管未完成的计划前，请先在原设备退出。</p>`,
          "importok",
          "确认恢复",
        );
      } catch {
        toast("无法读取该文件");
      }
    }
  });
  document.addEventListener("keydown", (e) => {
    if (modal.open) {
      if (e.key === "Enter" && e.target.id === "title")
        $("[data-do=groupok]").click();
      return;
    }
    if (e.key === "Escape") closeDetail();
    if (e.key === "/" && !e.target.matches("input,textarea") && $("#search")) {
      e.preventDefault();
      $("#search").focus();
    }
  });
  window.addEventListener("resize", () => {
    const b = $(".navbtn.on");
    if (b)
      $(".slider").style.transform =
        `translateX(${b.offsetLeft - $(".navbtn").offsetLeft}px)`;
    if (innerWidth > 960) closeDetail();
  });
  render();
  modal.addEventListener("close", () => {
    if (view !== "settings" && !modal.open) render();
  });
  directory();
  bridge.subscribe(() => {
    const updated = bridge.read(),
      changed = updated.version !== db.version;
    db = updated;
    syncNames();
    directory();
    if (
      view === "settings" ||
      modal.open ||
      document.activeElement.id === "search"
    ) {
      const time = $("#topright b");
      if (time) time.textContent = db.t;
      if ($("#search")) bind();
      return;
    }
    const scroll = $(".listbox,.review")?.scrollTop;
    if (changed || view === "today" || view === "detail") render();
    if (scroll && $(".listbox,.review"))
      $(".listbox,.review").scrollTop = scroll;
  });
}
