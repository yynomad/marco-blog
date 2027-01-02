# Product Specification — 个人博客三态主题与 2024+ 现代卡片排版体系

## 1. 背景与目标（Goals）

为个人技术博客「小远的blog」（`/Users/yao/personal/marco-blog`，基于 Hexo 7，部署于 Cloudflare Workers Assets）：
1. **Phase 1（已完成上线）**：提供原生、无闪烁、可持久化且支持系统实时跟随的 `Light / Dark / System` 三态主题切换与 Giscus 评论联动。
2. **Phase 2（已完成上线）**：在不更换 Hexo 框架、完整保留现有工程链路（Notion 同步、R2 图床、Cloudflare Worker + D1 阅读量、发布监控与 GitHub Issues 同步）的前提下，将前端界面升级为 **2024+ 现代独立开发者博客的卡片与排版体系**。
3. **Phase 3（当前范围 — 移植 TanStarter 版验证胜出的阅读与检索体验）**：继续保持零新增 npm 依赖与现有自动化发布底座不变，补齐三项核心阅读交互体验与两项细节打磨：
   - **代码块顶部语言栏与零依赖一键复制按钮**（仅复制纯代码不含行号，移除对 `unpkg` 外部 `clipboard.min.js` / `toastr` 的阻塞依赖）；
   - **大屏（`>=1200px`）右侧 Sticky 浮动目录（TOC，随滚动高亮当前章节）+ 窄屏保留顶部折叠目录**；
   - **Hexo 构建期本地 `search.json` 生成器 + 顶栏站内即时秒搜浮层（替换 Google 外跳搜索）+ 首页技术专栏分类胶囊筛选**；
   - **自定义 404 页面（适配 Cloudflare Workers Assets `404-page` 处理）与首页 Hero 像素头像透明底处理（消除 PNG 棋盘格底纹）**。

## 2. 目标用户与核心痛点（Target Users & Core Problem）

- **目标用户**：在不同光线环境（日间桌面浏览器、夜间桌面/移动端阅读器）下阅读长篇技术文章与代码块的博客读者及博主本人。
- **核心痛点**：
  1. 博客当前仅提供亮色界面，夜间阅读刺眼，不跟随操作系统深色模式。
  2. 主题内置但未开启的 `dark` 开关仅支持亮/暗二态，不支持 `System`（跟随系统）及系统外观切换时的自动响应。
  3. 原主题采用 `html { filter: invert(100%) hue-rotate(180deg) }` 全局反色滤镜，破坏代码高亮配色、影响右下角回到顶部固定按钮（`#rocket`），并与 Giscus 评论 `iframe` 产生二次反色或明暗不一致。

## 3. MVP 范围与非目标（MVP & Non-Goals）

### MVP 范围
1. **三态主题状态机**：支持 `light`（浅色）、`dark`（深色）、`system`（跟随系统，默认）三种偏好模式。
2. **首屏防闪烁（FOUC Guard）**：在 `<head>` 内联同步脚本，首屏渲染前解析 `localStorage` 与 `prefers-color-scheme: dark`，写入 `html[data-theme]`、`html[data-theme-preference]` 与 `color-scheme`。
3. **页眉右上角三态胶囊切换控件**：在全站布局（含带侧边栏 `base.pug` 与无侧边栏 `base-without-sidebar.pug`）页眉提供 `浅色 / 深色 / 跟随系统` 胶囊分段按钮，支持键盘访问与 `aria-pressed` 状态同步，并在窄屏下自适应居中布局。
4. **原生 CSS 变量暗色语义色板**：替换全局反色滤镜，使用 CSS Custom Properties 覆盖背景、文字、链接、页眉导航、侧边栏、文章正文、代码块及 `highlight.js` 语法高亮、行内代码、表格、引用块、文章目录（TOC）、分页器、搜索框、复制代码按钮、分享浮层与页脚。
5. **Giscus 评论区主题同步**：页面加载与用户切换主题（或 `system` 模式下操作系统切换深浅色）时，自动将解析后的 `light` / `dark` 主题同步至 Giscus 评论组件（含懒加载场景）。
6. **自动化测试与构建校验**：使用仓库现有的 Node 内置测试运行器（`node:test`）覆盖三态状态机、边界迁移、Giscus 同步消息及 Hexo 静态构建产物断言。

