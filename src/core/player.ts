// 経過時間からコマを決める。処理が遅れても、順番と間隔がずれていかない。
import type { Slide } from "../types.ts";

export interface PlayerDeps {
  now(): number;
  stepMs(): number;
  draw(s: Slide): void;
  /** 次の処理を予約する。戻り値は取り消し */
  later(ms: number, f: () => void): () => void;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class Player {
  private list: Slide[] = [{ kind: "blank" }];
  private pending: Slide[] | null = null;
  private start = 0;
  private heldAt: number | null = null;
  private shown: Slide | null = null;
  private cancel = () => {};
  private readonly d: PlayerDeps;
  constructor(deps: PlayerDeps) { this.d = deps; }

  get held(): boolean { return this.heldAt !== null; }

  /** 新しい列は、いまの1周が終わってから使う。1枚だけのときはすぐに替える。 */
  set(list: Slide[]): void {
    if (same(list, this.list)) { this.pending = null; return; }
    if (this.list.length > 1 && !this.held) { this.pending = list; return; }
    this.replace(list);
  }
  /** 地域を変えたとき。前の地域の天気を残さず、停止も解除する。 */
  reset(): void { this.heldAt = null; this.replace([{ kind: "blank" }]); }
  toggle(): boolean {
    const now = this.d.now();
    if (this.heldAt === null) this.heldAt = now;
    else { this.start += now - this.heldAt; this.heldAt = null; }
    this.tick();
    return this.held;
  }
  stop(): void { this.cancel(); }

  tick(): void {
    this.cancel();
    const step = this.d.stepMs();
    const elapsed = (this.heldAt ?? this.d.now()) - this.start;
    if (this.pending && elapsed >= step * this.list.length) return this.replace(this.pending);
    // 次の列を待つ間は1周を数え直さず、待つ列がなければ周の頭をそろえる
    if (elapsed >= step * this.list.length) this.start += Math.floor(elapsed / (step * this.list.length)) * step * this.list.length;
    const at = Math.max(0, (this.heldAt ?? this.d.now()) - this.start);
    const slide = this.list[Math.floor(at / step) % this.list.length]!;
    if (!same(slide, this.shown)) { this.shown = slide; this.d.draw(slide); }
    if (!this.held && this.list.length > 1) this.cancel = this.d.later(step - (at % step) + 1, () => this.tick());
  }
  private replace(list: Slide[]): void {
    this.list = list;
    this.pending = null;
    this.start = this.d.now();
    if (this.held) this.heldAt = this.start;
    this.tick();
  }
}
