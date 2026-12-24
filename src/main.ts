import "./ui/tokens.css";
import "./ui/style.css";
import { areaLabel, findArea, pickArea } from "./core/areas.ts";
import { jstHour } from "./core/date.ts";
import { isStandalone, linkManifest, setupUpdates, store } from "./platform/env.ts";
import { BoardScreen } from "./ui/board-screen.ts";
import { setupSettings } from "./ui/settings-screen.ts";

const NAME = "明日の天気板（仮称）";
const settings = document.querySelector<HTMLElement>("#settings")!;
const board = new BoardScreen();
const showSettings = setupSettings((area) => {
  store.set("area", area.areaCode);
  history.pushState(null, "", `?area=${area.areaCode}`);
  route();
});

/** URLと保存値から、出す画面を決める。 */
function route(): void {
  const asked = new URLSearchParams(location.search).get("area");
  const area = pickArea(isStandalone(), asked, store.get("area"));
  const missing = asked !== null && !findArea(asked);
  if (area && !missing && location.hash !== "#settings") {
    store.set("area", area.areaCode);
    // ホーム画面に追加したときに地域が残るよう、URLにも書く
    if (asked !== area.areaCode) history.replaceState(null, "", `?area=${area.areaCode}`);
    settings.hidden = true;
    document.title = `${areaLabel(area)} | ${NAME}`;
    board.open(area);
  } else {
    board.close();
    settings.hidden = false;
    document.title = NAME;
    showSettings(area, missing);
    scrollTo(0, 0);
  }
}
addEventListener("popstate", route);
linkManifest("manifest.webmanifest");
const applyUpdate = setupUpdates("sw.js");
setInterval(() => applyUpdate(jstHour(Date.now())), 60_000);
route();
