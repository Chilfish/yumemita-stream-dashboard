# 直播弹幕采集的部署选型：调度、运行时与落盘

> 调研日期：2026-12-01（JST）。回答一个问题：**没有 VPS 的前提下，等待室到直播结束这段的弹幕，怎么做到「开播就有人醒着、按秒级轮询、抓到即落库」。**
>
> 本文只讨论**采集侧**的服务端形态。展示侧（弹幕查看器该用什么搭）见 [danmaku-viewer-stack.md](./danmaku-viewer-stack.md)；现有链路、记录格式与数据量级见 [danmaku-viewer-design.md](./danmaku-viewer-design.md)。
>
> 标注约定：**【实测】** 来自本仓库代码或本机验证；**【官方文档】** 来自厂商文档（2026-12-01 抓取）；**【未确认】** 是我没有验证、需要实验才能定的东西。

## 一、结论摘要

- **存储不是问题，准时唤醒才是问题。** 直播期单场 1,300–5,200 条、极端 15,933 条【实测，见设计文档 §5.2】，落盘 1 MB 上下。真正的约束是：等待室那半小时的弹幕**事后补不回来**【实测，设计文档 §8】，所以「按时醒来」是硬需求，晚到即丢数据。
- **GitHub 自带的 cron 已经不能用。** 本仓库 2026-11-09 实测 GitHub `schedule` 会晚 5–6 小时，`data.yml` 因此改成只保留 `workflow_dispatch`【实测】。任何「靠 GHA 自带定时抓等待室」的方案直接排除。
- **调度器、轮询器、存储可以分在三处，不必同机。** 最省事的组合是：Cloudflare Worker Cron 当闹钟 → 触发 GHA job 跑现有采集器 → 写 Neon。核心采集代码一行不用改。
- **想做成纯 serverless 常驻，走 Cloudflare Workflows。** 限制核过一遍是对得上的：每实例 10,000 步、单步 30 s CPU、`step.sleep` 5 秒一次完全够用；代价是要把采集器的 IO 与轮询解耦，并且必须上 Workers Paid（免费档 10 ms CPU/次不够）。
- **SQLite 不能放在 R2 / S3 / NFS 上。** 这些对象存储没有 POSIX 锁与原子 rename，WAL 会坏。要用 SQLite 就必须有真实本地盘（Fly volume、DO SQLite、自建机）。而**实时这一段本来就轮不到 SQLite**——几千行数据 Neon 一张表足够；SQLite 是给历史归档（几百万行、整包下发）准备的。
- **两个硬约束不是选型能解决的**：① 会员限定场次依赖浏览器里的新鲜 cookie，任何服务器都拿不到；② 从机房 IP 轮询 InnerTube 是否被 bot 检查拦截，**【未确认】必须先用探针验证**。

## 二、把问题拆成三件事

直播期采集和「每日批量更新」的差别只有一条：**它必须在正确的时间醒着**。围绕这一点，可以拆成三个彼此独立、可以分别选型的子问题：

| # | 子问题 | 要求 | 失败后果 |
| --- | --- | --- | --- |
| ① | **唤醒** | 在开播前 ~30 分钟准确触发，误差分钟级以内 | 晚几小时 = 整个等待室丢失 |
| ② | **轮询** | 持续 1–4 小时，每 5–15 秒一次请求，中途不能断 | 断超过一个轮询周期 = 这段弹幕永久缺失 |
| ③ | **落盘** | 幂等、可续跑、写坏不重抓 | 重复写 / 丢写 = 数据不可信 |

三者可以不同机：闹钟在 Cloudflare，轮询在 GHA，数据写进 Neon——这是路线 A。也可以收敛到一处：Workflow 里每个 step 既当闹钟又当轮询，数据落在 DO SQLite——这是路线 B。

## 三、现状：本仓库已有的能力与硬约束

### 3.1 采集器本身是好的，但绑定在文件系统上

| 能力 | 位置 | 状态 |
| --- | --- | --- |
| 实时轮询 | `scripts/commands/data/live-chat.ts`（`pollChat` / 主循环） | 可用；支持 `--once`、`--max-hours`、Ctrl-C 续跑 |
| 回放翻页 | `scripts/lib/live-chat-collect.ts`（`collectReplay`） | 可用；直播结束后自动接管并合并实时档 |
| 归一化 | `scripts/lib/live-chat.ts` | 与回放共用同一套，六种 `kind`、十三种事件 |
| 去重 | `scripts/lib/danmaku-merge.ts`（`DanmakuKeySet`） | 带 `rendererId` 不塞内容键，边界处理正确 |
| 轮询间隔 | `scripts/lib/innertube-live.ts`（`pollDelayMs`） | 取平台 `timeoutMs`，夹到 `[1000, 15000] ms`，无值用 5000 ms |

