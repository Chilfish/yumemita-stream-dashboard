# Changelog

## 未发布

### 工程

- **新增 `/api/calendar` 日历事件接口**：`GET /api/calendar` 按 JST 日期窗口返回已结束场次与未来日程合并后的事件流，与日历页同一取数与匹配口径。参数 `from` / `to`（默认今天 −7 天到 +60 天，跨度 ≤ 400 天）、`member`（逗号分隔）、`includeCancelled`、`includeUndated`、`limit` / `offset`；响应 `{ schema, query, total, count, nextOffset, now, events }`，每项带派生 `state`、`source` 与 `links.page`。非法参数 400 并带字段名，缓存 tag 为 `schedule` + `group`。新增 `/schemas/calendar.v1.json` 并登记进 `llms.txt`；`/api/streams` 的成员 / 整数解析抽到 `src/lib/api-params.ts` 共用。
- **给 Claude Code 加 `CLAUDE.md` 与 `.claude/skills` 符号链接**：两者分别指向 `AGENTS.md` 与 `.agents/skills`，Agent 约定与技能只有一份源文件。`.claude` 保持实体目录，只链接 `skills`，之后放 `settings.json` / `agents/` 不用改结构。Windows 贡献者需要 `git config core.symlinks true` 与开发者模式，说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- **lint / typecheck 清零，oxlint 配置收口**：删掉组首页信息密度改造后遗留的未使用导入、变量与排行代码，`Missing` 占位抽成 `primitives/missing-value.tsx`，`FormEvent` 换成 `SubmitEvent`，`document.execCommand` 退路改为局部类型断言以避开 TS 6 废弃提示。`.oxlintrc.json` 把 `correctness` 升为 error 并加 `maxWarnings: 0`，补 `import` 插件，显式关闭自动 JSX runtime 下无效的 `react/react-in-jsx-scope`。`bun run lint` 与 `bun run typecheck` 均 0 告警。
- **本地基建迁到 `@chilfish/devkit@0.2.0`，环境按文件分层**：`*_ONLINE` 后缀与 `readOnlineTarget` / `applyOnlineEnv` 在 0.2.0 被移除。现在 `.dev.vars` 是 base，`LOCAL=1` 叠加 `.dev.vars.dev`、`LOCAL=0` 叠加 `.dev.vars.prod`，后读的覆盖先读的、进程环境优先。`publish sync` / `data refetch` / `data official` 的线上目标改由 `scripts/lib/online-env.ts` 读 `.dev.vars.prod`，执行期间仍强制 `LOCAL=0` 并清掉本机端点；缺文件或指向 localhost 时以配置错误（退出码 3）拒绝。新增 `.dev.vars.prod.example`，`.dev.vars` / `.dev.vars.dev` / `.dev.vars.prod` 一起进 `.gitignore`。本地环境文件已迁移，线上地址与原 `DATABASE_URL_ONLINE` 完全一致。
- **批处理并发统一走 devkit pipeline**：新增 `scripts/lib/pool.ts`，`runPool(items, concurrency, task, options)` 建在 `@chilfish/devkit/pipeline` 上——有界并发、单项失败只记录并聚合、可选 `retries` / `timeoutMs` / 自定义 `key` / `onFailure`。替换掉 `object-storage.ts`、`data/fetch.ts`、`data/danmaku.ts`、`data/vstats.ts`、`validate/data.ts`、`oneoff/backfill-author-id.ts`、`oneoff/backfill-owner-chats.ts` 里各自手写的 worker 循环；`data/vstats.ts` 的 300ms 请求间隔保留在任务内。约定与调用点见 [concurrency.md](docs/engineering/concurrency.md)，新增 `tests/scripts/lib/pool.test.ts` 覆盖并发上限、失败聚合、重试与 key。
- **本地基建迁到 `@chilfish/devkit@0.1.4`**：CLI runtime / envelope / exit / logger、环境加载、本地 Postgres 与 `/sql` 代理、SILO 编排改走包入口，删除 `scripts/lib/cli/*`、`env.ts`、`online-env.ts`、`local-config.ts`、`dev-services.ts`、`dev-silo.ts` 与 `scripts/commands/dev/*`。新增 `scripts/dev.config.ts`；`dev` 组由 `createDevCommands` 生成，`describe --json` 与改造前一致。0.1.2–0.1.4 依次修复代理入口、Windows shim 启动与 endpoint 覆盖，本地 `bun run dev` 全链路已验证。
- **SEO / 性能一轮修复**（来自 [线上站点审计](docs/research/seo-audit-2026-11-15.md)）：`http://` 现在 301 到 `https://`（中间件，localhost 豁免），HTTPS 响应补 `Strict-Transport-Security`，`text/*` 响应补 `charset=utf-8`；首页结构化数据补 `Organization`、成员页补 `Person`；`/about` 与 `/calendar` 补 `og:image`；单场页标题截断收紧到 60 字内；`--tertiary-label` 与侧栏前景色压深，消除 19 处对比度不达标。
- **移除自托管 CJK 字体**：`@fontsource-variable/noto-sans-sc` 带 101 个 woff2 子集共 4.29 MB，首页命中 48 个即 2.36 MB（占整页载荷 69%）。中日文改走系统字体栈，拉丁与数字仍用自托管 Noto Sans。构建产物 `@font-face` 101 → 8，CSS 未压缩 390 KB → 282 KB。
- **单场重抓一条命令**：新增 `bun run ymmt data refetch <链接|ID>`，解析 YouTube 链接/视频 ID 后按本地 pack 或频道 ID 找到成员，串起重抓素材 → 重建 datapack → 本地 ingest → 线上 ingest → 定向 verify → publish data → purge，默认同时覆盖本地与线上（`--no-online` 只改本地）。线上环境切换由 `@chilfish/devkit/env` 提供，与 `publish sync` 共用。
- **修 `data fetch` 的取反开关**：`--no-publish` / `--no-build` / `--no-restore` / `--no-cookies` 此前读错 commander 的存储键，传了也会照常执行；现在按 `x === false` 判断。`db verify --ids` 的 `dataset_insights` 对比改为始终用全量 pack 重算，不再必然报差异。
- **无回放场次不再误判为直播中**：部分场次 YouTube 根本没保留回放聊天，watch 页没有 `liveChatRenderer`（`isReplay` 取不到），只有 `Live chat replay is not available for this video.`。回放采集此前只看 `isReplay`，`null` 被当成「还在直播」，`data danmaku` 报「直播尚未结束」且不写哨兵，每轮都重试。新增 `isChatReplayUnavailable()`，这类场次返回 `no-replay`、写 `chat-unavailable.txt`，auto 模式也不再白跑一次 yt-dlp（字幕同样不存在）。见 [postmortem 004](docs/postmortem/004-chat-replay-unavailable.md)。
- **同日同时段多场日程**：`event_key` 支持序号（`manual:<date>-<slot>-2`、`-3`…）。同日同时段第二场直接再发一次 `POST` 即可，服务端按标题/时间判定是同一场还是新一场：同一场复用原键保持幂等，新一场顺延空序号，不再静默覆盖前一场。`PATCH` 改期保留序号，撞上已被另一场占用的时段返回 `409`。自动同步与对账改为「未认领 + video id 相容 + 开播时间最近」配对，同槽两条自动行各占一键，不会互相冲掉 `video_id`。
- **cookie 缓存每次运行重新导出**：浏览器会轮换 `__Secure-*PSIDTS`，`~/yt-cookies.txt` 长期复用后会命中 YouTube bot 检查（同一时刻 `--cookies-from-browser` 却正常）。`resolveCookies` 现在每次运行先导出、导出失败才退回旧缓存，`--refresh-cookies` 移除；顺带修掉 `--no-cookies` 仍把浏览器 cookie 传给 yt-dlp。
- **R2 迁到独立桶 `yumemita-data`**：封面、表情、逐字稿正文与 `archive/` 从共享 `static` 桶（前缀 `stream-dashboard`）复制到新桶的桶根，不再有公共前缀；`publish:data` / `publish:transcripts` 默认写入新桶，Worker 的 `r2_buckets` binding 读到的 `transcripts.r2_key` 可直接命中。
- **`.md` 封面地址修正**：frontmatter 的 `image` 改用 `PUBLIC_R2_BASE` 拼绝对地址，不再拼成站内 `/thumbs/...`（会 404）。
- **缓存失效补齐**：`daily-update` 与 `purge-cache --dataset` 在成员有新增场次时同时失效 `gallery`，全组相册不再等 TTL 自然过期。
- **dashboard 组件按领域重组**：59 个平铺文件拆到 `contexts/`、`primitives/`、`shell/` 与 10 个领域目录，页面外壳只做组合；新增 [component-organization.md](docs/engineering/component-organization.md) 约定分层、依赖方向与拆分门槛。
- **按路由拆岛屿（B42）**：`dataset-page` / `group-page` 两个入口静态引入了全部视图，单场页会连日历、相册、趋势一起下载。现拆成 `dataset-shell` / `group-shell` 壳层加 `views/*-app.tsx` 的 13 个路由入口，13 个 `.astro` 各自指向自己的视图。`dataset-page`（311 KB）与 `group-page`（125 KB）两个巨石 chunk 消失，单场页 `unused-javascript` 184 → 99 KiB。不用 `React.lazy`，因为 SSR 会输出 Suspense fallback 丢掉正文。
- **单场页逐字稿首屏服务端渲染**：`?view=transcript` 的正文原本要等 `client:idle` 水合后才请求，线上 LCP 5.0 s。现在首屏是逐字稿时由服务端读 R2 并作为 `initialTranscript` 传给岛屿，水合后不再重复发 `/api/transcripts`；会限场次仍走带访问参数的客户端路径。净多传约 10 KB gzip，换来正文进入首字节。
- **站内跳转不再丢主题**：ClientRouter 换页会用服务端输出的 `<html>` 属性覆盖运行时加上的 `light` / `dark`，`ThemeProvider` 的 effect 因值未变不会重跑，深色被抹掉。主题应用收成 `applyTheme()`，首屏执行一次并挂到 `astro:after-swap` 重放；该事件在 DOM 交换后同步触发，不会闪。
- **构建期 404 / 500 不再有 `Astro.request.headers` 警告**：预渲染页也会跑 middleware，`hasAdminSession()` 里的 `cookies.get()` 会读 request headers。改为 `context.isPrerendered` 时直接跳过会话解析，静态 HTML 本来不带会话状态。
- **重复类串收成组件**：按 Tailwind 官方的 reusing styles，把筛选 chip、区块标题、列表区块表面分别收进 `filter-chip.tsx` 与 `section.tsx` 的 `SectionHeading` / `SectionCard`，差异项走 `className`；输出与改前逐 token 相同。调研与取舍见 [ssr-html-classname-weight.md](docs/research/ssr-html-classname-weight.md)。

