/**
 * 直播日历的 DTO。读取时把 `streams`（已结束）与 `scheduled_streams`（未来）
 * 合并成同一种事件；状态由 `now` 派生，不落库。
 */

export type CalendarEventState =
  | "done"
  | "live"
  | "upcoming"
  | "cancelled"
  | "pending"
  | "undated";

import type { ContentTypeKey } from "@/lib/classify";

export type CalendarSource = "stream" | "youtube" | "manual";

/** 大时段。`late` 覆盖 18:00–次日 04:59。 */
export type ScheduleSlot = "early" | "mid" | "late";

export type CalendarViewMode = "month" | "agenda";

export interface CalendarEventInput {
  /** `stream:<videoId>` 或 `schedule:<datasetId>:<eventKey>`；跨成员不重复。 */
  key: string;
  /** 频道主（owner）。联动场的 URL 与主色仍由它决定。 */
  datasetId: string;
  /** owner 之外的参与成员；单人场为空数组。 */
  participantIds: string[];
  videoId: string | null;
  title: string;
  /** ISO 8601；日期待定时为 null。只有日期+时段时是名义时间。 */
  at: string | null;
  /** JST 自然日。 */
  date: string | null;
  slot: ScheduleSlot | null;
  /** 内容类型；标题为空且未指定时为 null。 */
  kind: ContentTypeKey | null;
  /** true = 只有日期+时段，`at` 只是名义时间，不展示具体时刻。 */
  timeTentative: boolean;
  endAt: string | null;
  expectedMinutes: number | null;
  cancelled: boolean;
  /** 服务端判定：同一个 video_id 已经出现在 `streams` 里。 */
  hasStream: boolean;
  /** 最近一次频道检查报告 `is_live` 的时刻。 */
  lastLiveAt: string | null;
  memberOnly: boolean;
  source: CalendarSource;
  /** 站内单场地址；只有已结束的场次才有。 */
  href: string | null;
  /** YouTube 链接，用于未来场的外链动作。 */
  url: string | null;
}

export interface CalendarEvent extends CalendarEventInput {
  state: CalendarEventState;
  memberLabel: string;
  /** 频道主的类型：`official` 表示官方账号；`participantIds` 对它只表示在场成员。 */
  memberKind: "member" | "official";
  color: string;
  /** owner 之外的参与成员标签，顺序与 `participantIds` 一致。 */
  participantLabels: string[];
  /** 成员头像 key（`avatars/...`）；分享卡片使用。 */
  memberAvatar: string | null;
}

export interface CalendarMember {
  id: string;
  label: string;
  /** `member` = 成员个人频道；`official` = 官方账号。 */
  kind?: "member" | "official";
  color: string | null;
  avatar: string | null;
  streamCount: number;
}

/** 预取窗口，按 `YYYY-MM` 闭区间表示。 */
export interface CalendarWindow {
  start: string;
  end: string;
}

export interface CalendarPageData {
  members: CalendarMember[];
  events: CalendarEvent[];
  /** SSR 时刻，客户端水合后可以换成当前时间重算状态。 */
  now: string;
  window: CalendarWindow;
}

export interface DayPlanDay {
  /** JST 自然日。 */
  date: string;
  /** 0 = 今天，1 = 明天。 */
  offset: number;
  events: CalendarEvent[];
}

/** 今天 + 明天的安排；跨天朝活也能看到。 */
export interface DayPlan {
  /** SSR 时刻，客户端水合后重新派生状态。 */
  now: string;
  days: DayPlanDay[];
  /** 全组成员，分享卡片底部展示头像。 */
  members: CalendarMember[];
}

export interface AdminScheduleItem {
  datasetId: string;
  eventKey: string;
  /** owner 之外的参与成员；空数组表示单人场。 */
  participants: string[];
  videoId: string | null;
  title: string;
  /** 人工标题已锁定：频道同步不再用 YouTube 原文覆盖。 */
  titleLocked: boolean;
  url: string | null;
  date: string | null;
  slot: ScheduleSlot | null;
  kind: ContentTypeKey | null;
  scheduledAt: string | null;
  timeTentative: boolean;
  expectedMinutes: number | null;
  availability: string | null;
  cancelled: boolean;
  note: string | null;
  source: CalendarSource;
  state: CalendarEventState;
  /** 读取时按日期 + 时段匹配到的真实场次。 */
  matchedStream: { videoId: string; title: string; href: string } | null;
  updatedAt: string | null;
}

export interface CalendarParams {
  /** `YYYY-MM`；缺省时由页面用当前 JST 月份填充。 */
  month: string;
  /** `YYYY-MM-DD`；只表示当前展开的那一天。 */
  day: string | null;
  /** 空数组等于全部成员。 */
  members: string[];
  /** null = 按断点选择：桌面月视图、移动议程。 */
  view: CalendarViewMode | null;
}

/** `/api/calendar` 归一化后的查询参数。 */
export interface CalendarApiParams {
  /** JST 日期，闭区间。 */
  from: string;
  to: string;
  /** 空数组 = 不过滤；命中口径与日历页面一致。 */
  members: string[];
  includeCancelled: boolean;
  includeUndated: boolean;
  limit: number;
  offset: number;
}

/** `/api/calendar` 的一行：日历事件 + 绝对站内链接。 */
export interface CalendarApiItem extends CalendarEvent {
  links: {
    /** 已结束场次才有单场页；未来日程为 null。 */
    page: string | null;
  };
}

export interface CalendarApiResponse {
  schema: "yumemita.calendar/v1";
  query: CalendarApiParams;
  /** 全量匹配条数，不受 limit/offset 影响。 */
  total: number;
  count: number;
  nextOffset: number | null;
  /** SSR 时刻，用来复算 `state` 与「直播中」窗口。 */
  now: string;
  events: CalendarApiItem[];
}

