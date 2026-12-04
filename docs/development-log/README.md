# 开发日志（Development Log）

按天记录开发过程。每天一个文件 `YYYY-MM-DD.md`，新日期在前。

> 跨天的工作拆到不同文件；同一天多条记录用 `##` 分节。开发中发现的 Bug 模式同步到 [postmortem](../postmortem/README.md) 索引。

## 记录约定

- 文件名 `YYYY-MM-DD.md`，首行 `# YYYY-MM-DD`。
- 一天内多条变更用 `## 主题` 分节，按时间顺序排列。
- 每节写清：做了什么、为什么这样做、验证命令与结果、踩到的坑、未完成项。
- 决策链接到 ADR / postmortem / review；实现链接到 commit hash。
- 不写流水账，不把计划写成已完成；未完成项放 [backlog](../planning/backlog.md) 或阶段方案。
- 文档与界面文案按 [writing-style.md](../writing-style.md)。

## 索引

| 日期 | 主题 | 状态 |
| --- | --- | --- |
| 2026-12-04 | 新增日历事件接口 `/api/calendar`，与场次搜索同一套参数与 schema 约定 | ✅ |
| 2026-12-01 | 给 Claude Code 加 `CLAUDE.md` 与 `.claude/skills` 符号链接，与 `AGENTS.md` / `.agents/skills` 共用一份 | ✅ |
| 2026-12-01 | 日程标题锁定 `title_locked`：人工译名不再被频道同步覆盖 | 🚧 代码与本地迁移完成；线上迁移待确认 |
| 2026-11-24 | 修 CI：`db pull` 误用 devkit 已删的 `readOnlineTarget`；`db pull` 线上增量同步到本机；anon-tweet 技能改用 TS CLI | ✅ |
| 2026-11-18 | Worker 入口按 UA 拦截 AI 训练抓取机器人（Meta / GPTBot / CCBot 等），搜索索引类放行 | ✅ 本地验证 403/200，待部署复核 |
| 2026-11-15 | 用 claude-seo 审计线上站点：http 不跳 https、图库 HTML 超 2 MB 等 | ✅ 结论入 research，待办 B38 |
| 2026-11-10 | 逐字稿附录字幕默认折叠；目录跳转自动展开 | ✅ |
| 2026-11-09 | 单场付费页 SC 明细窄屏改堆叠列表 | ✅ |
| 2026-11-08 | 录入本周日程；移动端标签栏换逐字稿入口；隐式状态机盘点与显式化 | ✅ 审查问题全部关闭 |
| 2026-11-07 | cookie 缓存每次运行重新导出：修复旧 jar 撞 bot 检查；`--no-cookies` 保持匿名 | ✅ |
| 2026-11-06 | 脚本层读写批量化；`LOCAL=1` 全本地开发；`sync:remote` 一键同步线上 | ✅ |
| 2026-11-05 | 修复 yt-dlp 字幕直播段 / 回放段重复：弹幕与 SC 去重 | ✅ |
| 2026-11-04 | 阶段 5：数据库差集、资产 / 逐字稿链路、客户端媒体清理与部署配置；开播前 / 直播中弹幕采集 | ✅ |
| 2026-11-03 | 文档体系重组；Astro + PostgreSQL 迁移方案 | ✅ |