### 文档

- **AGENTS.md 精简为入口文件**：236 → 57 行，只保留项目一句话、先读入口、强制规范、技术约束与工作流；任务意图 → 文件移到 [docs/engineering/code-map.md](docs/engineering/code-map.md)，取舍依据见 [docs/research/agents-md-structure.md](docs/research/agents-md-structure.md)。
- 新增 [docs/research/ai-generated-ui-density.md](docs/research/ai-generated-ui-density.md)：AI 生成界面信息密度问题的外部观察、机制分析、组首页案例与规避方法。
- 新增 [docs/ui-design/information-density.md](docs/ui-design/information-density.md)：一屏一个焦点、四个冗余信号与生成后的删除清单；同步 `AGENTS.md`、UI 规范、文案规范、postmortem 基线雷区、PR 模板与审查清单。
- 文档不再写死总场次与 sitemap 条数（本地 pack、数据库与 CDN 会短时不一致），统一改为「以数据库为准」并给出计算公式。
- **文档清理**：已完成的迁移、数据库优化、UI 重构、逐字稿索引、状态机整改、分享卡片与产品方向方案移入 `docs/archive/`；`planning/backlog.md` 只保留未完成项，已完成条目不再堆积。

- 按模板 `starter-astro-react` 的文档规范重组 `docs/`：拆成 `requirements/`、`planning/`、`engineering/`、`data/`、`ui-design/`、`postmortem/`、`reviews/`、`development-log/`、`archive/`；根目录只保留 `README.md` 与 `writing-style.md`，`docs/README.md` 作为唯一入口。
- 新增 [docs/archive/astro-ssr-migration.md](docs/archive/astro-ssr-migration.md)：Astro 7 + Cloudflare Workers + PostgreSQL + R2 的完整迁移方案，含数据模型、ingest、`.md` Agent 路由、缓存失效与发布流程（已归档）。
- 新增需求规格、用户故事、工程规范、设计系统、postmortem / reviews 模板、开发日志与归档索引；移动 `architecture` / `data-model` / `deployment` 等旧文档并更新全仓链接。
- 新增根目录 `AGENTS.md` 与 `.github/PULL_REQUEST_TEMPLATE.md`。