**关键约束**：两处都直接依赖 Node 文件系统——`live-chat-collect.ts:18` 与 `live-chat.ts:25` 顶层 `import { appendFileSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'`；`innertube-live.ts:16` 也顶层引入了 `node:fs`（用于解析 cookie jar）。**任何跑在 Workers 里的方案，都要先把这三处挪开**（cookie jar 解析应归 `yt-cookies.ts`）。

### 3.2 cookie 是外部注入的，不是代码能解决的

- 每次运行默认重新从浏览器导出 cookie（`resolveCookies`，默认 `firefox`，缓存 `~/yt-cookies.txt` 兜底）【实测，`live-chat.ts:289` 附近注释】。
- 原因是浏览器会轮换 `__Secure-*PSIDTS`；只取 `youtube.com` 域，混入 `google.com` 的 `NID` / `SIDCC` 会触发降级页【实测，设计文档 §2.8】。
- **服务器上没有浏览器**。会员限定场次要么放弃自动采集，要么定期手工更新 secret。这是产品边界，不是技术选型。

### 3.3 GHA 侧已经踩过的坑

`data.yml` 的注释与配置里有四条现成结论【实测】：

1. **cron 不靠谱**：GitHub `schedule` 实测晚 5–6 小时，2026-11-09 已取消每日 cron，改只留 `workflow_dispatch`。
2. **出口要跟 cookie 地区一致**：日本 cookie 配香港出口会直接撞 "Sign in to confirm you're not a bot"，所以走 mihomo 代理，地区优先日本。
3. **job 有 90 分钟上限**（当前配置），GHA 平台硬顶是 **6 小时**/job【官方文档，Actions limits】。
4. **依赖齐全**：bun 1.4.4、Node 22、Deno v2.x、yt-dlp latest 都已装好。

**一个有利条件**：仓库是公开的（`Chilfish/yumemita-stream-dashboard`，`visibility: PUBLIC`）【实测，`gh repo view`】。GitHub 对公开仓库的标准 runner **不计费**，所以「一次直播常驻几小时」在 GHA 上是零成本的办公分钟数，不再是 2,000 分钟/月的紧约束。

## 四、① 唤醒：调度方案对比

| 方案 | 定时精度 | 成本 | 对本仓库的改造成本 | 结论 |
| --- | --- | --- | --- | --- |
| **Cloudflare Worker Cron → dispatch GHA** | 分钟级（cron 最小粒度 1 分钟） | Workers 免费档够用（只做 dispatch，CPU 远低于 10 ms） | 新增 ~50 行 Worker，零侵入 | ✅ **首选** |
| Cloudflare Worker Cron → 触发 Workflow | 分钟级 | 需 Workers Paid（Workflows 免费档 10 ms CPU/步太紧） | 中等 | ✅ 路线 B 的一环 |
| Fly.io 常驻 Machine 自判 | 最准（自己循环） | $2.19/月，落在 $5 免费额度内 | 几乎为零 | ✅ 备选 |
| Vercel Cron | Hobby **只能一天一次**，Pro（$20/月）才分钟级 | ❌ 免费档不可用 | — | ❌ |
| GHA 自带 cron | 晚 5–6 小时 | 免费 | 零 | ❌ 已实测排除 |
| Oracle Cloud Always Free | 自定 | ¥0 | 几乎为零 | ⚠️ 注册与容量常被抢空；ARM A1 的具体额度页面未渲染出数字，**【未确认】** |
| 自建 VPS | 自定 | $4–6/月 | 零 | ⚠️ 用户暂无，作为兜底 |

**为什么是 Cloudflare**：本仓库已经在用 Cloudflare（Workers + R2 + Cache）【实测，`astro.config.mjs`、`wrangler.jsonc`】，加一个 cron Worker 不引入新账号、新账单、新运维面。

## 五、② 轮询：运行时对比

### 5.1 各平台的关键限制（核过的数值）

