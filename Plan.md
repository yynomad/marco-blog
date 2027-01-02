# Implementation Plan — 三态主题与 2024+ 现代卡片排版体系

> 当前状态：**全部完成（Phase 1 M1–M3、Phase 2 M4–M6 & Phase 3 M7–M9 Completed）** —— 均已通过全量测试与静态构建验收。

## 里程碑总览

| 里程碑 | 名称 | 依赖 | 状态 |
| --- | --- | --- | --- |
| M1 | 三态主题状态机、首屏防闪烁与页眉胶囊切换控件 | 文档确认 | Done |
| M2 | 原生 CSS 变量暗色语义色板与响应式组件适配 | M1 | Done |
| M3 | Giscus 评论区亮/暗主题联动与全量构建回归验证 | M1, M2 | Done |
| M4 | 现代单行毛玻璃吸顶导航栏 + 全站无衬线字体与亮/暗设计令牌升级 | Phase 2 文档确认 | Done |
| M5 | 零依赖字数/阅读时长辅助器 + 首页个人 Hero 名片与单栏圆角文章卡片流 | M4 | Done |
| M6 | 现代归档页（3 卡统计概览 + 单页可折叠年份时间轴）与文章详情页阅读升级 | M4, M5 | Done |
| M7 | 代码块顶部语言栏与零依赖一键复制 + 透明底头像与自定义 404 页 | Phase 3 文档确认 | Done |
| M8 | 文章详情页大屏右侧 Sticky 浮动目录（TOC）+ 窄屏保留顶部折叠目录 | M7 | Done |
| M9 | 构建期本地 `search.json` + 站内即时秒搜浮层 + 首页分类专栏胶囊筛选 | M7, M8 | Done |

---

## Milestone 1：三态主题状态机、首屏防闪烁与页眉胶囊切换控件

### 子任务（Subtasks）
1. 在 `themes/maupassant/_config.yml` 将 `dark` 设为 `true`，并在 `themes/maupassant/languages/`（`zh-CN.yml`、`zh-TW.yml`、`en.yml` 及其他语言文件）补充 `Light / Dark / System` 国际化词条。
2. 重构 `themes/maupassant/layout/_partial/darkmode.pug` 为纯粹的 `<head>` 同步防闪烁脚本：读取 `localStorage.getItem('theme-preference')`（兼容旧键 `localStorage.dark`），结合 `window.matchMedia('(prefers-color-scheme: dark)')` 计算首屏 `data-theme`（`light` | `dark`）、`data-theme-preference`（`light` | `dark` | `system`）、`data-dark`（兼容标记）及 `document.documentElement.style.colorScheme`。
3. 新增 `themes/maupassant/layout/_partial/theme_switcher.pug`，在 `base.pug` 与 `base-without-sidebar.pug` 的 `#header` 中渲染右上角三态胶囊按钮组（`light` / `dark` / `system`，含 `role="group"`、`aria-label`、`data-theme-option` 与 `aria-pressed`），并在 `after_footer.pug` 中按 `theme.dark == true` 引入 `js/theme-mode.js`。
4. 编写 `themes/maupassant/source/js/theme-mode.js`，实现偏好读写、点击切换、`matchMedia` 实时监听、跨标签页 `storage` 事件同步及按钮激活态更新；支持 Node CommonJS 导出以便单元测试直接调用。
5. 新增 `tests/theme-mode.test.js`，覆盖默认 `system` 模式、手动 `light`/`dark` 锁定、系统深浅色变更事件、旧 `localStorage.dark` 迁移、非法存储值回退及 `localStorage` 抛错容错。

### 可观察结果与验收标准（Observable Outcomes & Acceptance Criteria）
- 带侧边栏页面（首页、文章页、归档页）与无侧边栏页面（单栏页）的 `#header` 均渲染三态切换胶囊，`<head>` 内不再含有 `.darkmode-toggle` 可见元素。
- 状态机在三种模式、系统事件及异常存储边界下行为完全符合规格。

### 验证命令与预期结果
- `node --test tests/theme-mode.test.js` → 退出码 `0`，所有三态状态机与容错用例通过。
- `npm test` → 退出码 `0`，新增测试与仓库原有测试全部通过。

---

## Milestone 2：原生 CSS 变量暗色语义色板与响应式组件适配

