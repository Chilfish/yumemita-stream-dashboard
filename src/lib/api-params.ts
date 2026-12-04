/**
 * `/api/*` 查询参数的共用解析。
 *
 * 接口面向 Agent：参数非法时直接报错并带字段名，不静默回退——下游拿到
 * 看似有效的响应却以为筛选生效，比返回 400 更难排查。
 */

const ID_PATTERN = /^[A-Za-z0-9_-]+$/

export interface ParsedApiInteger {
  value: number
  error: string | null
}

export function parseApiInteger(
  raw: string | null,
  fallback: number,
  field: string,
  min: number,
  max: number,
): ParsedApiInteger {
  if (raw == null || raw.trim() === '') return { value: fallback, error: null }
  if (!/^\d+$/.test(raw.trim())) {
    return { value: fallback, error: `${field} 必须是整数` }
  }
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return { value: fallback, error: `${field} 必须在 ${min}–${max} 之间` }
  }
  return { value, error: null }
}

export interface ParsedApiIds {
  ids: string[]
  error: string | null
}

/** 同名参数可重复，也可用逗号分隔；保持首次出现的顺序并去重。 */
export function parseApiIds(
  searchParams: URLSearchParams,
  names: readonly string[],
  field: string,
  max: number,
): ParsedApiIds {
  const ids: string[] = []
  for (const name of names) {
    for (const value of searchParams.getAll(name)) {
      for (const part of value.split(',')) {
        const id = part.trim()
        if (!id) continue
        if (!ID_PATTERN.test(id)) {
          return { ids: [], error: `${field} 包含非法 id：${id}` }
        }
        if (!ids.includes(id)) ids.push(id)
      }
    }
  }
  if (ids.length > max) {
    return { ids: [], error: `${field} 最多 ${max} 个` }
  }
  return { ids, error: null }
}
