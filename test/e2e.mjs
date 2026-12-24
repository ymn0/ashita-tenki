// 画面の自動確認。使い方: npm run build && npm run test:e2e
// 気象庁の応答は、保存済みの実データで置き換える。
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import http from "node:http";
import { chromium } from "playwright-core";
import { kanagawa17 } from "./fixtures.ts";

const NOW = Date.parse("2026-12-24T17:10:00+09:00");
const PREFIX = "/ashita-tenki/"; // GitHub Pagesと同じく、サブフォルダの下で配信する
const DIST = new URL("../dist/", import.meta.url).pathname;
const SHOTS = new URL("./screens/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", png: "image/png", webmanifest: "application/manifest+json" };
const server = http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.startsWith(PREFIX) && !path.includes("..") ? DIST + (path.slice(PREFIX.length) || "index.html") : "";
  if (!file || !existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[file.split(".").at(-1)] ?? "text/plain" }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}${PREFIX}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function open({ path = "", width = 1440, height = 900, reply = () => kanagawa17(), now = NOW, sw = "block", ...rest } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: sw, timezoneId: "America/New_York", locale: "ja-JP", ...rest });
  const st = { calls: [], errors: [], reply };
  await ctx.route("https://www.jma.go.jp/**", async (r) => {
    st.calls.push(r.request().url());
    const v = await st.reply();
    return v === null ? r.fulfill({ status: 503, headers: { "access-control-allow-origin": "*" } }) : r.fulfill({ json: v, headers: { "access-control-allow-origin": "*" } });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => st.errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/503|ERR_INTERNET/.test(m.text())) st.errors.push(m.text()); });
  if (now !== null) await page.clock.install({ time: now });
  await page.goto(BASE + path);
  return { ctx, page, st, shot: (n) => page.screenshot({ path: `${SHOTS}${n}.png` }) };
}
const label = (p) => p.locator("canvas").getAttribute("aria-label");
const noScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
/** 点灯しているドットの絵を比べるための値 */
const picture = (p) => p.locator("canvas").evaluate((c) => c.toDataURL());
let count = 0;
async function check(name, f) { await f(); count++; console.log(`ok ${name}`); }

await check("初回: 設定から地域を選び、キーボードだけで表示できる", async () => {
  const { ctx, page, st, shot } = await open();
  assert.ok(await page.locator("#settings").isVisible());
  assert.ok(await page.locator("#area").isDisabled());
  assert.ok(await page.locator("[type=submit]").isDisabled());
  await shot("S02-empty");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "pref");
  await page.selectOption("#pref", "神奈川県");
  await page.keyboard.press("Tab");
  await page.selectOption("#area", "140010");
  await shot("S02");
  await page.keyboard.press("Tab"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("くもり"));
  assert.equal(await label(page), "明日の天気、くもり ときどき 雨");
  assert.match(page.url(), /\?area=140010$/);
  assert.match(st.calls[0], /140000\.json$/);
  assert.match(await page.locator(".caption").innerText(), /神奈川県 東部[\s\S]*12月24日 17時発表[\s\S]*気象庁/);
  // 保存値で開き直せる。戻るボタンで設定に戻る
  await page.goBack(); assert.ok(await page.locator("#settings").isVisible() || /area=/.test(page.url()));
  await page.goto(BASE); await page.waitForFunction(() => location.search === "?area=140010");
  assert.equal(st.calls.length, 1, "保存した予報が新しければ取得しない");
  assert.deepEqual(st.errors, []); await ctx.close();
});

await check("紙芝居: 4枚を順番に繰り返し、一時停止できる", async () => {
  const { ctx, page, st, shot } = await open({ path: "?area=140010" });
  await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("くもり"));
  const pics = [];
  for (let i = 0; i < 8; i++) { await page.clock.runFor(i ? 1330 : 100); pics.push(await picture(page)); await shot(`S01-${i % 4 + 1}`); }
  assert.equal(new Set(pics.slice(0, 4)).size, 4);
  assert.deepEqual(pics.slice(4), pics.slice(0, 4));
  await page.mouse.move(300, 300); await page.click("#hold"); const held = await picture(page);
  await page.clock.runFor(5000); assert.equal(await picture(page), held); assert.equal(await page.locator("#hold").textContent(), "再開");
  assert.deepEqual(st.errors, []); await ctx.close();
});

await check("日付の変わり目: 0時に、明後日の天気が新しい明日になる", async () => {
  const { ctx, page, st } = await open({ path: "?area=140010", now: Date.parse("2026-12-24T23:59:50+09:00") });
  await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("雨"));
  await page.clock.runFor(21_000);
  assert.equal(await label(page), "明日の天気、晴れ のち くもり");
  assert.deepEqual(st.errors, []); await ctx.close();
});