### 子任务（Subtasks）
1. 在 `themes/maupassant/source/css/style.scss` 顶部定义 `:root`（亮色默认变量）与 `html[data-theme='dark']`（暗色语义变量：页面背景、卡片/代码块浮层背景、主次文本、标题、分隔线、链接及悬停色、表格斑马纹、引用标记、阴影等），声明 `color-scheme: light` / `dark`。
2. 移除 `style.scss` 中原有的 `html[data-dark='true'] { filter: invert(100%) ... }` 与左下角 `.darkmode-toggle` 样式，将全站核心选择器（`body`、`#header`、`#logo`、`#nav-menu`、`#sidebar`、`.post`、`.post-content`、`blockquote`、`table`、`.toc-article`、`.page-navigator`、`.post-nav`、`.readmore`、`#process`、`.article-share-box`、`#footer`、`.link-items`）迁移至语义变量（保留亮色模式原有视觉观感不变）。
3. 为 `figure.highlight`、`.codeblock`、行内 `code` 及 `.highlight` 各语言 token（comment、string、keyword、title、number、built_in、attribute、addition/deletion 等）配置高对比度原生暗色代码高亮色板，同时同步适配 `copycode.scss`、`search.scss`、`copyright.scss`、`donate.scss`。
4. 编写页眉右上角 `.theme-switcher` 三态胶囊样式（激活态高对比胶囊滑块/色块、键盘 `:focus-visible` 轮廓，以及 `<=48em`、`<=35.5em` 移动端居中自适应排布，不遮挡标题与四个导航项）。
5. 新增 `tests/theme-build.test.js`（第一阶段：构建样式与 HTML 结构验证），断言 `npm run build` 生成的 `public/css/style.css` 含 `:root` 与 `html[data-theme="dark"]`（或单双引号编译结果）、不含 `invert(100%)`，且 `public/index.html` 与文章详情页包含 `<head>` 防闪烁脚本和页眉三态切换按钮。

### 可观察结果与验收标准（Observable Outcomes & Acceptance Criteria）
- `hexo generate` 正常编译 Sass 无报错。
- 亮色模式保持原有简约白底排版；暗色模式下全站正文、代码块、表格、侧边栏、页眉胶囊自然清晰，图片与 `#rocket` 固定按钮无反色和定位偏移。

### 验证命令与预期结果
- `npm run build` → 退出码 `0`，成功生成 `public/css/style.css`、`public/js/theme-mode.js` 与全部静态页面。
- `node --test tests/theme-build.test.js` → 退出码 `0`。

---

## Milestone 3：Giscus 评论区亮/暗主题联动与全量构建回归验证

### 子任务（Subtasks）
1. 更新 `themes/maupassant/layout/_partial/comments.pug` 中 Giscus 挂载脚本，使其在客户端初始化时按当前已解析的 `document.documentElement.dataset.theme` 传入匹配的亮/暗主题（如亮色 `light`、暗色 `dark_dimmed`），而非仅静态绑定浏览器 `preferred_color_scheme`。
2. 在 `themes/maupassant/source/js/theme-mode.js` 中完善 Giscus 同步逻辑：
   - 主题切换或系统外观变更时，向 `iframe.giscus-frame` 发送 `{ giscus: { setConfig: { theme } } }`（目标 origin `https://giscus.app`）。
   - 处理 Giscus `loading="lazy"` 场景：监听 Giscus `message` 事件或 `iframe.giscus-frame` 加载时机，确保用户先切换主题再滚动到底部加载评论区时，评论区同样应用当前最新主题。
3. 在 `tests/theme-mode.test.js` 与 `tests/theme-build.test.js` 中补充 Giscus `postMessage` 同步、懒加载评论同步及文章详情页 Giscus 集成测试。
4. 执行全量自动化测试（`npm test`）、生产静态构建（`npm run build`）及本地服务/DOM 核验，更新 `Plan.md` 与 `Session_Handoff.md`。

### 可观察结果与验收标准（Observable Outcomes & Acceptance Criteria）
- 文章页在任意初始主题下加载 Giscus，或在加载前/加载后切换 `Light / Dark / System`，Giscus 评论框均能收到对应的亮/暗主题配置。
- 与 `.github/workflows/validate.yml` 一致的校验链路（`npm test` + `npm run build`）全部通过。

### 验证命令与预期结果
- `npm test && npm run build` → 退出码 `0`，所有单元测试、构建集成测试与 Hexo 全站生成均通过。

