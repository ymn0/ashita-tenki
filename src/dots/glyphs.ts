import data from "../../design/glyphs.json" with { type: "json" };
import type { Slide } from "../types.ts";

const EMPTY: readonly string[] = Array.from({ length: data.rows }, () => ".".repeat(data.cols));
const MARKS: Record<string, readonly string[]> = data.marks;
const TEXTS: Record<string, readonly string[]> = data.texts;

/** 1行が1つの文字列。「#」が点灯、「.」が消灯 */
export function rowsOf(s: Slide): readonly string[] {
  if (s.kind === "blank") return EMPTY;
  const rows = s.kind === "mark" ? MARKS[s.mark] : TEXTS[s.text];
  if (!rows) throw new Error("glyph not found");
  return rows;
}