### 数据

- **`bangdream` 改为手动添加**：`filtered` 从未接进 `data fetch`，`data update` 把母频道 423 场全判为新场次并开始拉元信息；现在 `sync: "manual"`，每日不自动抓取、不回补历史，新增场次用 `data official --dataset bangdream --participants …`。见 [official-channels.md §9.6](docs/planning/official-channels.md)。
- **频道专属表情入库**：归一化把本场频道表情写成 `danmaku/emoji_<videoId>.json`，pack 新增 `chat.emojis` 与 `paid.superchats[].emojis`。新增 `fetch:emoji`：合并 `data/emoji-<datasetId>.html`（频道）、`data/emoji-youtube.html`（YouTube 全局）与 pack 里的图片地址，镜像到 `data/<datasetId>/emoji/`，并写 `index.json`（id → 名称）。表情是静态资源，手动跑一次 `fetch:emoji` + `publish:data` 即可，不进每日流水线；频道表情发布到 `<base>/emojis/<datasetId>/`，`UCksz…` 全局表情按 scope 单独放 `<base>/emojis/youtube/`，不重复复制。旧 pack 不需要重抓弹幕。
- **SC 币种不再丢**：金额解析改为「第一个数字之前的前缀即币种」，不再维护白名单。此前 `MX$` / `SGD` / `MYR` / `THB` / `IDR` / `ARS` / `R$` / `₱` / `₪` / `CA$` / `₫` 这些格式只会计入 SC 条数、不进 `paid.superchats` 与 `scTotalsByCurrency`（614 份 jsonl 里有 27 笔）。页面补上对应币种名称。
- 归一化 skipped 按 renderer 类型计数并打印，未收录的事件类型（Q&A、mode change、auto-mod…）不再吞成一个总数。
- **会员里程碑文案落进 jsonl**：`headerSubtext`（如 `Welcome to …`）现在随归一化写入 `msg.header`，不再依赖原始 `.live_chat.json`；`fetch-danmaku` 默认删原始档后重建也不会丢，旧 jsonl 仍回退原始档。
- **赠送会员入账**：`live_chat` 归一化补上 `liveChatSponsorshipsGiftPurchaseAnnouncementRenderer` / `GiftRedemptionAnnouncementRenderer`，输出 `kind: 'gift'`（带 `giftCount`）与 `kind: 'giftRedemption'`；pack 新增 `chat.byKind.gift` 与 `paid.gifts[]`（赠送方 / 个数 / 原文），领取赠礼并入 `membership` 与 `paid.memberships`（`header` 为 `received a gift membership by …`）。之前这两类事件在归一化阶段就被丢弃，`Sent 50 … gift memberships` 整场都不进库。旧场次需重抓弹幕才会补齐。
- **datapack schema v2**：新增全量 `chat.authors` / `chat.wordCounts` 与 `topAuthors[].authorId`，跨场词频/发言者由“Top 榜单相加”改为发布时精确重扫；v1 pack 逐场回退，`insights.totals.aggregation` 标明 `full` / `partial` / `top-lists` 与覆盖率。
- 三种模式并存：全量时显示“精确聚合”，部分重建时显示“精确覆盖 X/Y 场”，全 v1 时提示“榜单相加”。
- `publish:data` 由 v2 pack 额外派生 `<dataset>/authors.json`（作者 → 场次索引），为观众重叠预留；任一场仍是 v1 时跳过并在日志里提示。
- 归档侧弹幕归一化补 `authorId`（`authorExternalChannelId`），显示名改名/重名不再影响作者合并。
- 新增 `scripts/missing-danmaku.ts` / `scripts/fetch-danmaku.ts` / `scripts/enrich-chat.ts`：只补缺失场次的 `live_chat` 回放并升级为 v2，不重抓 meta / 评论 / VSTATS；支持 `--shard i/n` 多实例并行、断点续跑与无回放标记。
- 新增 `verify:data`：校验 v2 不变量（authors 求和 / uniqueAuthors / insights 重算 / coverage / authors.json），`--remote` 直接对比对象存储内容，能发现“只传了一部分 dataset”的发布问题。
- 新增 `scripts/backfill-author-id.ts` + `scripts/enrich-chat.ts --force`：用原始 `live_chat.json` 给 1242 份旧 jsonl 补 `authorId`，修复同一发言人被拆成 `id:` / `name:` 两行；修复后 4 个全量 dataset 的同名拆分从 410/639/635/1258 降到 0。
- 数据集扩展为 5 位成员：宮永ののか、仲町あられ、峰月律、藤都子、千石ユノ，合计 **1891 场**（2023-11-18 – 2026-10-29）：nonoka 287、arale 505、ritsu 339、miyako 321、yuno 439。
- 五位成员都按频道顺序补齐历史场次（同名去重、保留正片）；当前 manifest 没有待抓场次。
- 新增 [docs/data/data-progress.md](docs/data/data-progress.md)：五位成员的抓取进度、nonoka 批次记录、跳过判定、下一批候选。
- 词频剔除英文虚词、寒暄词与纯符号噪声（`said` / `hi` / `the` / `ーーーー` …）：分词与页面聚合共用 `src/lib/words.ts` 的停用词/噪声表；旧 pack 里残留的这类词在单场页与跨场聚合展示时也会过滤。
- **表记ゆれ归一**：`ww` / `ｗｗ` / `笑笑` / `草` 统一记作 `www`；`かわいい` / `可愛い`、`たすかる` / `助かる`、`ヤバ` / `ヤバイ` 等常见写法合并到规范词形，纯拉丁词小写，全半角走 NFKC。单场「高频词」不再被同一句话的不同写法拆成多条；历史 `stream_words` 行在 SQL 汇总时按同一份别名表合并，不必先全量重写。
- **归档弹幕改走 InnerTube 回放**：新增 `scripts/lib/live-chat-collect.ts`，用 watch 页 token 翻 `get_live_chat_replay`，消息 / 事件 / 频道表情与实时采集同一套字段；`fetch:danmaku` 新增 `--video` 与 `--engine`（默认 InnerTube，无回放时回退 yt-dlp），`fetch:live-chat` 对已结束场次自动抓完整回放。回放支持断点续跑，并与旧 yt-dlp jsonl 按 `rendererId` / 内容双键合并；被删除 / 封禁账号的历史消息只在 yt-dlp 字幕档里。

