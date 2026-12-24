// tokens.json から src/ui/tokens.css を作る。使い方: npm run tokens
import { readFileSync, writeFileSync } from "node:fs";
const dir = new URL("./", import.meta.url);
const t = JSON.parse(readFileSync(new URL("tokens.json", dir), "utf8"));
const lines = [
  ...Object.entries(t.color).map(([k, v]) => `--c-${k}: ${v};`),
  ...Object.entries(t.type).map(([k, v]) => `--t-${k}: ${v.weight} ${v.size / 16}rem/${v.line / v.size} var(--font);`),
  ...t.space.filter(Boolean).map((v) => `--s-${v}: ${v / 16}rem;`),
  `--r-md: ${t.radius.md}px;`, `--r-board: ${t.radius.board};`, `--control: ${t.size.control / 16}rem;`,
  `--focus: ${t.size.focus}px;`, `--line: ${t.size.line}px;`, `--page: ${t.size.page / 16}rem;`,
  `--board-ratio: ${(t.board.cols + t.board.padding * 2) / (t.board.rows + t.board.padding * 2)};`,
  `--fast: ${t.motion.fast};`, `--font: ${t.font.sans};`,
];
writeFileSync(new URL("../src/ui/tokens.css", dir), `/* 自動生成。直接編集せず design/tokens.json を変更する。 */\n:root {\n  color-scheme: dark;\n  ${lines.join("\n  ")}\n}\n`);
