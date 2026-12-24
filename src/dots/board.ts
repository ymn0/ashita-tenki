import tokens from "../../design/tokens.json" with { type: "json" };
import type { Slide } from "../types.ts";
import { rowsOf } from "./glyphs.ts";

const { cols, rows: ROWS, padding, dotRadius, glow } = tokens.board;
const COLOR = tokens.color;

/** コマが変わったときと、大きさが変わったときだけ描く。 */
export class Board {
  private slide: Slide = { kind: "blank" };
  private readonly canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    new ResizeObserver(() => this.paint()).observe(canvas);
    // 拡大率の違う画面へ移したとき
    addEventListener("resize", () => this.paint());
  }
  draw(s: Slide): void { this.slide = s; this.paint(); }

  private paint(): void {
    const width = Math.round(this.canvas.clientWidth * Math.min(devicePixelRatio || 1, 3));
    const g = this.canvas.getContext("2d");
    if (!width || !g) return;
    const pitch = width / (cols + padding * 2);
    const height = Math.round(pitch * (ROWS + padding * 2));
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
    const rows = rowsOf(this.slide);
    const r = pitch * dotRadius;
    const dots = (color: string, mark: string) => {
      g.fillStyle = color;
      g.beginPath();
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) {
        if (rows[y]![x] !== mark) continue;
        const cx = (x + padding + 0.5) * pitch;
        const cy = (y + padding + 0.5) * pitch;
        g.moveTo(cx + r, cy);
        g.arc(cx, cy, r, 0, Math.PI * 2);
      }
      g.fill();
    };
    g.shadowBlur = 0;
    g.fillStyle = COLOR.board;
    g.fillRect(0, 0, width, height);
    dots(COLOR["dot-off"], ".");
    g.shadowColor = COLOR["dot-on"];
    g.shadowBlur = pitch * glow;
    dots(COLOR["dot-on"], "#");
  }
}
