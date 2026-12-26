// Shanghai exchange holidays, published annually by SSE. Weekends never open.
const closures = [
  "20260101-03",
  "20260215-23",
  "20260404-06",
  "20260501-05",
  "20260619-21",
  "20260925-27",
  "20261001-07",
  "20270101-03",
  "20270205-13",
  "20270403-05",
  "20270501-05",
  "20270609-09",
  "20270915-15",
  "20271001-07",
];
export function clock(now = Date.now()) {
  const s = new Date(now + 28800000).toISOString();
  return { d: Number(s.slice(0, 10).replaceAll("-", "")), t: s.slice(11, 16) };
}
export function utc(d) {
  return Date.UTC(
    Math.floor(d / 10000),
    (Math.floor(d / 100) % 100) - 1,
    d % 100,
  );
}
export function trading(d) {
  const w = new Date(utc(d)).getUTCDay();
  return (
    w > 0 &&
    w < 6 &&
    !closures.some(
      (k) => d >= +k.slice(0, 8) && d <= +(k.slice(0, 6) + k.slice(-2)),
    )
  );
}
export function shift(d, dir = 1) {
  do {
    d = clock(utc(d) + dir * 86400000).d;
  } while (!trading(d));
  return d;
}
export const next = (d) => shift(d);
export const tradeOpen = (t) =>
  (t >= "09:30" && t < "11:30") || (t >= "13:00" && t < "14:57");
export const sellValid = (t) => tradeOpen(t) || ["09:25", "15:00"].includes(t);
export function state(t) {
  return t.status;
}
export const symbol = (code) => (code.startsWith("6") ? "sh" : "sz") + code;
export const codeOK = (c) =>
  typeof c === "string" && /^(60|68|00|30)\d{4}$/.test(c);