| 平台 | 单次可跑多久 | CPU 约束 | 其它 | 适配度 |
| --- | --- | --- | --- | --- |
| **GHA job** | **6 小时**（job 硬顶，官方写明 Support 不能提额）；workflow run 35 天 | 不限（按分钟计） | 公开仓库免费；启动有 10–30 秒延迟 | ✅ 能覆盖绝大多数场次 |
| **CF Worker HTTP 触发** | 无硬上限（客户端连着就继续） | Free 10 ms / Paid 30 s（可配 5 min） | 但运行时升级会给 20 分钟宽限，**不能当常驻用** | ⚠️ 不稳定 |
| **CF Worker Cron 触发** | **15 分钟** | Free 10 ms / Paid 30 s，间隔 ≥1h 可到 15 min | cron 最小粒度 1 分钟 | ❌ 撑不满一场 |
| **CF DO Alarm** | **15 分钟**/次 | Paid 30 s | 单 DO 只能挂一个 alarm，需自我重排 | ✅ 可链式接力 |
| **CF Workflows** | 单步 30 s CPU + `step.sleep` 任意长 | Free 10 ms/步 · Paid 30 s/步 | 每实例 10,000 步（可调至 25,000） | ✅ 最"原生"的常驻形态 |
| **CF Containers** | 容器常驻，空闲可挂起 | 最小 1/16 vCPU · 256 MiB | 盘是临时的，重启即重置 | ⚠️ 要容器化 + 外部存储 |
| **Fly Machine** | 常驻 | shared-cpu-1x 256 MB | 可 volume 持久化 | ✅ 最简单 |

### 5.2 Workflows 的容量账（Paid）

按「一场一实例、每 5 秒一步」估算，核对的限制如下【官方文档】：

| 项 | 数值 | 一场 4 小时的用量 | 余量 |
| --- | --- | --- | --- |
| 每实例最大步数 | 10,000（默认，可调 25,000） | 4h ÷ 5s ≈ 2,880 | 3.5× |
| 单步 CPU | 30 s（默认） | 解析 50 条消息 ≪ 1 s | 充足 |
| 每实例状态 | 1 GB | 单场 ~1 MB | 充足 |
| `step.sleep` 上限 | 365 天 | 5 秒 | 充足 |
| 计费 steps | 500,000/月包含；超出 $0.80/10 万 | 30 场 × 2,880 ≈ 8.6 万 | 充足 |
| waiting 态并发 | **不计入并发上限** | 同开多场不卡 | — |

**结论**：Workflows 在容量上完全够，真正的成本是「必须上 Workers Paid（$5/月起）」和「采集器要重写存储层」。

### 5.3 DO Alarm 的一条硬限制

每个 Durable Object 只能挂 **一个** alarm，但可以「处理完当前任务后重新 `setAlarm`」来做链式接力【官方文档，Alarms】。重试是 2 秒起步的指数退避、最多 6 次——**所以 5 秒轮询在 DO Alarm 里是可行的，但不能指望亚秒精度**。另外单次 alarm 调用同样受 **15 分钟**时长限制，需要每刻重排一次。

## 六、③ 落盘：存储方案对比

### 6.1 先回答「SQLite 文件放哪」

**结论：不能放对象存储或网络盘。**

| 位置 | 能否跑 SQLite | 原因 |
| --- | --- | --- |
| R2 / S3 | ❌ | 无 POSIX 锁、无原子 rename；WAL 依赖这两样 |
| NFS / SMB 共享盘 | ❌ | 锁语义不可靠，业界共识是不支持 |
| DO SQLite | ✅ | Cloudflare 托管的 SQLite 后端，单对象上限 10 GB |
| Fly volume | ✅ | 真实本地盘；配 Litestream 备份 |
| 自建 VPS 磁盘 | ✅ | 最直接 |
| D1 | ✅ | 托管 SQLite，但按扫描行数计费，范围扫容易打爆额度 |

**更重要的是**：实时这一段只有几千行，**根本不需要 SQLite**。设计文档 §11 那套 SQLite schema 是给「726 万条历史归档 + 整包下发到浏览器」准备的，两者不要混为一谈。

### 6.2 候选存储