### 非目标（Non-Goals）
- 不引入 React/Vue/Tailwind 等额外前端框架或运行时第三方依赖，不改动 `package-lock.json`。
- 不自定义多套彩色皮肤（如护眼绿、复古棕），仅聚焦高可读性的 `Light` 与 `Dark` 双色板及 `System` 跟随。
- 不修改 Cloudflare Worker（`worker/index.js`）、Notion 同步及部署监控链路。

## 4. 核心用户流程（Core User Flows）

1. **首次访问（默认跟随系统）**：
   - 访客未设置过主题偏好时，默认处于 `system` 模式；页眉胶囊中「跟随系统」按钮高亮。
   - 若操作系统为深色模式，首屏直接以暗色色板渲染且无白屏闪烁；若操作系统切换为浅色，已打开的博客页面实时切换为浅色，Giscus 评论区同步更新。
2. **手动锁定浅色或深色**：
   - 访客点击页眉胶囊中的「浅色」或「深色」按钮，页面与 Giscus 评论区立即切换至对应主题，`localStorage` 记录 `theme-preference` 为 `light` 或 `dark`。
   - 刷新页面、跨文章跳转或多标签页浏览时保持该选择；此时操作系统切换外观不会覆盖用户手动锁定的模式。
3. **切回跟随系统**：
   - 访客点击「跟随系统」，偏好更新为 `system`，页面立即按当前操作系统 `prefers-color-scheme` 渲染并恢复实时监听。

## 5. 关键技术与产品决策记录（Key Decisions）

| 决策项 | 备选方案 | 推荐方案 | 用户选择与状态 | 决策理由 |
| --- | --- | --- | --- | --- |
| 暗色模式与评论区同步架构 | A. 原生 CSS 变量色板 + `<head>` 防闪烁 + Giscus `postMessage` 实时同步<br>B. 沿用 Maupassant `filter: invert(100%)` 全局滤镜并补齐三态<br>C. 原生 CSS 变量色板，但不联动 Giscus | 方案 A | **方案 A（已确认批准）** | 零新增依赖；彻底消除滤镜反色带来的代码块失真、`position: fixed` 异常和 Giscus 二次反色/明暗割裂问题，长期可维护性最佳。 |
| 主题切换控件位置与交互形态 | A. 页眉三态胶囊分段按钮<br>B. 页眉单触发按钮 + 下拉列表菜单（`浅色 / 深色 / 跟随系统`）<br>C. 屏幕左下角悬浮固定按钮 | 选项 B | **选项 B（用户预览后调整确认）** | 单行吸顶导航栏中单按钮更紧凑克制，展开下拉列表选择三种模式并带当前勾选标记，不挤占顶栏空间。 |
| 2024+ 现代卡片与排版视觉升级路线 | A. 保留现有 Hexo 自动化底座，直接将主题布局与 SCSS 重塑为「单行毛玻璃顶栏 + 首页 Hero 名片与单栏圆角卡片流 + 统计概览归档页 + 现代无衬线阅读页」<br>B. 保留 Maupassant 老式双栏骨架仅换字体与边框<br>C. 更换第三方大型 Hexo 主题或迁移到 Hugo Blox | 方案 A | **方案 A（已确认批准）** | 零新增 npm 依赖、不动 `package-lock.json` 与后台同步/D1 阅读量/发布监控链路，同时彻底消除 2014 年老派衬线体与双栏重复噪音，一步到位达到现代独立开发者博客质感。 |

## 6. 技术架构与约束（Technical Architecture & Constraints）

