// 予報の状態から、紙芝居のコマの列と、画面に添える言葉を作る。
import type { FetchStatus, Slide, WeatherJoin, WeatherKind, WeatherMark } from "../types.ts";
import { jstDate, jstHour } from "./date.ts";
import { weatherOfTomorrow, type Snapshot } from "./forecast.ts";
import { OLD_AFTER_MS } from "./schedule.ts";

const JOIN = { then: "のち", sometimes: "ときどき", briefly: "一時" } as const satisfies Record<WeatherJoin, string>;
const KIND: Record<WeatherKind, string> = { clear: "晴れ", cloudy: "くもり", rain: "雨", snow: "雪", mixed: "雨か雪" };
const CLOCK_MARGIN_MS = 600_000;

export function slidesOf(w: WeatherMark): Slide[] {
  const list: Slide[] = [{ kind: "text", text: "明日の天気" }, { kind: "mark", mark: w.main }];
  if ("join" in w) list.push({ kind: "text", text: JOIN[w.join] }, { kind: "mark", mark: w.sub });
  return list;
}
export const weatherText = (w: WeatherMark): string => ("join" in w ? `${KIND[w.main]} ${JOIN[w.join]} ${KIND[w.sub]}` : KIND[w.main]);

export interface View {
  slides: Slide[];
  /** 表示部全体の説明（読み上げ用） */
  label: string;
  /** 発表時刻。予報を出していないときは空 */
  issued: string;
  /** 知らせること。なければ空 */
  notice: string;
  danger: boolean;
}

export function issuedText(reportedAt: string): string {
  const t = Date.parse(reportedAt);
  const [, m, d] = jstDate(t).split("-").map(Number);
  const min = new Date(t).getUTCMinutes();
  return `${m}月${d}日 ${jstHour(t)}時${min ? `${min}分` : ""}発表`;
}

export function viewOf(s: Snapshot | null, status: FetchStatus, now: number): View {
  const stop = (notice: string, danger = false): View =>
    ({ slides: [{ kind: "text", text: "調整中" }], label: "予報を調整中です", issued: "", notice, danger });
  if (s) {
    const age = now - Date.parse(s.reportedAt);
    // 発表が未来、または取得直後なのに1日以上前なら、端末の日付がずれている疑いがある。違う日の天気を出さない。
    if (age < -CLOCK_MARGIN_MS || (status.kind === "ok" && age > OLD_AFTER_MS)) return stop("端末の日付と時刻を確認してください", true);
    const w = weatherOfTomorrow(s, now);
    if (w) {
      const notice = age > OLD_AFTER_MS ? "古い予報です" : status.kind === "offline" ? "オフライン" : status.kind === "error" || status.kind === "stopped" ? "前回の予報を表示中" : "";
      return { slides: slidesOf(w), label: `明日の天気、${weatherText(w)}`, issued: issuedText(s.reportedAt), notice, danger: age > OLD_AFTER_MS };
    }
  }
  switch (status.kind) {
    case "loading": return { slides: [{ kind: "blank" }], label: "予報を取得しています", issued: "", notice: "予報を取得しています", danger: false };
    case "offline": return stop("オフラインです。接続すると自動で取得します");
    case "error": return stop("予報を取得できません。自動で取得し直します");
    case "stopped": return stop("予報を取得できません。画面を開き直してください", true);
    case "ok": return stop("明日の予報がまだありません");
  }
}
