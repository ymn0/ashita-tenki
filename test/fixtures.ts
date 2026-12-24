// 気象庁の発表から、使う項目だけを残した実データ（出典：気象庁ホームページ）。
type Codes = Record<string, string>;
const file = (at: string, times: string[], codes: Codes) => [{
  reportDatetime: `${at}+09:00`,
  timeSeries: [
    { timeDefines: times.map((t) => `${t}+09:00`), areas: Object.entries(codes).map(([code, v]) => ({ area: { name: code, code }, weatherCodes: v.split(" ") })) },
    { timeDefines: [`${times[1]}+09:00`], areas: Object.keys(codes).map((code) => ({ area: { name: code, code }, pops: ["20"] })) },
  ],
}, {}];
const T = (d: number, h = 0) => `2026-12-${d}T${String(h).padStart(2, "0")}:00:00`;
/** 12月24日 17時発表。明日と明後日を含む */
export const kanagawa17 = () => file(T(24, 17), [T(24, 17), T(25), T(26)], { "140010": "111 203 111", "140020": "111 203 111" });
/** 12月24日 5時発表。明日まで */
export const kanagawa5 = () => file(T(24, 5), [T(24, 5), T(25)], { "140010": "102 203", "140020": "102 203" });
/** 12月22日 11時発表。十勝は釧路・根室のファイルに含まれる */
export const doto11 = () => file(T(22, 11), [T(22, 11), T(23), T(24)], { "014020": "100 181 201", "014030": "100 115 201" });
