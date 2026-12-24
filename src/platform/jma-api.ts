export async function fetchForecast(fileCode: string): Promise<unknown> {
  const res = await fetch(`https://www.jma.go.jp/bosai/forecast/data/forecast/${fileCode}.json`,
    { cache: "no-cache", credentials: "omit", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`jma: ${res.status}`);
  return res.json();
}