---

## Milestone 4：现代单行毛玻璃吸顶导航栏 + 全站无衬线字体与亮/暗设计令牌升级

### 子任务（Subtasks）
1. 重构 `themes/maupassant/layout/base.pug` 与 `base-without-sidebar.pug` 的全局骨架：将老式高页眉 + 右侧固定 1/4 边栏重构为现代单行 Sticky 毛玻璃顶栏（左侧 `#logo` 站名，右侧水平导航菜单、轻量站内搜索入口与 `.theme-switcher` 三态胶囊）+ 居中阅读主容器。
2. 升级 `themes/maupassant/source/css/style.scss` 设计令牌（Design Tokens）与字体栈：
   - 彻底移除所有 `"Times New Roman"`, `Cambria`, `Georgia`, `"TIBch"` 衬线字体声明，统一为现代系统与开发者无衬线字体栈及等宽代码/日期字体栈。
   - 优化亮/暗双模式下的卡片背景、半透明顶栏背景、高对比度标题色（`#111827` / `#f3f4f6`）、柔和边框与悬浮阴影令牌，以及移动端顶栏响应式排版。
3. 更新并运行构建与样式测试，确保顶栏结构、无衬线字体与三态切换器在亮/暗模式下正常工作。

### 可观察结果与验收标准
- 页面顶部呈现约 60px 高的现代毛玻璃单行吸顶导航栏，不再出现老式文件夹三面框与衬线字体。
- 编译后的 `public/css/style.css` 不再包含 `Times New Roman` / `Cambria`。

### 验证命令与预期结果
- `npm run build && npm test` → 退出码 `0`。

---

## Milestone 5：零依赖字数/阅读时长辅助器 + 首页个人 Hero 名片与单栏圆角文章卡片流

### 子任务（Subtasks）
1. 新增 `scripts/post-stats.js`（纯 Node 内置逻辑的 Hexo Helper，零外部 npm 依赖）：
   - `post_word_count(post)`：统计中英文有效字/词数；
   - `post_word_count_label(post)`：格式化字数展示（如 `3.2k 字` / `850 字`）；
   - `post_reading_minutes(post)`：估算阅读时长（最少 `1` 分钟）；
   - `post_clean_excerpt(post, maxLen)`：清理 HTML、在块级标签间保留自然空格（避免小标题与正文粘连）并生成干净摘要；
   - `site_archive_stats(site)`：聚合全站已发布文章总数、年份跨度、累计总字数与年均篇数。
2. 重构 `themes/maupassant/layout/index.pug`：
   - 首页第 1 页顶部渲染居中 **个人 Hero 名片区**（圆形像素马里奥头像、副标题定位、个人简介与 X / Email / GitHub / RSS 社交图标按钮）。
   - 文章列表升级为单栏 **圆角微边框卡片流**（`.post-card`）：现代无衬线粗体标题、`line-clamp: 2` 整洁两行摘要、底部元信息栏（`日期 · 约 X 分钟 · D1 阅读量`）+ 圆角标签胶囊；移除冗余的 `阅读全文 »` 方框及右侧重复边栏。
3. 新增 `tests/post-stats.test.js` 并在 `tests/theme-build.test.js` 补充首页 Hero 与文章卡片结构断言（同时确认兼容 `tools/monitor-publish.js` 首页标题校验）。

### 可观察结果与验收标准
- 首页视觉对齐现代独立开发者博客风格：居中个人名片 + 清晰圆角文章卡片流，无重复侧栏与 `阅读全文 »` 小框，D1 阅读量 `[data-view-path]` 正常挂载。

### 验证命令与预期结果
- `npm run build && npm test` → 退出码 `0`。

---

## Milestone 6：现代归档页（3 卡统计概览 + 单页可折叠年份时间轴）与文章详情页阅读升级

### 子任务（Subtasks）
1. 在 `_config.yml` 将 `archive_generator.per_page` 设为 `0`（单页完整展示全站归档，不再每 20 篇截断分页）。
2. 重构 `themes/maupassant/layout/archive.pug` 与对应 SCSS 样式：
   - 在主归档页 `/archives/` 顶部展示 **3 张统计概览卡片**（`总文章数`、`年份跨度`、`累计字数`）；在标签/分类筛选页展示清晰的筛选标题与篇数徽章。
   - 下方按年份分组渲染 **可折叠卡片时间轴**（默认展开以兼顾首屏阅读与 SEO，点击年份头部可折叠/展开，带当年篇数角标；每行展示等宽日期 `MM-DD`、文章标题、右侧字数与 D1 阅读量；彻底移除写死的 `#666` 行内颜色）。
