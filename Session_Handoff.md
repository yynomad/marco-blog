# Session Handoff — 个人博客三态主题系统（Light / Dark / System）

## 1. 项目位置预检记录（Project Location Preflight）

- **物理项目路径（Canonical Path）**：`/Users/yao/personal/marco-blog`（经 `realpath` 校验无软链跳转）。
- **选择依据**：用户要求为现有个人博客项目增加 `dark / light / system` 主题能力，`/Users/yao/personal/marco-blog` 是 `/Users/yao/personal/` 下现有的 Hexo 个人博客仓库。按全局规则保留原目录及工作区中用户已有的未提交改动（`PUBLISHING.md`、`package.json`、`.github/workflows/sync-github-issues.yml`、`tests/sync-github-issues.test.js`、`tools/sync-github-issues.js`）。

## 2. 当前阶段与进度

- **当前里程碑**：**全部完成（Phase 1 M1–M3、Phase 2 M4–M6 & Phase 3 M7–M9 Completed）**。
- **已完成工作**：
  - Phase 1（提交 `920608f`、`539a9fc`、`3a46a04`、`fa6452e`、`389235f`）：完成三态主题系统、Giscus 同步与左对齐修复并部署上线。
  - Phase 2 规划（提交 `e5d661f`）：确认 2024+ 现代卡片与排版升级范围并获用户授权。
  - **M4 完成**（提交 `6b0bacf`）：升级为单行吸顶毛玻璃导航栏、现代无衬线与等宽字体栈及高对比度亮/暗设计令牌。
  - **M5 完成**（提交 `72f8960`）：新增零依赖字数/阅读时长与归档聚合辅助器（`tools/post-stats.js`、`scripts/post-stats.js`、`tests/post-stats.test.js`），将首页 `index.pug` 升级为居中个人 Hero 名片 + 单栏圆角文章卡片流。
  - **M6 完成**（提交 `8915198`）：将 `_config.yml` `archive_generator.per_page` 设为 `0` 实现归档单页全量展示；重构 `archive.pug` 为 **顶部 3 卡统计概览（总文章数 / 年份跨度 / 累计字数）+ 原生 `<details open>` 可折叠年份卡片时间轴**；重构 `post.pug`、`page.pug`、`post_nav.pug`、`tag.pug` 为现代详情阅读页；并将主题静态资源版本号升级至 `version: 2.0.0`。
  - **细节优化**：
    1. 在 `source/about/index.md` 关闭「关于我」独立页面的评论框（`comments: false`），保留文章详情页 Giscus 评论；
    2. 按用户预览反馈将顶栏主题切换器从三段胶囊改为 **单图标触发按钮 + 下拉选择菜单**（点击展开 `浅色 / 深色 / 跟随系统` 并带勾选状态，选定自动收起，支持点击外部与 `Escape` 关闭）；
    3. 将 `after_footer.pug` 中 `fancybox` 脚本由无序 `async` 改为有序 `defer`，消除控制台初始化时序报错。
- **待完成工作（Phase 2）**：无（M4–M6 全部完成）。
- **待完成工作（Phase 3）**：
  - [x] **M7**：代码块顶部语言栏与零依赖一键复制 + 透明底像素头像与自定义 404 页
  - [x] **M8**：文章详情页大屏右侧 Sticky 浮动目录（TOC）+ 窄屏保留顶部折叠目录
  - [x] **M9**：构建期本地 `search.json` + 站内即时秒搜浮层 + 首页分类专栏胶囊筛选
- **当前阻塞项（Blockers）**：无。

## 3. 已确认范围与执行授权状态

- **已确认关键决策**：
  1. **实现方案**：采用原生 CSS Custom Properties 暗色语义色板 + `<head>` 首屏防闪烁 + Giscus `postMessage` 主题实时同步（替代原主题 `filter: invert(100%)` 滤镜反色方案）—— 用户已回复 `y` 确认。
  2. **UI 位置与形态**：采用页眉三态胶囊分段按钮（`浅色 / 深色 / 跟随系统`）—— 用户已回复 `y` 确认。
  3. **2024+ 现代卡片与排版升级路线**：保留现有 Hexo 自动化与部署底座，直接将主题布局与样式升级为单行毛玻璃顶栏 + 首页 Hero 名片与单栏圆角卡片流 + 统计概览归档页 + 现代无衬线文章详情页（方案 A）—— 用户已回复 `y` 确认并已完成上线。
  4. **Phase 3 体验移植决策**：在与本地 TanStarter 版同屏对比后，用户明确选择保留 `marco-blog` Hexo 底座与自动化发布链路，将 TanStarter 版胜出的 3 项核心体验（代码块顶部语言栏与一键复制、大屏右侧 sticky 浮动目录 + 窄屏折叠、Hexo 构建期本地 JSON 站内即时秒搜 + 分类胶囊）连同自定义 404 页与头像透明底一并落地到 `marco-blog`。