### 界面

- **评论区时间码可跳转**：评论里的裸时间码（`7:20 アナタボシ`、`1:09:12 とくべチュ`、`41:16 | 43:26`、`0:01-2:35`、表情短码之后的 `:_kuma:07:19`）渲染成指向原视频 `&t=<秒>` 的链接；`午後8:16` 这类墙钟时间、字母粘连与越界写法不识别；简介里的时间码按需求保持原样。`.md` 视图同步输出链接。
- 日程维护列表对同日同时段的第 2 场起标注「· 第 N 场」，两行不再都只显示「晚上」。
- **逐字稿附录默认折叠**：附录标题与格式说明保留，中日对照字幕改用 `Collapsible` 收起，点「展开字幕（N 条）」才挂载；语言开关移入展开区，收起时不再占页头一行；目录点附录小节会先展开再滚动到落点。
- **直播中状态最多保留开播后 1 小时**：直播预定与日历不再按预计时长推算结束，超过窗口且未入库时转为「待补录」；开播前 15 分钟的提前量保留。
- **单场付费页 SC 明细窄屏改堆叠列表**：`md` 以下每笔 SC 拆成「时间 + 金额 / 作者 / 留言」三行，长留言换行不截断；桌面表格保持不变，时间链接与留言渲染由同一组件复用。
- **组首页信息克制**：删除与 Hero / 成员面板重复的脉冲、最近更新与成员入口区块，以及重复指标、口径脚注与自证式导航；规则见 [information-density.md](docs/ui-design/information-density.md)。
- 单场「弹幕与词」的表情榜改用图片渲染（频道表情按 id 取对象存储，Unicode 表情仍显示字符）；付费页的 SC 留言也会显示留言里的表情。
- **封面层**：`fetch:thumbs` 把 YouTube 封面镜像到本地并随 `publish:data` 上传；首页最近一场、最近场次、单场页与相册统一 16:9 渲染，缺图走成员色兜底。
- **相册页**：`/:datasetId/gallery`，按 JST 自然月分组的封面墙，懒加载、`?order=` 可分享；侧栏与移动端标签栏新增入口。
- **组首页**：`/` 跨成员首屏：近 7 天 / 本月脉冲、最近一场焦点、跨成员最近更新与按成员进入；单个成员 manifest 加载失败时跳过并提示，不阻塞其余成员。
- **全组相册**：`/gallery` 把相册扩展为跨成员时间线，`?member=` / `?type=` / `?order=` 写进 URL，成员与内容类型筛选带实时计数。
- **全员对比**：`/compare` 按同一月份区间与内容类型横向对比五位成员的场次、平均同接、弹幕密度与 SC 强度；`?members=` / `?type=` / `?months=` 可分享，样本不足会标注，筛选在客户端即时重算。
- **组首页成员活跃**：成员榜支持场次 / 时长 / 弹幕 / SC / 平均同接切换；近 100 天出勤改为按周排列的迷你日历（周一在上、每 4 周日期标签），窄屏 2 列、桌面 5 列；最近更新可展开到 20 条并显示每分钟弹幕趋势。
- **逐字稿**：`content/transcripts/<datasetId>/<videoId>.md` 手写 Markdown，`publish:transcripts` 上传后运行时渲染；单场页按需出现「逐字稿」分段，带目录、时间戳跳 YouTube，索引页 `/:datasetId/transcripts`。
- 单场页页头改为「标题 + 右侧 16:9 封面」网格；移动端分段控件改为容器内横向滚动，避免页面横向溢出。
- 成员色拆成两个 token：`--member-color` 保留 `data-sources.json` 里的品牌原色（图表、色点、色条），
  `--member-ink` 用对比度达标的加深色（小号文字、焦点环）。浅色主题下 `#ffcb5b` 不再被压成棕色。
