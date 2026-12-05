# 个人市场研究与复盘工作台

在实际项目中学习 Spec、AI 编程、Sumi 检查、GitHub 协作、Pi、MCP 与 Agent 评测。

当前基线为工程骨架：三栏占位页面、Fastify 存活接口、数据库连接探测和确定性门禁。数据底座将在首个功能 PR 中加入；目前没有模型、MCP、报告生成或保存能力。

## 启动与检查

使用 Node 22.23.2、npm 10.9.8：

```sh
npm ci --ignore-scripts --no-audit
npm run hooks:install
npm run build
npm start
```

通过 http://127.0.0.1:3000 访问，不直接打开源码 index.html。开发时分别运行 `npm run dev` 与 `npm run dev:web`，访问 Vite 输出的本地地址。

`npm run check` 由 Sumi 编排格式、类型、测试、构建；本地 pre-commit 调用相同入口。当前仅验证整个工作目录，不独立验收暂存区；提交前须核对暂存内容。

## 数据库与限制

开发/CI 选定 PostgreSQL 18。有 Docker 时复制 `.env.example` 为 `.env` 后运行 `docker compose up -d --wait postgres` 和 `npm run db:check`。示例凭证仅用于本地隔离环境；Compose 绑定本地 54329 端口并使用持久卷。当前没有迁移或业务表，`db:check` 仅验证真实 PostgreSQL 18 连通性。

npm 10.9.8/12.2.3 的内置审计在处理 Sumi 捆绑的 @sumi 包时曾崩溃，安装暂用 `--no-audit`；锁文件完整性校验与代码检查保留，依赖漏洞审计尚未完成。Sumi 的 Codex hook 信任、AI 审查及 GitHub 合并保护尚未配置，不能将配置存在视作执行成功。

## 规格与证据

- [战略](docs/strategy.md)
- [需求基线](openspec/changes/create-daily-review/specs/daily-review/spec.md)
- [架构与后续设计](openspec/changes/create-daily-review/design.md)
- [实施任务](openspec/changes/create-daily-review/tasks.md)
- [先前骨架验证记录](docs/verification/0001-scaffold.md)

首个提交是本次交付整理出的骨架基线，提交时间不代表历史开发顺序；数据底座单独进入功能分支与 PR。
