# Implementation Plan — 个人博客三态主题系统（Light / Dark / System）

> 当前状态：**待用户确认规划文档（Pending Confirmation）** —— 确认后按 Milestone 1 → Milestone 3 连续执行。

## 里程碑总览

| 里程碑 | 名称 | 依赖 | 状态 |
| --- | --- | --- | --- |
| M1 | 三态主题状态机、首屏防闪烁与页眉胶囊切换控件 | 文档确认 | Pending |
| M2 | 原生 CSS 变量暗色语义色板与响应式组件适配 | M1 | Pending |
| M3 | Giscus 评论区亮/暗主题联动与全量构建回归验证 | M1, M2 | Pending |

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