- 首页重排为四层：页面头 → 规模指标条 → 最近一场 / 本月 / 全期记录 → 最近场次 → 更新日历。
  规模指标从页头的一组小字提为 24px 数字条；最近一场只保留 3 个主指标，其余降为一行次级读数。
- 内容构成、全期高频词/发言者、典型节奏曲线移到趋势页；首页不再与趋势页重复堆叠分析块。
- 趋势页两张表升级：月度明细与内容类型对比可按列排序（表头带 `aria-sort`），月度明细新增「当前指标环比」列与全期合计行；
  内容类型对比把占比画成行内色条、加粗各列最高值；两表窄屏在面板内横向滚动并吸附首列，表内容与面板标题对齐。
- 修复横向溢出：`SidebarInset` 是 `w-full` 的 flex item，自动最小宽度把它撑到内容固有宽度；
  图表 SVG 的测量宽度也会回灌父级 min-content。现在主列加 `min-w-0`，图表容器用
  `contain: inline-size` 隔离。
- 更新日历渲染后自动滚到最近月份，首屏先看到近期活跃度。
- 新增 `--text-stat`（24/30，600）与 `--text-stat-sm`（18/22）字阶，用于规模指标、最近一场主指标与单场指标网格。
- **字体统一为自托管 Noto Sans + Noto Sans SC**：中 / 英 / 日同族，数值继续用同族 `tabular-nums`；
  不再依赖系统栈（Windows 上 Segoe UI + 微软雅黑 + Yu Gothic 混排的字重与基线跳动消失）。