| 方案 | 适合 | 坑 |
| --- | --- | --- |
| **Neon 现有库** | 直播期数据，一场几千行 | 跨区 RTT；必须攒批再插，别逐条写 |
| **DO SQLite** | CF 原生缓冲，顺带给未来 SSE 用 | 单对象 10 GB；SQL 单行 8 MB、单语句 100 KB |
| **D1** | 想全留在 CF | 按行计费；Free 单库 500 MB 足够，但计费模型不友好 |
| **R2 分片** | 不可变、便宜、CDN 友好 | **不能追加**：`put` 是覆写，多分片上传也只针对单个大对象；同 key 并发写限 1 次/秒 |
| **Fly volume + SQLite** | 设计文档 §11 的 schema 直接落地 | 单机；要自己备份 |

R2 的正确用法是「**结束时写一个**（或每 N 分钟打一个检查点）」，不是「每 poll 写一个」——4 小时 × 5 秒 = 2,880 个对象，对象数会失控。缓冲放在 Neon 或 DO，字幕包最后一次性推 R2。

## 七、两条可落地路线

### 路线 A：最短路径（建议先做）

```text
CF Worker Cron（每 5 分钟，`*/5 * * * *`）
   │
   ├─ 读 Neon 的 scheduled_streams / 频道直播状态
   ├─ 判定：30 分钟内开播？已开播但未结束？
   └─ 命中 → GitHub API workflow_dispatch（传 videoId）
              │
              ▼
        GHA job：bun run ymmt data live-chat --video <id> --max-hours 5.5
              ├─ 复用现有 cookie / mihomo 日本出口 / yt-dlp
              ├─ 落本地 JSONL + state（现有逻辑不动）
              └─ 结束自动转回放 + 合并 → 现有 ingress 链路 → Neon / R2
```

**改造点（全部很小）**：

1. 新增 `workers/live-cron.ts`：~50 行，查库 + 判断 + `fetch` GitHub dispatch API。
2. `wrangler.jsonc` 加 `"triggers": { "crons": ["*/5 * * * *"] }`。
3. `data.yml` 加一个 `workflow_dispatch` 输入 `video`，job 里跑 `live-chat` 而不是每日批量。
4. 采集器**一行不用改**。

**优点**：零侵入、公开仓库不计费、cookie 与代理组合原样保留。
**缺点**：dispatch→job 启动有 10–30 秒延迟（等待室最前面的几条可能丢）；6 小时硬顶（超长直播要断点续跑，现有 state 机制正好能接）；GHA 依赖外部平台可用性。

### 路线 B：长期形态（风格定下来再搬）

```text
CF Worker Cron（每 5 分钟）
   └─ 命中 → 创建 Workflow 实例（一场一个）
               ├─ step：轮询一次 get_live_chat，返回 {records, events, continuation, delayMs}
               ├─ 写入 DO SQLite（幂等：UNIQUE(video_id, item_id)）
               ├─ step.sleep(delayMs)   ← 5–15 秒
               └─ 结束时：封包 → R2，目录行 → Neon，DO 清理
```

**改造点（中等）**：

1. 把「轮询一次」抽成**不碰 IO 的纯函数**：输入 continuation，输出 `{ records, events, continuation, delayMs }`。
2. 存储层抽成接口：本地实现（现有 fs）、DO 实现、R2 实现。
3. 把 `node:fs` 从 `innertube-live.ts` 顶部挪走（cookie jar 归 `yt-cookies.ts`）。
4. Workers Paid 必须开。

**收益**：不依赖 GHA 的 6 小时上限与启停延迟；闹钟与轮询同源，等待室能更早接住；顺带给未来 SSE 直播观看留了出口（DO 本来就是长连接的正确载体）。

## 八、硬约束与未确认项

| 项 | 状态 | 说明 |
| --- | --- | --- |
| 等待室弹幕事后不可补 | 【实测】 | 平台 reload token 只返回极少量；这是「必须准时醒」的根因 |
| 投票 / Q&A / 置顶只存在于直播时段 | 【实测】 | 回放永久缺失，产品上要提前说明 |
| GHA job 6 小时硬顶 | 【官方文档】 | 超长直播需断点续跑 |
| GHA 启动延迟 10–30 秒 | 【未确认，经验值】 | 需实测一次 dispatch→首个 poll 的间隔 |
| **机房 IP 轮询 InnerTube 是否被拦** | **【未确认】** | 公开场次大概率可以，但没有实测依据；Cloudflare 出口与 GHA 出口都要各测一次 |
| 会员限定场次 | 【实测】 | 依赖浏览器新鲜 cookie，服务器拿不到；只能手工更新 secret 或放弃 |
| Cloudflare Containers 计费细节 | 【官方文档】 | 仅 Paid；最小 1/16 vCPU / 256 MiB；盘临时 |
| Oracle Free 的 ARM 额度数字 | 【未确认】 | 页面数值是动态渲染的，没抓到具体规格 |

