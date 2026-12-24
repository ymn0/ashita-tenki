// 端末の時間帯に関係なく、日本時間で日付を扱う。日本には夏時間がない。
const JST = 9 * 3_600_000;
const DAY = 24 * 3_600_000;
export const jstDate = (t: number): string => new Date(t + JST).toISOString().slice(0, 10);
export const jstHour = (t: number): number => new Date(t + JST).getUTCHours();
export const tomorrowOf = (now: number): string => jstDate(now + DAY);
