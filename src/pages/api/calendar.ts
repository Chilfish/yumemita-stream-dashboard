import type { APIRoute } from 'astro'
import { db } from '@/db/client'
import { getCalendarData } from '@/db/queries/calendar'
import { filterEventsByMembers, parseCalendarApiParams, toCalendarApiItem } from '@/lib/calendar-api'
import { CACHE_TAGS } from '@/lib/cache-tags'
import { jstDateKey } from '@/lib/calendar'
import { DEFAULT_SITE_URL } from '@/lib/site-defaults'
import type { CalendarApiResponse } from '@/types/calendar'

export const prerender = false

function noStore(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

/** 日程与近期场次：全组日历的事件流，按 JST 日期窗口读取，可分页。 */
export const GET: APIRoute = async (context) => {
  const { params, error } = parseCalendarApiParams(context.url.searchParams)
  if (error) return noStore(error, 400)

  const origin = (context.site?.origin ?? DEFAULT_SITE_URL).replace(/\/+$/, '')
  const now = new Date()

  try {
    const data = await getCalendarData(db, {
      from: params.from,
      to: params.to,
      // 接口按 from / to 取数，窗口只用于复用查询层的类型，按参数月份标注。
      window: { start: params.from.slice(0, 7), end: params.to.slice(0, 7) },
      includeUndated: params.includeUndated,
      now,
    })

    // SQL 已按日期收口；这里再按 JST 自然日校验一次边界，并处理取消与成员筛选。
    const inRange = data.events.filter(event => {
      if (!params.includeCancelled && event.cancelled) return false
      const date = event.date ?? jstDateKey(event.at)
      return date === null || (date >= params.from && date <= params.to)
    })
    const matched = filterEventsByMembers(inRange, params.members)
    const page = matched.slice(params.offset, params.offset + params.limit)
    const nextOffset = params.offset + page.length < matched.length
      ? params.offset + page.length
      : null

    const body: CalendarApiResponse = {
      schema: 'yumemita.calendar/v1',
      query: params,
      total: matched.length,
      count: page.length,
      nextOffset,
      now: data.now,
      events: page.map(event => toCalendarApiItem(event, origin)),
    }

    context.cache.set({
      maxAge: 60,
      swr: 300,
      tags: [CACHE_TAGS.schedule, CACHE_TAGS.group],
    })

    return Response.json(body, {
      headers: {
        'cache-control': 'public, max-age=60, stale-while-revalidate=300',
        'link': `<${origin}/schemas/calendar.v1.json>; rel="describedby"; type="application/schema+json"`,
      },
    })
  }
  catch (cause) {
    console.error('[api] calendar failed', cause)
    return noStore('数据读取失败', 503)
  }
}
