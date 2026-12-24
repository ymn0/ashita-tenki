import { AREAS, PREFECTURES } from "../core/areas.ts";
import type { Area } from "../types.ts";

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

/** S02。選択を受け取るだけで、保存と画面の切り替えは呼び出し側で行う。 */
export function setupSettings(onChoose: (a: Area) => void): (current: Area | null, missing: boolean) => void {
  const pref = $<HTMLSelectElement>("#pref");
  const area = $<HTMLSelectElement>("#area");
  const submit = $<HTMLButtonElement>("#settings [type=submit]");
  pref.append(new Option("選択してください", ""), ...PREFECTURES.map((p) => new Option(p, p)));
  const refresh = () => { submit.disabled = !area.value; };
  const fill = () => {
    const list = AREAS.filter((a) => a.prefecture === pref.value);
    area.replaceChildren(new Option(pref.value ? "選択してください" : "先に都道府県を選んでください", ""), ...list.map((a) => new Option(a.areaName, a.areaCode)));
    area.disabled = !pref.value;
    if (list.length === 1) area.selectedIndex = 1;
    refresh();
  };
  pref.addEventListener("change", fill);
  area.addEventListener("change", refresh);
  $<HTMLFormElement>("#settings form").addEventListener("submit", (e) => {
    e.preventDefault();
    const found = AREAS.find((a) => a.areaCode === area.value);
    if (found) onChoose(found);
  });
  return (current, missing) => {
    pref.value = current?.prefecture ?? "";
    fill();
    if (current) area.value = current.areaCode;
    refresh();
    $("#missing").hidden = !missing;
  };
}
