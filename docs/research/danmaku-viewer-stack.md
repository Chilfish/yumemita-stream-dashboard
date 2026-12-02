# 弹幕查看器的技术栈：Native Shell / MyGo 与 Web 的对比

> 调研日期：2026-12-01（JST）。回答一个问题：**弹幕查看器该用什么搭，形态是「桌面 + 手机」还是别的。**
>
> 本文只讨论**展示端**。采集与落盘的部署选型见 [danmaku-live-capture-deploy.md](./danmaku-live-capture-deploy.md)；现有链路与数据形态见 [danmaku-viewer-design.md](./danmaku-viewer-design.md)。
>
> 两个被比较的框架是 [Native Shell (nsh.dev)](https://nsh.dev/llms.txt) 与 [MyGo (mygo.run)](https://mygo.run/llms.txt)，各取 `llms.txt` 与官方文档（2026-12-01 抓取）。版本：NSH **v0.7.2**、MyGo **v0.10.0**。

## 一、结论摘要

- **主形态应该是 Web 静态站，不是原生应用。** 依据是设计文档已有的量级测算：单场明细 200 KB gzip、最大 800 KB，不可变、按场整读。这类数据天然适合 CDN + 客户端持有，恰好是浏览器最擅长的场景，也与你现有 Astro + React + Cloudflare 栈同构。
- **手机端用响应式 Web，不做原生 App。** 核心交互是「一场 + 聊天列 + 时间轴」，浏览器完全够用；原生 App 的商店成本与内嵌 YouTube 的体验限制都不划算。
- **原生框架只在需要「浮在所有窗口上的弹幕层」时才值得。** 而即便如此，**浏览器扩展的性价比也高于原生壳**——同步最准、零安装摩擦。设计文档 §8 已经写明直播做不到真正同步，浮层壳解决不了这个根本问题。
- **两个框架都处于 0.x**，NSH 二进制未签名、MyGo 的 native modules 标 experimental。不适合作为生产环境地基。
- **修正一处此前的判断**：NSH 的 web 目标**支持** `WebView`（在页面上就是 `<iframe>`），所以「web 产物不能嵌 YouTube」不成立。真正的限制是跨源后无法读播放进度、拿不到导航事件，**回放对齐因此做不了**。

## 二、两个框架是什么

### 2.1 Native Shell（NSH）

| 维度 | 内容 |
| --- | --- |
| 定位 | Rust-first 原生 UI 框架，一套代码覆盖 iOS / Android / macOS / Windows / Linux / **Web** / TUI |
| 应用语言 | TSX（跑在 QuickJS）＋可选 Rust；Rust 应用完全不带 JS 引擎 |
| 渲染 | 每平台用系统自己的视图：UIKit / Android View / AppKit / Win32+Direct2D / GTK 4；Web 端是 HTML+CSS，但布局由 Rust（Taffy）算 |
| 前端生态 | **没有 DOM**。自有模块体系（`nsh` / `nsh/base` / `nsh/mobile` / `nsh/desktop`）；npm 包能解析，但碰 DOM 的库不能用 |
| Web 产物 | ✅ `nsh package --target web` → 静态站，核心约 1.1 MB |
| 原生嵌入网页 | ✅ `<WebView>`（WKWebView / Android WebView / WebKitGTK 6.0 / WebView2）；**web 端是 `<iframe>`** |
| 系统浮层窗口 | ✅ 内置 `"overlay"` 窗口：透明、点击穿透、浮于 Dock / 任务栏之上、跨工作区 |
| 本地能力 | zlib / fs / net / WebSocket 标准模块；SQLite 要自己写 Rust crate 或找 nshm |
| 性能数据 | 引擎启动 ~75–155 µs；计数器首帧 ~1 ms；Rust 应用内存 ~19 MB；500 行报价表 1,000 次更新/秒占 18% 单核 |
| 成熟度 | v0.7.2；二进制**未签名**；有明确的向后兼容承诺（`nsh-compat`） |

### 2.2 MyGo

| 维度 | 内容 |
| --- | --- |
| 定位 | Go 桌面（+手机）应用框架，不是 Web 框架 |
| 两种窗口 | ① **webview 窗口**：系统 WebView 里跑任意 HTML/CSS/JS，调 Go 生成的 TS 客户端；② **native UI**：`package ui` 自绘（Metal / D3D11 / OpenGL） |
| 平台 | macOS 12+ / Win10+ / Linux / iOS / Android；浏览器只有「native UI 编译成 wasm 画在 canvas」这一条实验路径 |
| 前端生态 | webview 窗口里**就是真浏览器**，React / Vite / 图表库全可用 |
| Web 产物 | ❌ webview 应用没有浏览器目标；wasm 方案只支持 native UI，且页面类窗口返回 `errUnsupported` |
| 系统浮层窗口 | ✅ `AlwaysOnTop` + `Transparent` + `IgnoreMouseEvents` / `SetInputRegion` + `Panel` |
| 本地能力 | SQLite / WebSocket / fetch（无 CORS）/ Watch / Updater / 终端 等官方插件，纯 Go 无 cgo |
| 成熟度 | v0.10.0；native modules 标 experimental；`cgo=0`，每平台一条流水线即可交叉编译 |

## 三、对照设计文档的逐条核验

| 设计需求（见 design §10–§14） | Web（Astro/React） | NSH | MyGo（webview 窗口） |
| --- | --- | --- | --- |
| 单场整包 + 虚拟列表 + 客户端筛选搜索 | V8 原生，最优 | 原生虚拟列表滚动没问题；但 `JSON.parse` 800 KB、搜索跑在 QuickJS（比 V8 慢一个量级），重活得写 Rust | 真浏览器，最优 |
| 播放器同步 overlay | 页面内 iframe + DOM 叠层，回放可精确同步 | **web 端跨源 iframe 读不到 `currentTime`**，只能按到达时间滚 | iframe 直接可用，本地可注入脚本 |
| 浮在别的应用窗口上 | ❌ | ✅ 最完整（原生 overlay 窗口） | ✅ 可做；Linux Wayland 有若干限制 |
| 直播 SSE | 最省事 | 有流式 fetch，但要自建 | Go 侧 net/WS 插件，很顺 |
| 跨场检索 | 服务端或 WASM SQLite | 桌面挂 rusqlite | 自带 SQLite 插件 |
| 分发 | 发 CDN 即可 | 打包 + 签名 + 更新链路 | 打包 + 签名 + 更新链路 |

**一处需要纠正的说法**：NSH web 端 `WebView` 是 `<iframe>`，所以嵌入本身没问题；但浏览器出于同源策略，会向父页面隐藏它的导航、标题、历史与错误，`userAgent` 也设不了【NSH web 文档 Limits 节】。而 YouTube embed 的播放进度根本没有可用的跨源 API，**回放对齐（design §14.1-A 的核心前提）在 Web 上就做不到**。这一点与用不用 NSH 无关，是浏览器本身的天花板。

## 四、形态取舍

### 4.1 三档浮层，从省到贵

| 档 | 做法 | 同步精度 | 成本 | 适用 |
| --- | --- | --- | --- | --- |
| 1 | **页面内叠层**：iframe 播放器上方绝对定位一层 | 回放可精确（`getCurrentTime()`） | ≈0 | 回放观看主场 |
| 2 | **浏览器扩展**：直接叠在 YouTube 页面上 | 直播/回放都最准 | 中 | 想做「B 站式」时的首选 |
| 3 | **原生浮层壳**（NSH / MyGo） | 直播仍无法真同步 | 高 | 只有「同时看别的应用」才值得 |

设计文档 §8 已写明：直播无法做到真正同步，只能按到达时间滚。**这一条决定了浮层壳的天花板，也决定了它不该是第一个做的形态。**

### 4.2 建议的形态策略

- **主体**：响应式 Web 应用（桌面宽屏三栏：视频 + 聊天列 + 时间轴；手机单列）。
- **桌面增强**：PWA 即可拿到「独立窗口 + 离线缓存」；真需要系统浮层时再上扩展。
- **原生 App**：暂不做。等 Web 版跑通、确实有「后台常驻 + 系统级浮层」的付费级需求再评估。

## 五、如果确实要选一个原生框架

| 你的情况 | 建议 |
| --- | --- |
| TS/React 团队，想复用现有组件与图表 | **MyGo 的 webview 窗口**（前端原样搬），或更成熟的 **Tauri**（生态与发布流程更稳，是这类场景的「无聊但正确」答案） |
| 要一套代码同时覆盖手机与桌面，接受用它的组件体系重写 UI | **NSH**；但需吞下三个代价：0.x 风险、QuickJS 性能墙、跨源 iframe 无法对齐 |
| 只要桌面、愿意用 Go 直接写原生 UI | **MyGo native UI**；但那是另一套 UI 体系，与 React 经验不通用 |

**一句话**：需要 Web 分发就别用这两个；需要原生只选一个，TS 团队优先 Tauri/MyGo，全平台一套且要原生观感才选 NSH。

## 六、落地顺序（对齐 design §15）

1. `parser`：`Item` 类型 + `normalize()` + 去重 / 排序，单测覆盖六种 `kind` 与十三种事件。
2. `store`：写入 + `(stream_id, item_id)` 幂等 + 封包。
3. `collector`：先只做回放，可重复、无时效压力。
4. `viewer`：**Web 静态站**，虚拟列表 + 筛选 + 搜索，全在客户端。
5. `overlay`：页面内叠层（先不做系统浮层）。
6. 直播 SSE 与跨场检索。

前四步不需要服务器数据库，也不需要任何原生框架。

## 七、未确认项

| 项 | 状态 | 说明 |
| --- | --- | --- |
| NSH web 端的 `List` 在 800 KB / 1.5 万行下的实测帧率 | 【未确认】 | 官方性能报告测的是相册列表；弹幕行更密、变更更频繁，需自测 |
| NSH 在 Web 端解析大 JSON 的实际耗时（QuickJS） | 【未确认】 | 官方未给该场景数字 |
| MyGo webview 窗口在 iOS/Android 的打包签名流程复杂度 | 【未确认】 | 文档有描述，但未实测 |
| 浏览器扩展在 YouTube 改版后的维持成本 | 【未确认】 | 依赖 DOM 结构，需评估 |
| NSH / MyGo 的 1.0 时间表 | 【未确认】 | 均无公开承诺 |

## 八、出处

**框架文档**（2026-12-01 抓取）

| 主题 | 地址 |
| --- | --- |
| NSH 总览与索引 | https://nsh.dev/llms.txt ・ https://nsh.dev/docs.md |
| NSH 方案对比与实测数字 | https://nsh.dev/docs/comparison.md |
| NSH Web 目标（含 `<iframe>` 限制） | https://nsh.dev/docs/web.md |
| NSH WebView 元素（各平台实现） | https://nsh.dev/elements/web-view.md ・ https://nsh.dev/docs/web-view-and-video.md |
| NSH 桌面窗口（overlay 窗口属性） | https://nsh.dev/modules/nsh-desktop.md |
| NSH 性能报告 | https://nsh.dev/docs/performance-report.md |
| NSH 标准模块（zlib/fs/net/WS，无 SQLite） | https://nsh.dev/modules/standard-modules.md |
| NSH 兼容承诺 | https://nsh.dev/docs/compatibility.md |
| MyGo 总览与索引 | https://mygo.run/llms.txt ・ https://mygo.egoist.dev/docs.md |
| MyGo 浏览器后端（仅 native UI / wasm） | https://mygo.egoist.dev/docs/architecture.md |
| MyGo 窗口选项（Transparent / AlwaysOnTop / IgnoreMouseEvents） | https://mygo.egoist.dev/docs/windows.md |
| MyGo SQLite / WebSocket / fetch 插件 | https://mygo.egoist.dev/docs/plugins/sqlite.md ・ `/websocket.md` ・ `/fetch.md` |

**本仓库【实测】**

- `astro.config.mjs`：Astro 7 + `@astrojs/cloudflare` + React 19 + Drizzle
- `wrangler.jsonc`：Workers + R2
- `docs/research/danmaku-viewer-design.md` §5.3（单场体积）、§8（平台边界）、§14（四种展示形态）

## 相关文档

- [danmaku-live-capture-deploy.md](./danmaku-live-capture-deploy.md)：采集侧部署选型（调度 / 运行时 / 落盘）
- [danmaku-viewer-design.md](./danmaku-viewer-design.md)：现有链路、数据格式与展示形态
- [long-document-rendering-practices.md](./long-document-rendering-practices.md)：虚拟列表与长列表渲染的业界做法
