export type WeatherKind = "clear" | "cloudy" | "rain" | "snow" | "mixed";
/** then = のち、sometimes = ときどき、briefly = 一時 */
export type WeatherJoin = "then" | "sometimes" | "briefly";
export type WeatherMark =
  | { main: WeatherKind }
  | { main: WeatherKind; join: WeatherJoin; sub: WeatherKind };

export interface Area {
  prefecture: string;
  areaName: string;
  /** 一次細分区域コード（例: 140010） */
  areaCode: string;
  /** 取得するファイルのコード */
  fileCode: string;
}

export type SlideText = "明日の天気" | "のち" | "ときどき" | "一時" | "調整中";
export type Slide = { kind: "text"; text: SlideText } | { kind: "mark"; mark: WeatherKind } | { kind: "blank" };

export type FetchStatus =
  | { kind: "loading" }
  | { kind: "ok" }
  | { kind: "error" }
  | { kind: "offline" }
  | { kind: "stopped" };