- **模板层（Pug）**：
  - `themes/maupassant/_config.yml`：启用 `dark: true`。
  - `themes/maupassant/layout/_partial/darkmode.pug`：重构为仅负责 `<head>` 首屏防闪烁内联初始化脚本（不再把可见 DOM 塞入 `<head>`）。
  - `themes/maupassant/layout/_partial/theme_switcher.pug`：提供页眉右上角三态胶囊按钮组 DOM（在 `theme.dark == true` 时由 `base.pug` 与 `base-without-sidebar.pug` 的 `#header` 引入），并在 `after_footer.pug` 引入外部交互脚本 `js/theme-mode.js`。
  - `themes/maupassant/languages/*.yml`：补充 `theme_light`、`theme_dark`、`theme_system`、`theme_switcher_label` 多语言文案（含 `zh-CN`、`zh-TW`、`en` 等）。
- **脚本层（Vanilla JS + CommonJS 测试导出）**：
  - `themes/maupassant/source/js/theme-mode.js`：封装纯逻辑与 DOM 绑定（支持浏览器 IIFE 运行，同时在 Node 环境下 `module.exports` 导出核心状态机函数供 `node:test` 直接单元测试）。
  - Giscus 联动：在 `comments.pug` 与 `theme-mode.js` 中统一根据当前 `html.dataset.theme` 设置初始 `data-theme`，并在切换及 `iframe.giscus-frame` 加载完成时发送 `{ giscus: { setConfig: { theme } } }`。
- **样式层（SCSS -> CSS）**：
  - `themes/maupassant/source/css/style.scss`（及 `copycode.scss`、`search.scss`、`copyright.scss`、`donate.scss`）：在 `:root` 与 `html[data-theme='dark']` 定义语义变量，移除 `filter: invert(100%)`，补充 `.theme-switcher` 桌面与响应式样式及暗色语法高亮色值。
- **工程约束**：
  - 严格保持 `.node-version`（`22.23.2`）与现有依赖不变，不新增 npm 包，不修改 `package-lock.json`。
  - 保留工作区中用户已有的未提交文件改动（`PUBLISHING.md`、`package.json`、`sync-github-issues` 相关文件）。

## 7. 数据与隐私要求（Data & Privacy Requirements）

- 仅在浏览器本地 `localStorage` 存储键 `theme-preference`（合法值：`'light' | 'dark' | 'system'`）。
- 兼容历史键值：若不存在 `theme-preference` 但存在旧版 `localStorage.dark`（`'true'` / `'false'`），一次性推导为 `'dark'` / `'light'`；若 `localStorage` 被隐私模式禁用或值非法，安全降级为内存态 `'system'`，绝不抛未捕获异常。
- 不采集、不上报任何用户设备或主题偏好数据。

## 8. 交付物（Deliverables）

1. 项目规划与交接文档：`Product.md`、`Plan.md`、`AGENTS.md`、`Session_Handoff.md`。
2. 主题模板、多语言配置、三态主题脚本与原生暗色 SCSS 样式实现。
3. 单元测试与构建产物测试（`tests/theme-mode.test.js`、`tests/theme-build.test.js`）。

## 9. 验收标准（Done When Acceptance Criteria）

