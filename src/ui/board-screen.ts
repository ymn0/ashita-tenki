import tokens from "../../design/tokens.json" with { type: "json" };
import { areaLabel } from "../core/areas.ts";
import { ForecastService } from "../core/forecast-service.ts";
import { readSnapshot } from "../core/forecast.ts";
import { Player } from "../core/player.ts";
import { viewOf } from "../core/slides.ts";
import { Board } from "../dots/board.ts";
import { ScreenAwake, store } from "../platform/env.ts";
import { fetchForecast } from "../platform/jma-api.ts";
import type { Area } from "../types.ts";

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const CHECK_MS = 10_000;
const BAR_MS = 4000;
/** 焼き付きを減らすため、1分ごとに動かす量（px） */
const SHIFT = [[0, 0], [2, -1], [2, 1], [0, 2], [-2, 1], [-2, -1]] as const;

/** S01 */
export class BoardScreen {
  private service: ForecastService | null = null;
  private area: Area | null = null;
  private timer = 0;
  private barTimer = 0;
  private readonly canvas = $<HTMLCanvasElement>("#board canvas");
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly awake = new ScreenAwake();
  private readonly board = new Board(this.canvas);
  private readonly player = new Player({
    now: () => performance.now(),
    stepMs: () => (this.calm.matches ? tokens.board.slideMsReduced : tokens.board.slideMs),
    draw: (s) => this.board.draw(s),
    later: (ms, f) => { const id = setTimeout(f, ms); return () => clearTimeout(id); },
  });

  constructor() {
    const hold = $("#hold");
    hold.addEventListener("click", () => { hold.textContent = this.player.toggle() ? "再開" : "一時停止"; });

    const full = $<HTMLButtonElement>("#full");
    full.hidden = document.fullscreenEnabled !== true;
    full.addEventListener("click", () => {
      void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
    });
    document.addEventListener("fullscreenchange", () => { full.textContent = document.fullscreenElement ? "全画面を終了" : "全画面"; });

    for (const ev of ["pointermove", "pointerdown", "keydown"] as const) document.addEventListener(ev, () => this.showBar());
    document.addEventListener("pointerdown", () => { if (this.area) void this.awake.keep(); });
    document.addEventListener("visibilitychange", () => {
      if (!this.area) return;
      if (document.visibilityState === "visible") this.wake();
      else { this.player.stop(); clearTimeout(this.timer); }
    });
    for (const ev of ["online", "offline"] as const) addEventListener(ev, () => this.check());
  }

  open(area: Area): void {
    $("#board").hidden = false;
    if (this.area?.areaCode !== area.areaCode) {
      this.area = area;
      this.player.reset();
      $("#hold").textContent = "一時停止";
      const service: ForecastService = new ForecastService(area, {
        now: () => Date.now(), online: () => navigator.onLine, random: Math.random, fetchForecast,
        load: () => readSnapshot(store.json("forecast"), area.areaCode),
        save: (s) => { if (this.service === service) store.set("forecast", JSON.stringify(s)); },
        // 地域を変えた後に、前の地域の応答で画面を書き換えない
        onChange: () => { if (this.service === service) this.render(); },
      });
      this.service = service;
    }
    this.wake();
    this.showBar();
  }
  close(): void {
    $("#board").hidden = true;
    this.area = null;
    this.service = null;
    this.player.stop();
    clearTimeout(this.timer);
    void this.awake.release();
  }

  private wake(): void {
    void this.service?.resume();
    void this.awake.keep();
    this.check();
    this.player.tick();
  }
  /** 日付の変わり目と取得の予定を確かめる。 */
  private check(): void {
    clearTimeout(this.timer);
    if (!this.service || document.visibilityState !== "visible") return;
    void this.service.tick();
    this.render();
    this.timer = window.setTimeout(() => this.check(), CHECK_MS);
  }
  private render(): void {
    if (!this.service || !this.area) return;
    const now = Date.now();
    const v = viewOf(this.service.snapshot, this.service.status, now);
    this.player.set(v.slides);
    this.canvas.setAttribute("aria-label", v.label);
    // 同じ内容を書き直すと読み上げが繰り返されるため、変わったときだけ書く
    const put = (id: string, text: string) => { const el = $(id); if (el.textContent !== text) el.textContent = text; };
    put("#place", areaLabel(this.area));
    put("#issued", v.issued);
    put("#notice", v.notice);
    $("#credit").hidden = !v.issued;
    $("#notice").classList.toggle("danger", v.danger);
    const [x, y] = SHIFT[Math.floor(now / 60_000) % SHIFT.length]!;
    $(".rig").style.transform = `translate(${x}px, ${y}px)`;
  }
  private showBar(): void {
    const bar = $(".bar");
    bar.classList.add("open");
    clearTimeout(this.barTimer);
    this.barTimer = window.setTimeout(() => bar.classList.remove("open"), BAR_MS);
  }
}
