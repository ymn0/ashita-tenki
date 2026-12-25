import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AREAS, PREFECTURES, areaLabel, findArea, pickArea } from "../src/core/areas.ts";
import { jstDate, jstHour, tomorrowOf } from "../src/core/date.ts";
import { ForecastService, type ServiceDeps } from "../src/core/forecast-service.ts";
import { FormatError, readSnapshot, toSnapshot, weatherOfTomorrow, type Snapshot } from "../src/core/forecast.ts";
import { Player } from "../src/core/player.ts";
import { issuedText, slidesOf, viewOf } from "../src/core/slides.ts";
import { markOf } from "../src/core/weather-codes.ts";
import { rowsOf } from "../src/dots/glyphs.ts";
import type { Slide } from "../src/types.ts";
import { doto11, kanagawa17, kanagawa5 } from "./fixtures.ts";

const at = (s: string) => Date.parse(`2026-12-${s}+09:00`);
const YOKOHAMA = findArea("140010")!;
const names = (l: Slide[]) => l.map((s) => (s.kind === "text" ? s.text : s.kind === "mark" ? s.mark : "blank"));

test("日付: 日本時間で数え、年をまたぐ", () => {
  assert.equal(jstDate(at("24T23:59:59")), "2026-12-24");
  assert.equal(tomorrowOf(at("24T23:59:59")), "2026-12-25");
  assert.equal(tomorrowOf(at("25T00:00:00")), "2026-12-26");
  assert.equal(tomorrowOf(at("31T12:00:00")), "2027-01-01");
  assert.equal(jstHour(at("25T03:10:00")), 3);
});
test("地域: 142区域、47都道府県。コードと表示名は重ならない", () => {
  assert.equal(AREAS.length, 142); assert.equal(PREFECTURES.length, 47);
  assert.equal(new Set(AREAS.map((a) => a.areaCode)).size, 142); assert.equal(new Set(AREAS.map(areaLabel)).size, 142);
  assert.ok(AREAS.every((a) => /^\d{6}$/.test(a.areaCode) && /^\d{6}$/.test(a.fileCode) && a.areaName));
  assert.equal(findArea("014030")!.fileCode, "014100"); assert.equal(findArea("460040")!.fileCode, "460100");
});
test("地域の選択: 通常はURL、ホーム画面からは保存値を優先", () => {
  assert.equal(pickArea(false, "140010", "140020")!.areaCode, "140010");
  assert.equal(pickArea(true, "140010", "140020")!.areaCode, "140020");
  assert.equal(pickArea(true, "140010", null)!.areaCode, "140010");
  assert.equal(pickArea(false, "xx", "140020")!.areaCode, "140020");
  assert.equal(pickArea(false, null, null), null);
});
test("天気コード: 一覧の全コードがコマになり、すべてにドット絵がある", () => {
  const src = readFileSync(new URL("../src/core/weather-codes.ts", import.meta.url), "utf8");
  const codes = [.../TABLE = `([^`]+)/.exec(src)![1]!.matchAll(/\d{3}/g)].map((m) => m[0]);
  assert.equal(codes.length, 122);
  for (const c of codes) {
    const w = markOf(c)!;
    const s = slidesOf(w);
    assert.equal(s.length, "join" in w ? 4 : 2);
    assert.deepEqual(s[0], { kind: "text", text: "明日の天気" });
    for (const x of s) { const r = rowsOf(x); assert.equal(r.length, 33); assert.ok(r.every((l) => l.length === 48)); assert.ok(r.join("").includes("#")); }
  }
  assert.deepEqual(names(slidesOf(markOf("203")!)), ["明日の天気", "cloudy", "ときどき", "rain"]);
  assert.deepEqual(names(slidesOf(markOf("111")!)), ["明日の天気", "clear", "のち", "cloudy"]);
  assert.deepEqual(names(slidesOf(markOf("400")!)), ["明日の天気", "snow"]);
  assert.ok(rowsOf({ kind: "text", text: "調整中" }));
});
test("予報: 17時発表は、0時を過ぎると明後日が新しい明日になる", () => {
  const s = toSnapshot(kanagawa17(), YOKOHAMA, at("24T17:05"));
  assert.deepEqual(weatherOfTomorrow(s, at("24T23:59")), markOf("203"));
  assert.deepEqual(weatherOfTomorrow(s, at("25T00:00")), markOf("111"));
  assert.equal(weatherOfTomorrow(s, at("26T00:00")), null);
});
test("予報: 5時発表は明日まで。日が変わったら別の日を出さない", () => {
  const s = toSnapshot(kanagawa5(), YOKOHAMA, at("24T05:05"));
  assert.deepEqual(weatherOfTomorrow(s, at("24T12:00")), markOf("203"));
  assert.deepEqual(names(viewOf(s, { kind: "error" }, at("25T00:01")).slides), ["調整中"]);
});
test("予報: 十勝は釧路・根室のファイルから読む", () => {
  assert.deepEqual(weatherOfTomorrow(toSnapshot(doto11(), findArea("014030")!, 0), at("22T12:00")), markOf("115"));
});
test("予報: 壊れたデータと、区域がないデータは受け付けない", () => {
  const bad = (f: (j: any) => void) => { const j: any = kanagawa17(); f(j); return () => toSnapshot(j, YOKOHAMA, 0); };
  for (const j of [null, {}, [], "x"]) assert.throws(() => toSnapshot(j, YOKOHAMA, 0), FormatError);
  assert.throws(bad((j) => { j[0].reportDatetime = "x"; }), FormatError);
  assert.throws(bad((j) => { j[0].timeSeries[0].timeDefines.pop(); }), FormatError);
  assert.throws(bad((j) => { j[0].timeSeries[0].areas.shift(); }), FormatError);
  const j: any = kanagawa17(); j[0].timeSeries[0].areas[0].weatherCodes[1] = "299";
  const s = toSnapshot(j, YOKOHAMA, 0);
  assert.deepEqual(s.unknownCodes, ["299"]); assert.deepEqual(s.weather["2026-12-25"], { main: "cloudy" });
});
test("保存: 別の地域と、壊れた値は使わない", () => {
  const s = JSON.parse(JSON.stringify(toSnapshot(kanagawa17(), YOKOHAMA, 1)));
  assert.ok(readSnapshot(s, "140010")); assert.equal(readSnapshot(s, "140020"), null);
  assert.equal(readSnapshot({ ...s, weather: { "2026-12-25": { main: "x" } } }, "140010"), null);
  assert.equal(readSnapshot({ ...s, v: 1 }, "140010"), null); assert.equal(readSnapshot(null, "140010"), null);
});
test("画面の言葉: 状態ごとの表示", () => {
  const s = toSnapshot(kanagawa17(), YOKOHAMA, at("24T17:05"));
  const v = viewOf(s, { kind: "ok" }, at("24T18:00"));
  assert.equal(v.label, "明日の天気、くもり ときどき 雨"); assert.equal(v.issued, "12月24日 17時発表"); assert.equal(v.notice, "");
  assert.equal(issuedText("2026-12-24T07:40:00+09:00"), "12月24日 7時40分発表");
  assert.equal(viewOf(s, { kind: "offline" }, at("24T18:00")).notice, "オフライン");
  assert.equal(viewOf(s, { kind: "error" }, at("24T18:00")).notice, "前回の予報を表示中");
  assert.equal(viewOf(s, { kind: "error" }, at("25T18:00")).notice, "古い予報です");
  assert.deepEqual(names(viewOf(null, { kind: "loading" }, 0).slides), ["blank"]);
  assert.deepEqual(names(viewOf(null, { kind: "error" }, 0).slides), ["調整中"]);
});
test("端末の時計: 1日ずれていたら天気を出さず、確認を促す", () => {
  const s = toSnapshot(kanagawa17(), YOKOHAMA, 0);
  for (const now of [at("23T18:00"), at("25T18:00")]) {
    const v = viewOf(s, { kind: "ok" }, now);
    assert.deepEqual(names(v.slides), ["調整中"]); assert.match(v.notice, /日付と時刻/);
  }
  assert.equal(viewOf(s, { kind: "ok" }, at("24T16:55")).notice, "");
});

