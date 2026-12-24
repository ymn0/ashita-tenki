// 予報の取得を制御する。時刻は外から渡し、timer を持たないため、スリープの影響を受けにくい。
import type { Area, FetchStatus } from "../types.ts";
import { toSnapshot, type Snapshot } from "./forecast.ts";
import { JITTER_MS, MAX_FAILURES, MIN_INTERVAL_MS, expectedIssue, nextRegular, recheckDelay, retryDelay } from "./schedule.ts";

export interface ServiceDeps {
  now(): number;
  online(): boolean;
  random(): number;
  fetchForecast(fileCode: string): Promise<unknown>;
  load(): Snapshot | null;
  save(s: Snapshot): void;
  onChange(): void;
}

export class ForecastService {
  snapshot: Snapshot | null;
  status: FetchStatus = { kind: "loading" };
  failures = 0;
  nextAt = 0;
  private lastTry = -Infinity;
  private rechecks = 0;
  private running: Promise<void> | null = null;
  private readonly jitter: number;
  private readonly area: Area;
  private readonly d: ServiceDeps;

  constructor(area: Area, deps: ServiceDeps) {
    this.area = area;
    this.d = deps;
    this.jitter = Math.floor(deps.random() * JITTER_MS);
    this.snapshot = deps.load();
    const now = deps.now();
    if (this.snapshot && this.snapshot.fetchedAt <= now && Date.parse(this.snapshot.reportedAt) >= expectedIssue(now)) {
      this.status = { kind: "ok" };
      this.lastTry = this.snapshot.fetchedAt;
      this.nextAt = nextRegular(now, this.jitter);
    }
  }

  /** 定期的に呼ぶ。予定時刻を過ぎていれば取得する。 */
  tick(): Promise<void> | null {
    if (this.status.kind === "stopped") return null;
    if (!this.d.online()) {
      if (this.status.kind !== "offline") this.set("offline");
      return null;
    }
    if (this.status.kind === "offline") this.nextAt = 0;
    const now = this.d.now();
    // 端末の時計が戻されたときに、取得が長く止まらないようにする
    if (now < this.lastTry) { this.lastTry = -Infinity; this.nextAt = 0; }
    return now >= this.nextAt && now - this.lastTry >= MIN_INTERVAL_MS ? this.run() : null;
  }

  /** 画面を開き直したとき。止まっていた取得を再開する。 */
  resume(): Promise<void> | null {
    if (this.status.kind === "stopped") {
      this.failures = 0;
      this.nextAt = 0;
      this.status = { kind: "error" };
    }
    return this.tick();
  }

  private set(kind: FetchStatus["kind"]) {
    this.status = { kind };
    this.d.onChange();
  }
  private run(): Promise<void> {
    return (this.running ??= this.attempt().finally(() => { this.running = null; }));
  }
  private async attempt(): Promise<void> {
    this.lastTry = this.d.now();
    try {
      const json = await this.d.fetchForecast(this.area.fileCode);
      const now = this.d.now();
      const next = toSnapshot(json, this.area, now);
      // 配信の揺れで古い発表が返っても、表示を巻き戻さない
      if (!this.snapshot || Date.parse(next.reportedAt) >= Date.parse(this.snapshot.reportedAt)) {
        this.snapshot = next;
        this.d.save(next);
      }
      this.failures = 0;
      const delay = Date.parse(next.reportedAt) < expectedIssue(now) ? recheckDelay(this.rechecks) : null;
      this.rechecks = delay === null ? 0 : this.rechecks + 1;
      const regular = nextRegular(now, this.jitter);
      this.nextAt = delay === null ? regular : Math.min(now + delay, regular);
      this.set("ok");
    } catch {
      if (!this.d.online()) return this.set("offline");
      this.failures++;
      this.nextAt = this.d.now() + retryDelay(this.failures);
      this.set(this.failures >= MAX_FAILURES ? "stopped" : "error");
    }
  }
}