- **字阶改为手机优先**：字阶令牌搬到非 `inline` 的 `@theme`，由 `<48rem` 的 `:root` 覆盖，
  `text-body` / `text-footnote` / `text-caption` 在手机上分别提升到 15 / 13 / 12px。
- 图表响应式：数据点密集的图（月度趋势、逐分钟、时间轴、场次柱状）在窄屏按数据点给保底绘图宽度并横向滚动，
  右缘淡出提示可滑动，不再把 36 个月压进 360px；高度不压缩，绘图区留白按 0.78 收紧，刻度按容器宽度取点。
  图表刻度统一用 `caption` 字阶，不再写 9/10px 字面量。
- 场次与「最近场次」在窄屏改为两行式列表（日期/类型/时长 → 标题 → 平均/峰值/弹幕/SC），不再横向滚动看半截标题；
  工具栏补手机端「排序」菜单（类型 + 升降序），状态照常写回 URL。
- 移动端交互：底部标签栏按 HIG 重做（图标 22px、标签 11px、仅用着色标记选中），面板头与图表头在窄屏改为纵向堆叠。
- 清理写死的 px：内容最大宽、表格最小宽、滚动区高度、对比页侧栏、单场指标列宽改为 rem 或视口单位。
- **动效**：路由切换只给内容区淡入、单场子视图互换、折线自绘与柱子生长、按钮按压反馈、封面解码后淡入、顶栏滚动阴影；主题切换用 View Transitions 交叉淡入。`prefers-reduced-motion` 下位移与缩放全部降级。
- **说明页注脚**：补充项目地址、作者 Bilibili、问题反馈入口，以及非官方项目 / 数据来源 / 版权 / 技术栈声明。