function rig(t: string, reply: () => unknown, saved: Snapshot | null = null) {
  const st = { t: at(t), reply, saved, calls: 0, online: true };
  const deps: ServiceDeps = {
    now: () => st.t, online: () => st.online, random: () => 0, load: () => st.saved, save: (s) => { st.saved = s; }, onChange: () => {},
    fetchForecast: async () => { st.calls++; const r = st.reply(); if (r instanceof Error) throw r; return r; },
  };
  return { st, svc: new ForecastService(YOKOHAMA, deps) };
}
test("取得: 初回、同時実行は1回、次の定期時刻、60秒制限", async () => {
  const { st, svc } = rig("24T17:10", kanagawa17);
  await Promise.all([svc.tick(), svc.tick()]);
  assert.equal(st.calls, 1); assert.equal(svc.status.kind, "ok"); assert.equal(svc.nextAt, at("25T00:00"));
  st.t = at("24T23:59"); assert.equal(svc.tick(), null); st.t = at("25T00:00"); await svc.tick(); assert.equal(st.calls, 2);
});
test("取得: 発表が遅れたら5・15・30分後に再確認し、その後は次の定期取得", async () => {
  const { st, svc } = rig("24T17:00", kanagawa5);
  const waits: number[] = [];
  for (let i = 0; i < 4; i++) { await svc.tick(); waits.push((svc.nextAt - st.t) / 60_000); st.t = svc.nextAt; }
  assert.deepEqual(waits.slice(0, 3), [5, 15, 30]); assert.ok(waits[3]! > 300);
});
test("取得: 失敗は1・5・15・60分で再試行。24回で止まり、開き直すと再開。前回の予報は残す", async () => {
  const { st, svc } = rig("24T17:10", kanagawa17);
  await svc.tick(); st.reply = () => new Error("x"); st.t = at("25T00:00");
  const waits: number[] = [];
  while (svc.status.kind !== "stopped") { await svc.tick(); waits.push((svc.nextAt - st.t) / 60_000); st.t = svc.nextAt; }
  assert.deepEqual(waits.slice(0, 5), [1, 5, 15, 60, 60]); assert.equal(waits.length, 24);
  assert.equal(svc.tick(), null); assert.ok(svc.snapshot);
  st.reply = kanagawa17; await svc.resume(); assert.equal(svc.status.kind, "ok");
});
test("取得: 通信断は失敗に数えず、復帰後すぐ取得。古い発表で上書きしない", async () => {
  const { st, svc } = rig("24T17:10", kanagawa17);
  await svc.tick(); st.online = false; st.t += 120_000; svc.tick(); assert.equal(svc.status.kind, "offline"); assert.equal(svc.failures, 0);
  st.online = true; st.reply = kanagawa5; await svc.tick(); assert.equal(st.calls, 2); assert.match(svc.snapshot!.reportedAt, /T17/);
});
test("取得: 最新の保存があれば取得しない。時計が戻されても止まらない", async () => {
  const a = rig("24T17:10", kanagawa17); await a.svc.tick();
  const b = rig("24T17:20", kanagawa17, a.st.saved); assert.equal(b.svc.tick(), null); assert.equal(b.svc.status.kind, "ok");
  b.st.t = at("24T10:00"); await b.svc.tick(); assert.equal(b.st.calls, 1);
});

