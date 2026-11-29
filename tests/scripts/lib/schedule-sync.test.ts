import { describe, expect, it } from "vitest";
import { fillUpcomingTimes, planScheduleEntries } from "@scripts/lib/schedule-sync";
import type { ChannelEntry } from "@scripts/lib/update-plan";

function entry(overrides: Partial<ChannelEntry> = {}): ChannelEntry {
  return {
    id: "abc12345678",
    title: "雑談",
    durationSec: 7200,
    liveStatus: "is_upcoming",
    scheduledAt: "2026-11-08T20:00:00+09:00",
    ...overrides,
  };
}

describe("planScheduleEntries", () => {
  it("把未来场写成日程，保留时间与预计时长", () => {
    const plan = planScheduleEntries([entry()]);

    expect(plan.live).toEqual([]);
    expect(plan.upcoming).toHaveLength(1);
    expect(plan.upcoming[0]).toMatchObject({
      videoId: "abc12345678",
      eventKey: "manual:2026-11-08-late",
      title: "雑談",
      url: "https://www.youtube.com/watch?v=abc12345678",
      date: "2026-11-08",
      slot: "late",
      expectedMinutes: 120,
    });
    expect(plan.upcoming[0]?.scheduledAt?.toISOString()).toBe(
      new Date("2026-11-08T20:00:00+09:00").toISOString(),
    );
  });

  it("没有精确时间时保留空时间，进日期待定", () => {
    const plan = planScheduleEntries([
      entry({ scheduledAt: null, durationSec: null }),
    ]);

    expect(plan.upcoming[0]?.scheduledAt).toBeNull();
    expect(plan.upcoming[0]?.date).toBeNull();
    expect(plan.upcoming[0]?.slot).toBeNull();
    expect(plan.upcoming[0]?.eventKey).toBe("yt:abc12345678");
    expect(plan.upcoming[0]?.expectedMinutes).toBeNull();
  });

  it("直播中只记 videoId，不新建日程", () => {
    const plan = planScheduleEntries([
      entry({ id: "live1234567", liveStatus: "is_live" }),
    ]);

    expect(plan.upcoming).toEqual([]);
    expect(plan.live).toEqual(["live1234567"]);
  });

  it("已经入库的场次跳过", () => {
    const plan = planScheduleEntries([entry()], {
      knownIds: new Set(["abc12345678"]),
    });

    expect(plan.upcoming).toEqual([]);
    expect(plan.live).toEqual([]);
  });

  it("同一 videoId 只保留一次，标题为空时用占位文案", () => {
    const plan = planScheduleEntries([
      entry({ title: null }),
      entry({ title: "重复" }),
    ]);

    expect(plan.upcoming).toHaveLength(1);
    expect(plan.upcoming[0]?.title).toBe("未命名直播");
  });
});

function watchPage(startEpoch: number | null): string {
  const playabilityStatus = startEpoch == null
    ? { status: "OK" }
    : { status: "LIVE_STREAM_OFFLINE", scheduledStartTime: String(startEpoch) };
  return `<script>var ytInitialPlayerResponse = ${JSON.stringify({ playabilityStatus })};</script>`;
}

describe("fillUpcomingTimes", () => {
  it("给缺时刻的未来场补上 watch 页的开播时间", async () => {
    const start = Math.floor(new Date("2026-12-02T21:30:00+09:00").getTime() / 1000);
    const result = await fillUpcomingTimes(
      [entry({ id: "NplVpRdr73M", scheduledAt: null })],
      { fetchPage: async () => watchPage(start) },
    );

    expect(result.resolved).toBe(1);
    expect(result.entries[0]?.scheduledAt).toBe("2026-12-02T12:30:00.000Z");
  });

  it("已有时刻或不是未来场的条目不再请求", async () => {
    let calls = 0;
    const result = await fillUpcomingTimes(
      [
        entry({ id: "aaa11111111" }),
        entry({ id: "bbb22222222", liveStatus: "is_live", scheduledAt: null }),
      ],
      {
        fetchPage: async () => {
          calls += 1;
          return watchPage(null);
        },
      },
    );

    expect(calls).toBe(0);
    expect(result.resolved).toBe(0);
  });

  it("取页失败时保留原值", async () => {
    const result = await fillUpcomingTimes(
      [entry({ id: "ccc33333333", scheduledAt: null })],
      {
        fetchPage: async () => {
          throw new Error("blocked");
        },
      },
    );

    expect(result.resolved).toBe(0);
    expect(result.entries[0]?.scheduledAt).toBeNull();
  });

  it("watch 页没有 scheduledStartTime 时仍进日期待定", async () => {
    const result = await fillUpcomingTimes(
      [entry({ id: "ddd44444444", scheduledAt: null })],
      { fetchPage: async () => watchPage(null) },
    );

    expect(result.resolved).toBe(0);
    expect(result.entries[0]?.scheduledAt).toBeNull();
    expect(planScheduleEntries(result.entries).upcoming[0]?.eventKey).toBe("yt:ddd44444444");
  });
});
