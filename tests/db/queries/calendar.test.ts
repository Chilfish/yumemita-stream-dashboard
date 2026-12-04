import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { buildScheduleWhere } from "@/db/queries/calendar";

const dialect = new PgDialect();

function render(includeUndated?: boolean) {
  const where = buildScheduleWhere({
    from: "2026-12-01",
    to: "2026-12-31",
    includeUndated,
  });
  return dialect.sqlToQuery(where!);
}

describe("buildScheduleWhere", () => {
  it("日期闭区间 + 无日期但精确时间命中", () => {
    const { sql, params } = render();
    expect(sql).toContain(">=");
    expect(sql).toContain("<=");
    expect(sql).toContain("is null");
    expect(params).toContain("2026-12-01");
    expect(params).toContain("2026-12-31");
  });

  it("默认带无日期也无时间的旧行，includeUndated=false 时去掉这一支", () => {
    const withUndated = render();
    const withoutUndated = render(false);
    // 完全无日期的那一支表现为 `scheduled_at is null`。
    expect(withUndated.sql).toContain('"scheduled_at" is null');
    expect(withoutUndated.sql).not.toContain('"scheduled_at" is null');
  });

  it("datasetId 追加 owner 条件", () => {
    const where = buildScheduleWhere({ from: "2026-12-01", to: "2026-12-31", datasetId: "yuno" });
    const { params } = dialect.sqlToQuery(where!);
    expect(params).toContain("yuno");
  });
});