function stage() {
  const st = { t: 1000, step: 100, seen: [] as string[], next: null as null | { at: number; f: () => void } };
  const p = new Player({ now: () => st.t, stepMs: () => st.step, draw: (s) => st.seen.push(names([s])[0]!), later: (ms, f) => { const n = { at: st.t + ms, f }; st.next = n; return () => { if (st.next === n) st.next = null; }; } });
  const run = (ms: number) => { const end = st.t + ms; while (st.next && st.next.at <= end) { const n = st.next; st.next = null; st.t = n.at; n.f(); } st.t = end; };
  return { st, p, run };
}
const RAIN = slidesOf(markOf("203")!);
test("紙芝居: 順番に繰り返し、新しい予報は次の周から使う", () => {
  const { st, p, run } = stage();
  p.set(RAIN); run(450);
  assert.deepEqual(st.seen, ["明日の天気", "cloudy", "ときどき", "rain", "明日の天気"]);
  st.seen = []; p.set(slidesOf(markOf("100")!)); run(500);
  assert.deepEqual(st.seen, ["cloudy", "ときどき", "rain", "明日の天気", "clear"]);
});
test("紙芝居: 一時停止、長い中断、地域の変更", () => {
  const { st, p, run } = stage();
  p.set(RAIN); run(150); assert.equal(p.toggle(), true); const n = st.seen.length; run(5000); assert.equal(st.seen.length, n);
  assert.equal(p.toggle(), false); run(100); assert.equal(st.seen.at(-1), "ときどき");
  p.stop(); st.t += 86_400_000; p.tick(); assert.ok(st.next);
  p.reset(); assert.equal(st.seen.at(-1), "blank"); p.set([{ kind: "text", text: "調整中" }]); assert.equal(st.seen.at(-1), "調整中"); assert.equal(st.next, null);
});
test("天気コード: 朝の霧、雷を伴う雨、みぞれ", () => {
  assert.deepEqual(markOf("130"), { main: "clear" }); assert.deepEqual(markOf("131"), { main: "clear" });
  assert.deepEqual(markOf("218"), { main: "cloudy", join: "then", sub: "mixed" });
  assert.deepEqual(markOf("240"), { main: "cloudy", join: "sometimes", sub: "rain" });
  assert.deepEqual(markOf("329"), { main: "rain", join: "briefly", sub: "mixed" });
  assert.deepEqual(markOf("426"), { main: "snow", join: "then", sub: "mixed" });
  assert.deepEqual(markOf("427"), { main: "snow", join: "briefly", sub: "mixed" });
});
