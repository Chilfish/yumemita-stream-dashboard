import { parseApiIds, parseApiInteger } from '@/lib/api-params'
import { addDays, currentJstDay, isDayKey } from '@/lib/calendar'
import type { CalendarApiItem, CalendarApiParams, CalendarEvent } from '@/types/calendar'

/**
 * `/api/calendar` 的查询参数解析与响应映射。
 *
 * 与 `/api/streams` 同一套约定：参数非法直接报错并带字段名，不静默回退；
 * 返回归一化后的参数，调用方不用猜默认值。
 */

const DEFAULT_PAST_DAYS = 7
const DEFAULT_FUTURE_DAYS = 60
const MAX_RANGE_DAYS = 400
const MAX_MEMBERS = 50
export const CALENDAR_API_DEFAULT_LIMIT = 100
export const CALENDAR_API_MAX_LIMIT = 500
const MAX_OFFSET = 100_000
const DAY_MS = 24 * 60 * 60 * 1000

export interface ParsedCalendarApiParams {
  params: CalendarApiParams
  error: string | null
}

/** 含首尾两天的天数差；`from` / `to` 已校验为合法 JST 日期。 */
function rangeDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  return Math.round((end - start) / DAY_MS) + 1
}

export function parseCalendarApiParams(
  searchParams: URLSearchParams,
  now: Date = new Date(),
): ParsedCalendarApiParams {
  const today = currentJstDay(now)
  const defaults: CalendarApiParams = {
    from: addDays(today, -DEFAULT_PAST_DAYS),
    to: addDays(today, DEFAULT_FUTURE_DAYS),
    members: [],
    includeCancelled: true,
    includeUndated: false,
    limit: CALENDAR_API_DEFAULT_LIMIT,
    offset: 0,
  }

  const fromParam = searchParams.get('from')
  if (fromParam != null && !isDayKey(fromParam)) {
    return { params: defaults, error: 'from 必须是有效的 YYYY-MM-DD 日期' }
  }
  const toParam = searchParams.get('to')
  if (toParam != null && !isDayKey(toParam)) {
    return { params: defaults, error: 'to 必须是有效的 YYYY-MM-DD 日期' }
  }

  const from = fromParam ?? defaults.from
  const to = toParam ?? defaults.to
  if (from > to) return { params: defaults, error: 'from 不能晚于 to' }
  if (rangeDays(from, to) > MAX_RANGE_DAYS) {
    return { params: defaults, error: `from 与 to 之间最多 ${MAX_RANGE_DAYS} 天` }
  }

  const members = parseApiIds(searchParams, ['member', 'members'], 'member', MAX_MEMBERS)
  if (members.error) return { params: defaults, error: members.error }

  const limit = parseApiInteger(
    searchParams.get('limit'),
    CALENDAR_API_DEFAULT_LIMIT,
    'limit',
    1,
    CALENDAR_API_MAX_LIMIT,
  )
  if (limit.error) return { params: defaults, error: limit.error }

  const offset = parseApiInteger(searchParams.get('offset'), 0, 'offset', 0, MAX_OFFSET)
  if (offset.error) return { params: defaults, error: offset.error }

  return {
    params: {
      from,
      to,
      members: members.ids,
      includeCancelled: searchParams.get('includeCancelled') !== 'false',
      includeUndated: searchParams.get('includeUndated') === 'true',
      limit: limit.value,
      offset: offset.value,
    },
    error: null,
  }
}

/**
 * 成员筛选口径与日历页面一致：命中频道主，或（非官方场次）命中在场成员。
 * 官方场次的 `participantIds` 是「在场的成员」，不代表联动，不能按成员筛出。
 */
export function filterEventsByMembers(
  events: CalendarEvent[],
  members: string[],
): CalendarEvent[] {
  if (members.length === 0) return events
  return events.filter(
    event =>
      members.includes(event.datasetId)
      || (event.memberKind !== 'official'
        && event.participantIds.some(id => members.includes(id))),
  )
}

/** 站内链接改绝对地址，方便调用方直接打开；`href` 本身是站内相对路径。 */
export function toCalendarApiItem(event: CalendarEvent, origin: string): CalendarApiItem {
  const base = origin.replace(/\/+$/, '')
  return {
    ...event,
    links: { page: event.href ? `${base}${event.href}` : null },
  }
}