await check("地域の変更: 前の地域の天気が残らない", async () => {
  let free; const wait = new Promise((r) => { free = r; });
  const { ctx, page, st } = await open({ path: "?area=140010" });
  await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("雨"));
  st.reply = () => wait.then(() => kanagawa17());
  await page.mouse.move(300, 300); await page.click(".bar a");
  await page.selectOption("#area", "140020"); await page.click("[type=submit]");
  assert.equal(await label(page), "予報を取得しています");
  assert.match(await page.locator("#place").innerText(), /西部/);
  free(); await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("雨"));
  assert.deepEqual(st.errors, []); await ctx.close();
});

await check("失敗: 調整中と理由を出し、再試行で復帰する", async () => {
  const { ctx, page, st, shot } = await open({ path: "?area=140010", reply: () => null });
  await page.waitForFunction(() => document.querySelector("#notice").textContent.includes("取得できません"));
  assert.equal(await label(page), "予報を調整中です"); await page.clock.runFor(100); await shot("S01-error");
  st.reply = () => kanagawa17(); await page.clock.runFor(75_000);
  await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("雨"));
  assert.equal(await page.locator("#notice").textContent(), "");
  assert.deepEqual(st.errors, []); await ctx.close();
});

await check("端末の日付がずれているとき、天気を出さない", async () => {
  const { ctx, page, shot } = await open({ path: "?area=140010", now: NOW - 86_400_000 });
  await page.waitForFunction(() => document.querySelector("#notice").textContent.includes("日付と時刻"));
  assert.equal(await label(page), "予報を調整中です"); await page.clock.runFor(100); await shot("S01-clock"); await ctx.close();
});

await check("存在しない地域: 設定画面で知らせる", async () => {
  const { ctx, page } = await open({ path: "?area=999999" });
  assert.ok(await page.locator("#missing").isVisible()); await ctx.close();
});

await check("画面の大きさ: はみ出さず、表示部と説明が収まる", async () => {
  for (const [n, width, height] of [["phone", 390, 844], ["phone-land", 844, 390], ["small", 320, 568], ["ipad", 1024, 1366], ["wide", 1920, 1080]]) {
    const { ctx, page, st, shot } = await open({ path: "?area=460040", width, height, reply: () => null });
    await page.waitForFunction(() => document.querySelector("#notice").textContent);
    await page.clock.runFor(6000);
    assert.ok(await noScroll(page), n);
    const box = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); const c = b("canvas"), p = document.querySelector(".caption"); return { left: c.left, right: c.right, top: c.top, bottom: b(".caption").bottom, over: p.scrollHeight - p.clientHeight, bar: b(".bar").bottom <= b(".caption").top, w: innerWidth, h: innerHeight, ratio: c.width / c.height }; });
    assert.ok(box.left >= 0 && box.right <= box.w && box.top >= 0 && box.bottom <= box.h && box.over <= 0 && box.bar, `${n} ${JSON.stringify(box)}`);
    assert.ok(Math.abs(box.ratio - 51 / 36) < 0.01);
    await shot(`S01-${n}`);
    await page.goto(`${BASE}#settings`); assert.ok(await noScroll(page), `${n} settings`); await shot(`S02-${n}`);
    assert.deepEqual(st.errors, []); await ctx.close();
  }
});

await check("動きを減らす設定: 1枚を3秒にする", async () => {
  const { ctx, page } = await open({ path: "?area=140010", reducedMotion: "reduce" });
  await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("雨"));
  await page.clock.runFor(100); const a = await picture(page); await page.clock.runFor(2500); assert.equal(await picture(page), a);
  await page.clock.runFor(600); assert.notEqual(await picture(page), a); await ctx.close();
});

await check("通信なしで起動し、予報どけいの保存データを消さない", async () => {
  const { ctx, page, st, shot } = await open({ path: "#settings", sw: "allow", now: null, reply: () => {
    const j = kanagawa17(); const day = 86_400_000; const iso = (t) => new Date(t + 9 * 3_600_000).toISOString().slice(0, 19) + "+09:00";
    const t = Date.now(); j[0].reportDatetime = iso(t); j[0].timeSeries[0].timeDefines = [t, t + day, t + 2 * day].map(iso); return j; } });
  await page.evaluate(async () => { await (await caches.open("yoho-old")).put("x", new Response("1")); localStorage.setItem("yoho.config", "keep"); await navigator.serviceWorker.ready; });
  await page.goto(`${BASE}?area=140010`);
  await page.waitForFunction(() => document.querySelector("canvas").getAttribute("aria-label").includes("雨"));
  await ctx.setOffline(true); await page.reload();
  await page.waitForFunction(() => document.querySelector("#notice").textContent === "オフライン");
  assert.match(await label(page), /くもり ときどき 雨/); await shot("S01-offline");
  const kept = await page.evaluate(async () => [await caches.keys(), localStorage.getItem("yoho.config"), Object.keys(localStorage).sort()]);
  assert.ok(kept[0].includes("yoho-old") && kept[0].some((k) => k.startsWith("ashita-"))); assert.equal(kept[1], "keep");
  assert.deepEqual(kept[2], ["ashita.area", "ashita.forecast", "yoho.config"]);
  assert.deepEqual(st.errors, []); await ctx.close();
});

await browser.close();
server.close();
console.log(`${count}件すべて合格`);
