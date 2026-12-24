import type { Area } from "../types.ts";
import { AREA_ROWS } from "./areas.data.ts";

/** 単独の予報ファイルがなく、別の発表単位に含まれる地域（十勝、奄美） */
const FILE_ALIAS: Record<string, string> = { "014030": "014100", "460040": "460100" };

export const AREAS: readonly Area[] = AREA_ROWS.trim().split("\n").map((row) => {
  const [office = "", prefecture = "", areaCode = "", areaName = ""] = row.split("|");
  return { prefecture, areaName, areaCode, fileCode: FILE_ALIAS[office] ?? office };
});
export const PREFECTURES: readonly string[] = [...new Set(AREAS.map((a) => a.prefecture))];
export const findArea = (code: string | null): Area | null => AREAS.find((a) => a.areaCode === code) ?? null;
export const areaLabel = (a: Area): string => (a.prefecture === a.areaName ? a.prefecture : `${a.prefecture} ${a.areaName}`);

/**
 * 表示する地域を決める。通常はURLを優先する。
 * ホーム画面から起動したときは、追加した時点のURLが毎回開かれるため、後から選び直した保存値を優先する。
 */
export function pickArea(standalone: boolean, fromUrl: string | null, saved: string | null): Area | null {
  const [first, second] = standalone ? [saved, fromUrl] : [fromUrl, saved];
  return findArea(first) ?? findArea(second);
}
