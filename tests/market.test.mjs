import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clock,
  apply,
  due,
  expire,
  fresh,
  next,
  parseQuotes,
  validate,
  mergeBook,
} from "../src/market.mjs";

function plan() {
  return {
    id: 1,
    uuid: "one",
    d: 20261225,
    b: "14:50",
    s: "10:00",
    exit: 20261228,
    i: "000001",
    g: 0,
    fee: 0,
    by: null,
    name: "平安银行",
    label: "无策略",
    note: "",
    status: "wait",
    points: [],
  };
}
function sample(t, d, h, v, patch = {}) {
  apply(
    t,
    { stamp: d + h.replace(":", "") + "02", v, open: v, volume: 200, ...patch },
    { d, t: h },
  );
}
test("Shanghai holidays and weekends", () => {
  assert.deepEqual(clock(Date.parse("2026-12-25T16:00:00Z")), {
    d: 20261226,
    t: "00:00",
  });
  assert.equal(next(20261225), 20261228);
  assert.equal(next(20261231), 20270104);
  assert.equal(next(20270204), 20270215);
});
test("target stocks only, no fill for missed minutes and no post-sale data", () => {
  const t = plan();
  sample(t, t.d, "14:49", 7);
  assert.equal(t.points.length, 0);
  sample(t, t.d, "14:50", 9, { stamp: "20261224145005" });
  assert.equal(t.points.length, 0);
  sample(t, t.d, "14:50", 10);
  sample(t, t.d, "14:50", 11);
  sample(t, t.d, "14:57", 10.25);
  sample(t, t.d, "15:00", 10.3);
  assert.equal(due(t, { d: t.d, t: "15:01" }), false);
  assert.equal(due(t, { d: 20261226, t: "09:25" }), false);
  sample(t, t.exit, "09:25", 10.4);
  sample(t, t.exit, "10:00", 10.1);
  sample(t, t.exit, "10:01", 11);
  assert.deepEqual(
    t.points.map((p) => p.v),
    [10, 10.25, 10.3, 10.4, 10.1],
  );
  assert.equal(t.out, 10.1);
  assert.equal(t.status, "sold");
});
test("missed orders stay out of the win rate", () => {
  const t = plan();
  expire(t, { d: t.d, t: "14:51" });
  assert.equal(t.status, "miss");
  const other = plan();
  sample(other, t.d, t.b, 9);
  expire(other, { d: other.exit, t: "10:01" });
  assert.equal(other.status, "gap");
  assert.equal(other.out, undefined);
});
test("blocked fills and reopening", () => {
  const t = plan();
  sample(t, t.d, t.b, 10, { up: 10, ask: 0 });
  assert.equal(t.status, "miss");
  const a = plan();
  sample(a, a.d, a.b, 10);
  sample(a, a.exit, a.s, 9, { down: 9, bid: 0 });
  assert.equal(a.status, "hold");
  assert.equal(a.exit, 20261229);
  sample(a, a.exit, a.s, 9.2);
  assert.equal(a.out, 9.2);
});
test("batch parser checks code and market", () => {
  const f = Array(50).fill("0");
  f[0] = 'v_sz000001="51';
  f[2] = "000001";
  f[3] = "11.20";
  f[30] = "20261225145001";
  assert.equal(parseQuotes(f.join("~")).get("000001").v, 11.2);
  f[0] = 'v_sh000001="1';
  assert.equal(parseQuotes(f.join("~")).size, 0);
});
test("imports are idempotent and preserve local conflicts", () => {
  const data = fresh();
  data.trades = [plan()];
  data.groups.push({ id: 1, uuid: "strategy", name: "测试" });
  assert.equal(validate(data), true);
  const first = mergeBook(fresh(), data);
  first.trades[0].note = "本机笔记";
  assert.deepEqual(mergeBook(first, data), first);
  data.trades[0].i = "<invalid>";
  assert.equal(validate(data), false);
});
