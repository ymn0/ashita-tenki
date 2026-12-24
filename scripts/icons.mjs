// 晴れのマークをもとにアイコンを作る。使い方: node scripts/icons.mjs（Chromeの場所は環境変数 CHROME で変更できる）
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const json = (f) => JSON.parse(readFileSync(new URL(`../design/${f}.json`, import.meta.url), "utf8"));
const { marks } = json("glyphs");
const { color } = json("tokens");
const P = 14.5;
const dots = marks.clear.flatMap((r, y) => [...r].map((c, x) => (c === "#" ? `<circle cx="${256 + (x - 24) * P}" cy="${256 + (y - 16) * P}" r="6.6"/>` : ""))).join("");
const svg = (r, k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${r}" fill="${color.board}"/><g fill="${color["dot-on"]}" transform="translate(256 256) scale(${k}) translate(-256 -256)">${dots}</g></svg>`;
mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon.svg", svg(96, 1));
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const [name, size, r, k] of [["icon-192", 192, 96, 1], ["icon-512", 512, 96, 1], ["maskable-512", 512, 0, 0.8], ["apple-180", 180, 0, 0.92]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0">${svg(r, k).replace("<svg ", `<svg width="${size}" height="${size}" style="display:block" `)}`);
  await p.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
  await p.close();
}
await b.close();