### 工程

- **SEO**：路由从 hash 改为真实路径（`createBrowserRouter` + `basename`），旧 `#/...` 链接由 `index.html` 内联脚本改写；`vercel.json` 增加 SPA rewrite。新增 `src/lib/seo.ts`（`buildSeo` / `buildSitemap` 纯函数）与 `useSeo`，统一每页 title / description / canonical / OG / JSON-LD；`scripts/generate-seo.ts` 在构建时为组首页、全组相册、每位成员的 6 个栏目页与 1891 个单场页生成静态 head 和 `<noscript>` 摘要，并输出 `sitemap.xml` / `robots.txt`；`verify:seo` 进 CI。对比页与未知路径 noindex，canonical 丢弃 query。
- **代理出口改为日本优先**：`mihomo-config.ts` 不再写死只留香港节点，按 `MIHOMO_REGION`（默认 `日本,香港`）挑选地区，工作流显式设 `日本,香港`。出口地区要跟 `YT_COOKIES` 的签发地区一致，日本 cookie 配香港出口正是这次 100% 撞 bot 检查的原因。
- **`export-yt-cookies` 只导 YouTube**：新增 `--domains`（默认 `youtube.com,google.com`），浏览器 profile 里 bilibili / pixiv / tiktok 等站的会话不再被塞进 CI secret；导出体积从 28 KB 降到 8 KB。导出前会删掉旧文件，避免上次裁剪坏了导致 yt-dlp 拒绝读写。
- **cookie 缓存统一到 `~/yt-cookies.txt`**：新增 `scripts/lib/yt-cookies.ts`，`fetch-streams` / `fetch-danmaku` / `fetch-live-chat` / `daily-update` / `backfill-owner-chats` 默认复用缓存，缺失时自动从 Firefox 导出；`--refresh-cookies` 强制刷新、`--no-cookies` 匿名、`--cookie-cache` 换路径。顺带修掉两处解析问题：`#HttpOnly_` 被当注释导致 SID 丢失；把 google.com cookie 发给 watch 页会触发没有 `ytInitialData` 的降级页，现只发 youtube.com。
- **定时任务抗 bot 检查**：`data.yml` 增加 `bgutil-ytdlp-pot-provider` 插件 + 本地 `4416` 令牌容器，cookie 与 PO token 同时具备；新增 `Check YouTube access` 预检（出口 IP/地区、PO token 提供者、cookie 是否失效，读不到直接在报错处停下）。`fetch-streams` 不再吞掉元信息失败——bot 检查计入失败并触发 `Data update failed` issue，会员限定降级为跳过；同时去掉 `--no-warnings`，失败时能看到 cookie / PO token 的真实提示。

- **封面管线**：新增 `fetch:thumbs`（`maxresdefault` → `mqdefault`、并发、重试、单张失败跳过），`publish:data` 按 thumbs → pack → manifest/insights → index 上传，沿用增量发布进度。
- **封面变体**：`fetch:thumbs` 用 `Bun.Image` 额外编码 480 / 960 / 1280w 的 WebP（480w 约 24 KB，原图约 144 KB），已有原图时自动补齐；`StreamCover` 用 `srcset` + `sizes` 由浏览器选档，变体缺失时退回原图。发布脚本把变体与 `Content-Type: image/webp` 一起上传，缺变体只警告。对象存储侧的长缓存规则见 [docs/engineering/deployment.md](docs/engineering/deployment.md) 的「封面与变体」。
- **逐字稿管线**：新增 `transcript:new` / `transcript:import` / `publish:transcripts`；正文先传、索引最后写，单篇失败不阻塞；离线回退到构建期 Markdown 快照。
- **数据发布即生效**：`publish:data` 现在同时生成并最后上传根 `index.json`；页面启动时直接从对象存储读
  `index.json` / `manifest.json` / `insights.json` / datapack，发布后刷新即可，不需要重新构建前端。
  manifest / insights 用索引的 `generatedAt` 做版本参数，绕开 CDN 旧缓存。