1. **默认与三态切换**：默认模式为 `system`；点击页眉胶囊的 `浅色`、`深色`、`跟随系统` 三个按钮均可即时切换 `html[data-theme]`（`light` / `dark`）与 `html[data-theme-preference]`（`light` / `dark` / `system`），且对应按钮 `aria-pressed="true"`。
2. **持久化与防闪烁**：`<head>` 内包含同步初始化脚本，刷新页面在首屏样式应用前已完成 `data-theme` 与 `color-scheme` 注入；非法或不可用的 `localStorage` 安全回退至 `system`。
3. **系统主题实时响应**：当偏好为 `system` 时，操作系统 `prefers-color-scheme` 变化会实时更新页面与 Giscus 主题；当偏好为 `light` 或 `dark` 时，系统变化不会覆盖用户选择。
4. **原生暗色视觉与无滤镜副作用**：生成的 `public/css/style.css` 不再对 `html` 使用 `filter: invert(100%)`；暗色模式下正文、标题、导航、侧边栏、代码块与语法高亮、表格、目录、分页、复制按钮对比度清晰，图片与右下角回到顶部火箭按钮定位正常；窄屏（`<=48em`、`<=35.5em`）页眉胶囊与导航菜单排版不重叠。
5. **全量校验通过**：`npm test` 与 `npm run build` 全部零错误通过。
6. **Phase 2 现代卡片与排版验收标准**：
   - **字体与顶栏**：全站移除 `Times New Roman / Cambria / Georgia` 衬线字体，统一采用现代中英无衬线栈与等宽代码/日期字体；顶栏升级为单行吸顶毛玻璃导航栏（含站名、导航项、站内搜索入口与三态主题胶囊）。
   - **首页 Hero 与卡片流**：首页第 1 页顶部展示居中个人名片 Hero（头像、定位简介、社交图标），下方为单栏圆角文章卡片流（标题、整洁 2 行纯文本摘要、`日期 · 预计阅读时长 · D1 阅读量`、圆角标签胶囊），移除 `阅读全文 »` 小框及右侧空白/重复边栏。
   - **现代归档页 `/archives/`**：取消 20 篇分页截断改为单页全量展示；顶部提供 **总文章数 / 创作年份跨度 / 累计字数** 3 张统计卡，下方提供带当年篇数角标的可折叠年份时间轴卡片（等宽日期 + 标题 + 字数/阅读量）。
   - **文章阅读页与监控兼容**：正文采用 16px 现代行高、现代左侧竖线引用块、清晰自动目录（当文章含多级小标题时自动展示折叠/侧栏目录）及卡片式上下篇导航；保持 `<title>文章标题 | 小远的blog</title>` 与 `[data-view-path]` 埋点契约，确保 `monitor-publish.js` 与 D1 阅读量统计 100% 兼容。
7. **Phase 3 深度阅读与站内检索验收标准（M7–M9）**：
   - **代码块语言栏与一键复制**：文章内每个 `figure.highlight` 顶部显示代码语言角标与可键盘访问的「复制」按钮，点击仅将 `td.code` 纯代码写入剪贴板并切换为「已复制」状态反馈，亮/暗主题对比度清晰，且不再依赖外部 `toastr` / `clipboard.min.js`。
   - **双形态文章目录（TOC）**：宽屏（`>=1200px`）保持正文居中阅读宽度不变，并在右侧显示 sticky 浮动目录（基于 `IntersectionObserver` 高亮当前阅读章节，点击跳转自动避让吸顶导航栏）；窄屏（`<1200px`）自动隐藏右侧栏并保留正文上方可折叠 `<details class="article-toc">`。
   - **本地 JSON 秒搜与分类胶囊**：`npm run build` 生成脱敏的 `public/search.json`（不含 `notion_id` / `notion_hash`）；顶栏搜索框不再外跳 Google，输入关键词（或按 `/`、`Cmd/Ctrl+K`）即时弹出站内匹配文章列表；首页卡片流上方展示技术专栏分类胶囊（`全部` + 各技术分类篇数），点击胶囊即时无刷新筛选全量文章并兼容 D1 阅读量挂载。
   - **自定义 404 与透明底头像**：`public/404.html` 复用全站亮/暗主题并提供首页/归档/搜索返回入口，`wrangler.jsonc` 配置 `not_found_handling: "404-page"`；首页 Hero 头像切换为真透明通道 `/img/avatar.png`，彻底消除棋盘格背景。

## 10. 假设与开放问题（Assumptions & Open Questions）

- **低风险默认假设**：
  - 胶囊按钮使用主题已加载的 FontAwesome 4.7 图标（`fa-sun-o` / `fa-moon-o` / `fa-desktop`）配合简短文字/无障碍提示（桌面端显示图标+文字或紧凑图标胶囊，移动端自动紧凑化以避免换行拥挤），保持零额外图标资源请求。
  - Giscus 亮/暗主题映射采用官方内置的 `'light'` 与 `'dark_dimmed'`（或 `'dark'`，与博客柔和深灰底色 `#14161a` 视觉最协调的 `'dark_dimmed'` / `'dark'` 标准主题）。
- **开放问题**：无阻塞性未决问题。