3. 升级 `themes/maupassant/layout/post.pug`、`page.pug`、`_partial/post_nav.pug` 与正文排版样式：
   - 文章头部展示大号高对比度无衬线标题 + `发布日期 · 字数 · 预计阅读时长 · D1 阅读量` + 分类/标签胶囊。
   - 当文章包含二级/三级标题时，自动提供清爽的文章目录（TOC）导航卡片；将老式巨型引号 `blockquote::before` 升级为现代圆角左侧强调线引用块；将底部上下篇链接升级为双列圆角导航卡片（`.post-nav-card`）。
4. 在 `tests/theme-build.test.js` 补充归档页统计卡、单页全量文章渲染、详情页目录/上下篇卡片与 `<title>` 监控兼容性断言，执行全量 `npm run build && npm test` 并更新 `Plan.md` 与 `Session_Handoff.md`。

### 可观察结果与验收标准
- `/archives/` 单页展示全站统计概览与按年分组卡片时间轴，亮/暗模式色彩一致。
- 文章详情页正文、引用块、代码块、自动目录、上下篇卡片与 Giscus 评论区形成统一的现代阅读体验，且全量测试与 Hexo 构建 100% 通过。

### 验证命令与预期结果
- `npm run build && npm test` → 退出码 `0`。

---

## Milestone 7：代码块顶部语言栏与零依赖一键复制 + 透明底头像与自定义 404 页

### 子任务（Subtasks）
1. 重写 `themes/maupassant/source/js/copycode.js` 与 `copycode.scss` / `style.scss`（支持浏览器运行与 Node CommonJS 单测导出）：
   - 移除对外部 `unpkg.com` `clipboard.min.js` 与 `toastr` 的依赖（清理 `head.pug` 中对应的外链脚本/样式）；
   - 为每个 `figure.highlight` 自动注入顶部 `.code-header`（左侧从 `figure.classList` 提取并规范化语言标签如 `bash`、`python`、`yaml`、`code`，右侧渲染 `<button type="button" class="code-copy-btn" aria-label="复制代码">复制</button>`）；
   - 点击按钮仅提取 `td.code pre`（或代码块 `pre`）纯代码文本写入剪贴板（含 `navigator.clipboard` 与 `execCommand` 降级），按钮切换为 `data-copied="true"`（「已复制」）并在 2 秒后恢复。
2. 处理首页 Hero 像素头像透明底：
   - 从 `source/img/avatar.jpg` 剥离外围灰白棋盘格背景生成带 Alpha 透明通道的 `source/img/avatar.png`，并在 `themes/maupassant/_config.yml` 将 `info.avatar` 更新为 `/img/avatar.png`。
3. 新增自定义 404 页面与 Workers Assets 路由配置：
   - 新增 `source/404.md`（生成 `public/404.html`，关闭评论框，提供清晰的 404 提示与返回首页/归档快捷按钮，复用全站三态主题）；
   - 在 `wrangler.jsonc` 的 `assets` 中补充 `"not_found_handling": "404-page"`。
4. 新增 `tests/copycode.test.js`（测试语言名解析、顶部栏幂等挂载、纯代码提取不含行号、复制状态切换）并扩展 `tests/theme-build.test.js`（校验 `public/404.html`、`public/img/avatar.png` PNG 签名及移除 `toastr` 外链）。

### 可观察结果与验收标准
- 文章页所有代码块均带现代顶部语言角标与一键复制按钮，复制结果不含左侧行号；
- 首页头像在亮/暗模式下边缘干净透明无棋盘格；访问不存在路径时渲染主题一致的 `404.html`。

### 验证命令与预期结果
- `npm run build && npm test` → 退出码 `0`。

---

## Milestone 8：文章详情页大屏右侧 Sticky 浮动目录（TOC）+ 窄屏保留顶部折叠目录