- **执行授权状态**：Phase 3 范围与技术路线已明确；按全局规则完成 `Product.md`、`Plan.md`、`Session_Handoff.md` 更新，待用户确认后立即连续执行 **M7 → M9**。

## 4. 验证记录（Validation Results）

- M1 单元测试：`npm test` → 47/47 通过。
- M2 构建与测试：`npm ci && npm run build && npm test` → Hexo 静态构建零错误通过，49/49 测试通过。
- M3 全量回归验证：`npm run build && npm test` → Hexo 生成 92 个静态文件零错误通过，`node:test` 全量 **50/50** 用例全部通过。
- Phase 2（M4–M6）全量回归验证：`npm run build && npm test` → Hexo 生成 90 个静态文件（归档合并为单页全量展示）零错误通过，`node:test` 全量 **53/53** 用例全部通过。
- Phase 3 M7 验证：`npm run build && npm test` → 零错误通过，`node:test` **57/57** 用例全部通过（含 `copycode.test.js` 纯代码提取与复制交互测试、`avatar.png` RGBA 通道校验、`404.html` 产物校验）。
- Phase 3 M8 验证：`npm run build && npm test` → 零错误通过，`node:test` **59/59** 用例全部通过（含 `toc-spy.test.js` 百分比编码中文锚点解码与滚动激活章节定位单测、双形态目录结构与 CSS 断言）。
- Phase 3 M9 全量回归验证：`npm run build && npm test` → 零错误通过，产出脱敏 `public/search.json`（38 篇全量文章，零 `notion_id` / `notion_hash` 残留）与静态资源 `?v=2.1.0`，`node:test` 全量 **62/62** 用例全部通过。

## 5. 相关提交（Related Commits）

- `920608f`：`docs: add spec, plan, AGENTS rules, and handoff for dark/light/system theme`
- `539a9fc`：`feat(theme): add light/dark/system state machine, FOUC guard, and header switcher`
- `3a46a04`：`feat(theme): replace invert filter with native CSS dark palette and build tests`
- `fa6452e`：`feat(theme): sync Giscus comment theme with light/dark/system switcher`
- `389235f`：`fix(theme): use left alignment in post-content to prevent stretched letters`
- `e5d661f`：`docs: add Phase 2 modern card UI and typography redesign plan`
- `6b0bacf`：`feat(theme): upgrade to sticky glass navbar and modern sans-serif typography`
- `72f8960`：`feat(theme): add homepage profile hero, post cards, and reading time stats`
- `8915198`：`feat(theme): redesign archive overview timeline and article reading page`
- `b1bdc3c`：`feat(theme): switch theme control to dropdown menu and disable about comments`
- `6e9c360`：`docs: add Phase 3 plan for code copy bar, sticky TOC, local search/categories, 404, and transparent avatar`
- M7 提交：`7eb8461`（或 M7 提交 `feat(theme): add zero-dep code header/copy button, transparent avatar, and custom 404 page`）
- M8 提交：`994093a`（或 M8 提交 `feat(theme): add desktop sticky TOC rail with scroll-spy while keeping mobile collapsible TOC`）
- M9 提交：`5f6f95c`（`feat(search): add local search.json generator, instant search dropdown, and homepage category pills`）
- 头像同名资源防覆盖修复提交：`ea557ef`（`fix(theme): use /img/mario-avatar.png to prevent theme default avatar override`）
- `plain text` 代码块冗余副标题收敛提交：the commit containing this record（`fix(theme): absorb Hexo code fence figcaption into unified code-header`）

## 6. 运行与验证说明（Run Instructions）

```bash
cd /Users/yao/personal/marco-blog
npm test
npm run build
npm run server
```

## 7. 下一步（Next Steps）

1. 本地建议使用与生产环境一致的 `npm run preview`（或 `npx wrangler dev --port 4000`）预览 Phase 3 全套体验（真透明像素马里奥头像 `/img/mario-avatar.png`、技术专栏胶囊无刷新过滤、顶栏站内秒搜、文章页代码块顶部语言栏与一键复制、大屏右侧 Sticky 浮动目录、自定义 `404.html` 及本地 D1 `/api/views` 阅读量接口）。
2. 用户确认本地预览效果满意后，可执行 `git push origin main`（或 `npm run deploy`）发布至 `https://blog.heyyao.com/` 并通过 `?v=2.1.0` 自动刷新缓存。
