# AGENTS.md — `marco-blog` 工作规范

## 1. 物理项目目录与边界

- **物理项目目录（Canonical Path）**：`/Users/yao/personal/marco-blog`
- 本仓库是现有的 Hexo 个人博客项目（部署于 Cloudflare Workers Assets）。所有针对本博客的开发、测试、构建与 Git 操作均须在 `/Users/yao/personal/marco-blog` 内执行。
- **保护已有未提交改动**：操作 Git 时只暂存（`git add`）当前任务实际修改/新增的文件，严禁覆盖、回滚或混入工作区中与当前任务无关的用户未提交文件。

## 2. 文档阅读顺序

每次开始或恢复会话时，按以下顺序阅读项目状态与约束：
1. `AGENTS.md`（本文件：工作规则、命令与提交流程）
2. `Product.md`（产品需求、关键决策、架构约束与验收标准）
3. `Plan.md`（有序里程碑、子任务状态与验证命令）
4. `Session_Handoff.md`（当前进度、已完成工作、验证证据与下一步）
5. `PUBLISHING.md`（线上发布、依赖版本锁定、Notion / R2 / GitHub Issues 同步说明）

## 3. 环境与实际命令

- **Node / npm 版本**：Node `22.23.2`（见 `.node-version`），npm `10.9.2`（见 `package.json`）。
- **依赖约束**：日常功能开发不要随意升级依赖或改动 `package-lock.json`（CI `Validate Blog` 使用 `npm ci`）。
- **常用命令**：
  - 安装依赖（CI 一致）：`npm ci`
  - 运行全量测试：`npm test`（执行 `node --test tests/*.test.js`）
  - 运行单个测试文件：`node --test tests/<file>.test.js`
  - 构建静态站点：`npm run build`（执行 `hexo clean && hexo generate`，产物输出至 `public/`）
  - 本地开发预览：`npm run server`（Hexo 本地服务）或 `npm run preview`（构建后通过 `wrangler dev` 预览 Worker + 静态资源）

## 4. Stop-and-Fix 原则

- 每次代码或样式变更后，必须编写或更新对应的自动化测试并运行验证命令（`npm test` 与必要的 `npm run build`）。
- 一旦测试、Sass 编译或 Hexo 构建失败，必须立即停止后续里程碑，定位并修复根因后重新运行受影响的检查；严禁通过删除测试、弱化断言或跳过检查来伪造通过。
- 若某项检查因外部凭据/网络限制无法执行，必须在 `Session_Handoff.md` 中明确标记为 `unverified/blocked` 并说明原因。

## 5. Git 提交与交接要求

- **原子化语义提交**：每完成一个经过测试验证的独立变更（或里程碑），创建对应的语义化 Git commit（如 `docs: ...`、`feat(theme): ...`、`test(theme): ...`），确保随时可追溯与回滚。
- **精确暂存**：执行 `git commit` 前检查 `git status --short`，仅暂存本次任务涉及的文件。
- **状态同步**：每个里程碑验收通过后及会话结束前，同步更新 `Plan.md` 的里程碑状态与 `Session_Handoff.md` 的验证记录、相关 commit 和下一步计划。
