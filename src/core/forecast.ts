// 気象庁の予報JSONを検査し、日付ごとの天気だけを取り出す。
// 公式に文書化された形式ではないため、想定と違えば FormatError とし、壊れた値を画面に出さない。
import type { Area, WeatherMark } from "../types.ts";
import { jstDate, tomorrowOf } from "./date.ts";
import { isKnownCode, markOf } from "./weather-codes.ts";

export class FormatError extends Error {}

/** 端末に保存する単位。日付で引けるため、日が変わっても違う日の天気を出さない。 */
export interface Snapshot {
  v: 1;
  areaCode: string;
  reportedAt: string;
  /** キーは日本時間の日付（YYYY-MM-DD） */
  weather: Record<string, WeatherMark | null>;
  unknownCodes: string[];
  fetchedAt: number;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isTime = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));

export function toSnapshot(json: unknown, area: Area, now: number): Snapshot {
  const report: unknown = Array.isArray(json) ? json[0] : null;
  if (!isObj(report) || !isTime(report["reportDatetime"]) || !Array.isArray(report["timeSeries"])) throw new FormatError("report");

  for (const series of report["timeSeries"] as unknown[]) {
    if (!isObj(series) || !Array.isArray(series["areas"]) || !Array.isArray(series["timeDefines"])) continue;
    const row = (series["areas"] as unknown[]).find((a): a is Obj =>
      isObj(a) && isObj(a["area"]) && a["area"]["code"] === area.areaCode && Array.isArray(a["weatherCodes"]));
    if (!row) continue;
    const times = series["timeDefines"] as unknown[];
    const codes = row["weatherCodes"] as unknown[];
    if (!times.length || !times.every(isTime) || codes.length !== times.length) throw new FormatError("weatherCodes");
    const weather: Snapshot["weather"] = {};
    const unknown = new Set<string>();
    codes.forEach((c, i) => {
      const code = typeof c === "string" ? c : "";
      if (code && !isKnownCode(code)) unknown.add(code);
      weather[jstDate(Date.parse(times[i] as string))] = markOf(code);
    });
    return { v: 1, areaCode: area.areaCode, reportedAt: report["reportDatetime"], weather, unknownCodes: [...unknown], fetchedAt: now };
  }
  throw new FormatError("area");
}

const KINDS = ["clear", "cloudy", "rain", "snow", "mixed"];
const JOINS = ["then", "sometimes", "briefly"];
const isMark = (v: unknown): boolean => v === null
  || (isObj(v) && KINDS.includes(v["main"] as string) && (v["join"] === undefined || (JOINS.includes(v["join"] as string) && KINDS.includes(v["sub"] as string))));

/** 保存された値を検査する。壊れているか、別の地域のものなら使わない。 */
export function readSnapshot(v: unknown, areaCode: string): Snapshot | null {
  return isObj(v) && v["v"] === 1 && v["areaCode"] === areaCode && isTime(v["reportedAt"]) && Number.isFinite(v["fetchedAt"])
    && Array.isArray(v["unknownCodes"]) && isObj(v["weather"]) && Object.values(v["weather"]).every(isMark) ? (v as unknown as Snapshot) : null;
}

/** 明日の天気。日付が一致する予報がなければ null。 */
export const weatherOfTomorrow = (s: Snapshot | null, now: number): WeatherMark | null => s?.weather[tomorrowOf(now)] ?? null;