export function parseQuotes(text) {
  const quotes = new Map();
  for (const line of text.split(";")) {
    const fields = line.trim().split("~"),
      code = fields[2],
      stamp = fields[30];
    if (
      !codeOK(code) ||
      !fields[0].startsWith("v_" + symbol(code) + '="') ||
      !/^\d{14}$/.test(stamp) ||
      !(+fields[3] > 0) ||
      !Number.isFinite(+fields[3])
    )
      continue;
    quotes.set(code, {
      code,
      stamp,
      v: +fields[3],
      volume: +fields[6],
      open: +fields[5],
      prev: +fields[4],
      up: +fields[47],
      down: +fields[48],
      bid: +fields[9],
      ask: +fields[19],
    });
  }
  return quotes;
}
export function due(t, { d, t: h }) {
  if (!trading(d)) return false;
  if (t.status === "wait") return d === t.d && h === t.b;
  if (t.status !== "hold" || d < t.d || d > t.exit || (d === t.exit && h > t.s))
    return false;
  return (
    ((h >= (d === t.d ? t.b : "09:25") && h <= "11:30") ||
      (h >= "13:00" && h <= "15:00")) &&
    !t.points.some((p) => p.d === d && p.time === h)
  );
}
export function expire(t, { d, t: h }) {
  if (t.status === "wait" && (d > t.d || (d === t.d && h > t.b))) {
    t.status = "miss";
    t.issue = "买入时点已过，未取得有效成交价";
  }
  if (t.status === "hold" && (d > t.exit || (d === t.exit && h > t.s))) {
    t.status = "gap";
    t.issue = "错过卖出时点，未计入胜率";
  }
}
export function apply(t, q, now) {
  if (!due(t, now)) return;
  const { d, t: h } = now;
  const buy = t.status === "wait",
    sell = !buy && d === t.exit && h === t.s;
  const minute = q?.stamp.slice(0, 12);
  if (
    !q ||
    minute !== d + h.replace(":", "") ||
    !(q.volume > 0) ||
    (h === "09:25" && q.open !== q.v)
  ) {
    t.issue = "等待有效报价 · " + h;
    return;
  }
  if (buy && q.up === q.v && !q.ask) {
    t.status = "miss";
    t.issue = "涨停无卖盘，未成交";
    return;
  }
  if (sell && q.down === q.v && !q.bid) {
    t.exit = next(d);
    t.issue = "跌停无买盘，顺延卖出";
    return;
  }
  if (sell) {
    const close = t.points.find((p) => p.d === t.d && p.time === "15:00");
    if (close && t.exit === next(t.d) && q.prev > 0 && q.prev !== close.v) {
      t.status = "gap";
      t.issue = "昨收与买入日收盘不一致，可能发生除权除息，暂不结算";
      return;
    }
  }
  if (buy) {
    t.by = q.v;
    t.status = "hold";
  }
  t.issue = "";
  t.points.push({ d, time: h, v: q.v, stamp: q.stamp });
  if (sell) {
    t.status = "sold";
    t.out = q.v;
  }
}
export function fresh() {
  return {
    buy: "14:50",
    sell: "10:00",
    fee: 0,
    dark: false,
    groups: [{ id: 0, name: "无策略" }],
    trades: [],
  };
}
export function validate(data) {
  const time = (h) =>
    typeof h === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
  const date = (d) =>
    Number.isInteger(d) &&
    d >= 19900101 &&
    d <= 20991231 &&
    clock(utc(d)).d === d;
  const fee = (n) => Number.isFinite(n) && n >= 0 && n <= 10;
  const ids = new Set(),
    unique = new Set();
  return (
    !!data &&
    Array.isArray(data.groups) &&
    data.groups.length > 0 &&
    data.groups.every(
      (g, i) => g.id === i && typeof g.name === "string" && g.name.length <= 24,
    ) &&
    time(data.buy) &&
    tradeOpen(data.buy) &&
    time(data.sell) &&
    sellValid(data.sell) &&
    fee(data.fee) &&
    Array.isArray(data.trades) &&
    data.trades.every((t) => {
      const key = t.d + "-" + t.i;
      if (ids.has(t.id) || unique.has(key)) return false;
      ids.add(t.id);
      unique.add(key);
      return (
        Number.isSafeInteger(t.id) &&
        codeOK(t.i) &&
        typeof t.name === "string" &&
        typeof t.label === "string" &&
        typeof t.note === "string" &&
        Number.isInteger(t.g) &&
        !!data.groups[t.g] &&
        fee(t.fee) &&
        date(t.d) &&
        date(t.exit) &&
        t.exit > t.d &&
        time(t.b) &&
        tradeOpen(t.b) &&
        time(t.s) &&
        sellValid(t.s) &&
        ["wait", "hold", "miss", "gap", "sold"].includes(t.status) &&
        Array.isArray(t.points) &&
        t.points.every(
          (p) => date(p.d) && time(p.time) && Number.isFinite(p.v) && p.v > 0,
        ) &&
        (["wait", "miss"].includes(t.status)
          ? !t.points.length
          : t.by === t.points[0]?.v && t.by > 0) &&
        (t.status !== "sold" || t.out === t.points.at(-1).v)
      );
    })
  );
}

// Imports add new records; conflicts cannot overwrite existing results.
export function mergeBook(local, incoming) {
  const empty = local.groups.length === 1 && !local.trades.length;
  const copy = structuredClone(local);
  if (empty)
    for (const k of ["buy", "sell", "dark", "fee"]) copy[k] = incoming[k];
  const groupIds = incoming.groups.map((g) => {
    if (!g.id) return 0;
    const match = copy.groups.find((x) => g.uuid && x.uuid === g.uuid);
    if (match) return match.id;
    const id = copy.groups.length;
    copy.groups.push({ ...g, id });
    return id;
  });
  const seen = new Set(copy.trades.map((t) => t.d + "-" + t.i)),
    ids = new Set(copy.trades.map((t) => t.uuid));
  let id = copy.trades.reduce((n, t) => Math.max(n, t.id), 0);
  for (const t of incoming.trades) {
    if (seen.has(t.d + "-" + t.i) || (t.uuid && ids.has(t.uuid))) continue;
    copy.trades.push({ ...t, id: ++id, g: groupIds[t.g] });
  }
  return copy;
}