- `sync:data` 改为只生成 `public/data/` 兜底快照（远端 index 可用时原样复用）；`validate:data --remote`
  同时校验根 `index.json`。
- **数据源迁到对象存储**：manifest / insights / datapack 全部放 R2，git 里只保留 `data-sources.json`。
- 新增 `bun run ymmt publish data`：以本地 pack 为唯一真源，派生 manifest + insights 后先传 pack、再传索引，
  避免索引指向不存在的文件；`--no-upload` 可只生成本地文件。
- `sync:data` 支持从 `VITE_DATAPACK_BASE` 拉 manifest/insights，带 `node_modules/.cache` 缓存兜底；
  没配地址时回退本地 `data/` 暂存区。
- `validate:data --remote` 逐条 HEAD 校验对象存储上的 index / manifest / insights / datapack。
- 新增 `vercel.json`（缓存头）与 `.env.example`。
- `publish:data` 支持 `R2_PREFIX`：对象写进桶内指定前缀，`VITE_DATAPACK_BASE` 指向同一前缀。
- 上传改用 Bun 原生 `S3Client`，移除 `aws4fetch` 依赖。
- 依赖升级：`lucide-react` 1.64、`@types/node` 26.6.6、Bun 1.4.4；GitHub Actions 的 checkout / setup-node / upload-artifact 升到 v7。
- 移除 GitHub Pages 部署 workflow（`.github/workflows/deploy.yml`），部署迁到 Vercel。
- 修复：`data/.gitignore` 的全忽略规则导致 232 份 datapack 从未被提交，远端构建缺数据。

- `scripts/stream-datapack.ts` 接入 `data-sources.json`：按 `channel_id` 匹配 dataset，直接写
  `data/<id>/<videoId>.datapack.json` 并 upsert manifest；支持一次传入多个会话目录。
- manifest 摘要抽到 `scripts/lib/dataset-manifest.ts`，与 `add-datapack.mjs` 共用。

### 文档

- 重写 README：补线上地址、成员场次表，功能按页面重组，截图换成线上版本。
- 新增 [docs/writing-style.md](docs/writing-style.md)：语气、用词、术语表与提交前检查表；`docs/README.md`、`CONTRIBUTING.md` 同步引用。
- 按规范清理文档与界面文案里的口号式对偶、英文标语和设计黑话。
- 文档里的路由写法统一为真实路径，删掉已失效的设计截图引用；`docs/README.md` 增加「文档即为事实」约定。
- 补 MIT [LICENSE](LICENSE)、[SECURITY.md](SECURITY.md)、[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)；[NOTICE.md](NOTICE.md) 更新代码许可说明，`package.json` 增加 `license` 字段。

## 0.1.0 — 2026-10-28

首个可用版本。

### 数据

- 内置 `nonoka`（宮永ののか）最近 30 场直播的归一化 datapack（2026-08-10 – 2026-10-22）。
- `data/` 作为源数据随仓库提交；`public/data/` 由 `sync:data` 生成。
- 提供 `add:datapack` / `validate:data` 脚本。

### 页面

- 总览：KPI、每场同接、SC 币种构成、弹幕浓度散点、全月高频词/发言者、最近场次。
- 单场：逐分钟弹幕 + SC、每 10 分钟分布、SC 全表、Top 词/发言者、徽章、评论区。
- 对比：最多 4 场，逐分钟叠加 + 指标对比表。
- 数据表：搜索、排序、仅有 VSTATS 筛选、CSV 导出。
- 说明：口径、限制、更新方式。
- 深浅色主题、响应式布局、多 dataset 选择器。

### 工程

- React 19 + Vite + TypeScript + Tailwind CSS v4 + coss ui + D3。
- Vitest 单元测试（格式化、聚合）。
- oxlint、`bun run check` / `bun run ci`。
- GitHub Actions CI。
- 文档：架构、数据模型、加数据、开发、部署、排错、路线图。