## 九、建议的下一步（半天内能出结论）

1. **探针实验（最重要）**：写一个最小 Worker，对一场正在直播的公开场次执行
   `GET watch 页 → 抠 continuation → POST get_live_chat`，
   连续跑 30 分钟，记录成功率、延迟、返回体大小。
   **同时在 GHA runner 上跑同一份探针**，对照组。
   → 这一步决定「能不能上 CF」，也是唯一无法靠读文档解决的问题。
2. **挂路线 A 的最小闭环**：Worker cron → `workflow_dispatch --video`，先只做「检测到开播就触发」，不追求等待室零丢失。
3. **跑一场真实直播**，量三个数：等待室是否被接住、实际数据量、6 小时够不够。
4. 第 3 步结果决定要不要走路线 B：如果 GHA 能覆盖 95% 场次，长期形态可以一直不做。

## 十、决策清单

需要你确认的四件事：

| # | 问题 | 影响 |
| --- | --- | --- |
| 1 | 会员限定场次要不要自动采？ | 决定要不要设计 secret 轮换流程 |
| 2 | 能否接受「等待室最前 10–30 秒可能丢」？ | 决定用 GHA（有延迟）还是 Workflow（无延迟） |
| 3 | 愿不愿意开 Workers Paid（$5/月）？ | 决定路线 B 可行性 |
| 4 | 直播期数据先写 Neon，还是先落 R2 缓冲？ | 决定写入层设计 |

## 十一、出处

**本仓库【实测】**

- `scripts/commands/data/live-chat.ts`（实时轮询、`--once`、cookie 解析）
- `scripts/lib/live-chat-collect.ts`（回放翻页、合并、state 续跑）
- `scripts/lib/innertube-live.ts`（`pollDelayMs`、continuation 优先级）
- `.github/workflows/data.yml`（cron 取消原因、mihomo、90 分钟超时）
- `wrangler.jsonc`、`astro.config.mjs`（Cloudflare Workers + R2 + Neon）
- `gh repo view --json visibility` → `PUBLIC`

**厂商文档【官方文档】**（2026-12-01 抓取）

| 主题 | 地址 |
| --- | --- |
| Workers 限制（CPU / 时长 / 子请求） | https://developers.cloudflare.com/workers/platform/limits/ |
| Workers 计费（Free / Paid $5） | https://developers.cloudflare.com/workers/platform/pricing/ |
| Cron Triggers（最小粒度、示例） | https://developers.cloudflare.com/workers/configuration/cron-triggers/ |
| Workflows 限制（步数、状态、CPU） | https://developers.cloudflare.com/workflows/reference/limits/ |
| Workflows 计费 | https://developers.cloudflare.com/workflows/reference/pricing/ |
| Workflows 睡眠与重试 | https://developers.cloudflare.com/workflows/build/sleeping-and-retrying/ |
| Durable Objects Alarms | https://developers.cloudflare.com/durable-objects/api/alarms/ |
| Durable Objects 限制 / 计费 | https://developers.cloudflare.com/durable-objects/platform/limits/ ・ `/pricing/` |
| Containers 限制 / 计费 | https://developers.cloudflare.com/containers/platform/limits/ ・ `/pricing/` |
| R2 限制（无追加、同 key 写限速） | https://developers.cloudflare.com/r2/platform/limits/ |
| D1 限制 | https://developers.cloudflare.com/d1/platform/limits/ |
| Vercel Cron（Hobby 一天一次） | https://vercel.com/docs/cron-jobs/usage-and-pricing |
| Fly.io 价格（$2.19/月最小机） | https://fly.io/docs/about/pricing/ |
| GHA 限制（job 6 小时） | https://docs.github.com/en/actions/reference/limits |
| GHA 计费（公开仓库免费） | https://docs.github.com/en/billing/concepts/product-billing/github-actions |

## 相关文档

- [danmaku-viewer-stack.md](./danmaku-viewer-stack.md)：展示端框架选型（Native Shell / MyGo / Web）与形态取舍
- [danmaku-viewer-design.md](./danmaku-viewer-design.md)：现有采集链路、记录格式、量级与平台边界
- [../planning/backlog.md](../planning/backlog.md)：B11（实时采集接入）、B12（可视化）