### 子任务（Subtasks）
1. 升级 `themes/maupassant/layout/post.pug` 与 `themes/maupassant/source/css/style.scss`：
   - 当文章存在二级/三级标题时，保留正文上方 `<details class="article-toc">` 供窄屏/平板（`<1200px`）折叠浏览；
   - 新增右侧浮动目录容器 `<aside class="article-toc-rail" aria-label="文章目录">`，在桌面宽屏（`>=1200px`）下保持正文主体居中阅读宽度不变，在正文右侧以 `position: sticky; top: 84px` 悬浮展示目录，并在宽屏下自动隐藏正文内的重复折叠框；
   - 为正文 `h2, h3, h4` 增加 `scroll-margin-top: 76px`，防止锚点跳转被 61px 吸顶导航栏遮挡。
2. 新增轻量零依赖脚本 `themes/maupassant/source/js/toc-spy.js`（并在 `after_footer.pug` 引入，支持 Node CommonJS 导出）：
   - 基于滚动位置 / `IntersectionObserver` 实时计算当前阅读小节，高亮右侧浮动目录中对应的 `.is-active` 链接并自动保持激活项在目录滚动视口内。
3. 新增 `tests/toc-spy.test.js`（验证章节激活态边界计算）并在 `tests/theme-build.test.js` 校验双形态目录结构与脚本引入。

### 可观察结果与验收标准
- 宽屏阅读长文时右侧目录常驻跟随并高亮当前章节，窄屏自动回退为顶部清爽折叠框，互不干扰。

### 验证命令与预期结果
- `npm run build && npm test` → 退出码 `0`。

---

## Milestone 9：构建期本地 `search.json` + 站内即时秒搜浮层 + 首页分类专栏胶囊筛选

### 子任务（Subtasks）
1. 新增纯 Node 内置逻辑的检索与分类聚合工具 `tools/search-index.js` 及 Hexo 生成器 `scripts/local-search-generator.js`：
   - 在 `hexo generate` 时自动产出 `public/search.json`；
   - 每条记录包含 `title`、`url`、`date`、`readingMinutes`、`wordCountLabel`、`category`（优先取 frontmatter `categories`，缺省按标题/标签规则自动归入 `AI Agent`、`Cloudflare 与网络`、`后端与架构`、`海外金融与生活`、`独立开发与工具`）、`tags`、`excerpt` 与清洗后的纯文本 `searchText`；
   - 严格保证不输出 `notion_id`、`notion_hash` 等内部字段；同时注册 Hexo Helper `site_category_pills(site)` 与 `post_resolved_category(post)` 供首页模板直出分类胶囊与卡片分类徽章。
2. 升级顶栏站内即时搜索（`themes/maupassant/layout/base.pug` + `themes/maupassant/source/js/local-search.js` + `style.scss`）：
   - 将原 `https://www.google.com/search` 外跳表单替换为站内即时搜索组件（保留简洁顶栏搜索框，支持 `/` 或 `Cmd/Ctrl+K` 聚焦、首次交互懒加载并缓存 `/search.json`、即时匹配标题/正文/分类/标签、下拉浮层高亮展示匹配条目、支持 `↑/↓/Enter/Escape` 键盘导航与无结果友好提示）。
3. 升级首页 `themes/maupassant/layout/index.pug` 技术专栏胶囊筛选：
   - 在首页文章流顶部渲染分类胶囊栏（`全部 38` + 各专栏名称与篇数）；
   - 点击分类胶囊即时筛选全站对应专栏文章并渲染同款 `.post-card`（自动联动 `views.js` 批量拉取 D1 阅读量并隐藏分页器），点击「全部」或重置即刻恢复默认分页视图；
   - 将 `themes/maupassant/_config.yml` 中 `version` 递增至 `2.1.0` 刷新静态资源缓存。
4. 新增 `tests/search-index.test.js`（覆盖索引构建、隐私字段过滤、缺省分类归类、关键词多词匹配与分类筛选纯函数）并更新 `tests/theme-build.test.js` 全量构建断言，执行 `npm run build && npm test` 与本地浏览器实机核验。

### 可观察结果与验收标准
- 顶栏搜索框输入任意中英文关键词（如 `Agent`、`RDS`、`Cloudflare`）毫秒级下拉展示全部匹配文章，不再外跳 Google；
- 首页可一键按技术专栏胶囊过滤全量 38 篇文章，`public/search.json` 零隐私泄露，`npm run build && npm test` 100% 通过。

### 验证命令与预期结果
- `npm run build && npm test` → 退出码 `0`。
