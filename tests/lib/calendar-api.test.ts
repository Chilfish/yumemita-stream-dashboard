import { describe, expect, it } from "vitest";
import {
  CALENDAR_API_DEFAULT_LIMIT,
  CALENDAR_API_MAX_LIMIT,
  filterEventsByMembers,
  parseCalendarApiParams,
  toCalendarApiItem,
} from "@/lib/calendar-api";
import type { CalendarEvent } from "@/types/calendar";

const now = new Date("2026-12-04T03:00:00.000Z"); // JST 2026-12-04

function parse(query: string, at: Date = now) {
  return parseCalendarApiParams(new URLSearchParams(query), at);
}

function event(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    key: "schedule:arale:manual:2026-12-05-late",
    datasetId: "arale",
    participantIds: [],
    videoId: null,
    title: "歌枠",
    at: "2026-12-05T11:00:00.000Z",
    date: "2026-12-05",
    slot: "late",
    kind: "sing",
    timeTentative: false,
    endAt: null,
    expectedMinutes: 120,
    cancelled: false,
    hasStream: false,
    lastLiveAt: null,
    memberOnly: false,
    source: "manual",
    href: null,
    url: null,
    state: "upcoming",
    memberLabel: "仲町あられ",
    memberKind: "member",
    color: "#f00",
    participantLabels: [],
    memberAvatar: null,
    ...overrides,
  };
}

describe("parseCalendarApiParams", () => {
  it("默认从今天 −7 天到 +60 天，含已取消、不含无日期行", () => {
    const { params, error } = parse("");
    expect(error).toBeNull();
    expect(params).toEqual({
      from: "2026-11-27",
      to: "2027-02-02",
      members: [],
      includeCancelled: true,
      includeUndated: false,
      limit: CALENDAR_API_DEFAULT_LIMIT,
      offset: 0,
    });
  });

  it("member 支持重复与逗号分隔，并去重", () => {
    expect(parse("member=arale,nonoka&member=arale").params.members).toEqual([
      "arale",
      "nonoka",
    ]);
  });

  it("includeCancelled / includeUndated 按字面值开关", () => {
    expect(parse("includeCancelled=false").params.includeCancelled).toBe(false);
    expect(parse("includeCancelled=0").params.includeCancelled).toBe(true);
    expect(parse("includeUndated=true").params.includeUndated).toBe(true);
    expect(parse("includeUndated=1").params.includeUndated).toBe(false);
  });

  it("非法日期带字段名报错", () => {
    expect(parse("from=2026-02-30").error).toContain("from");
    expect(parse("to=20261204").error).toContain("to");
  });

  it("from 晚于 to 或区间过长时报错", () => {
    expect(parse("from=2026-12-10&to=2026-12-01").error).toContain("from");
    expect(parse("from=2025-01-01&to=2026-12-31").error).toContain("最多");
  });

  it("limit / offset 校验范围与整数", () => {
    expect(parse(`limit=${CALENDAR_API_MAX_LIMIT}`).params.limit).toBe(CALENDAR_API_MAX_LIMIT);
    expect(parse("limit=0").error).toContain("limit");
    expect(parse(`limit=${CALENDAR_API_MAX_LIMIT + 1}`).error).toContain("limit");
    expect(parse("limit=ten").error).toContain("limit");
    expect(parse("offset=-1").error).toContain("offset");
  });

  it("非法成员 id 带字段名报错", () => {
    expect(parse("member=bad id").error).toContain("member");
  });
});

describe("filterEventsByMembers", () => {
  it("空成员集合不过滤", () => {
    const events = [event(), event({ key: "b", datasetId: "nonoka" })];
    expect(filterEventsByMembers(events, [])).toHaveLength(2);
  });

  it("命中频道主或在场成员", () => {
    const owner = event();
    const guest = event({
      key: "guest",
      datasetId: "nonoka",
      participantIds: ["arale"],
    });
    expect(filterEventsByMembers([owner, guest], ["arale"]).map(item => item.key)).toEqual([
      owner.key,
      guest.key,
    ]);
  });

  it("官方场次的在场成员不参与筛选", () => {
    const official = event({
      datasetId: "official",
      memberKind: "official",
      participantIds: ["arale"],
    });
    expect(filterEventsByMembers([official], ["arale"])).toEqual([]);
  });
});

describe("toCalendarApiItem", () => {
  it("站内链接补成绝对地址，未来日程为 null", () => {
    const ended = event({ href: "/arale/stream/vid1" });
    const upcoming = event();
    expect(toCalendarApiItem(ended, "https://example.com/").links.page).toBe(
      "https://example.com/arale/stream/vid1",
    );
    expect(toCalendarApiItem(upcoming, "https://example.com").links.page).toBeNull();
  });
});
