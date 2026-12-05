# 个人市场研究与复盘工作台

以盘后复盘为起点，在真实项目中学习 Spec、AI 编程、Sumi 检查、GitHub 协作、Pi、MCP 与 Agent 评测。

当前实现数据底座：PostgreSQL 18 保存两份版本化模拟快照，页面可切换日期、查看市场指标、板块变化、来源与程序计算依据。报告生成、MCP、Pi 和报告保存尚未接入，不产生模型费用。

## 本地启动

使用 `.nvmrc` 中的 Node 22.23.2 与 npm 10.9.8：

```sh
npm ci --ignore-scripts --no-audit
npm run hooks:install
cp .env.example .env
```

先按下节启动 PostgreSQL，再初始化样本并启动：

```sh
npm run db:setup
npm run dev
```

另开终端运行前端：

```sh
npm run dev:web
```

打开 Vite 输出的本地地址。开发期 `/api` 代理至 `127.0.0.1:3000`。`GET /api/health` 仅表示 HTTP 进程存活，不表示数据库与模型就绪。

构建后用 `npm run build`、`npm start`，由同一 Fastify 进程在本地提供页面与 API。当前 `start` 使用 POSIX 环境变量语法，适用于本机 macOS 与 Linux CI。

## PostgreSQL

开发与 CI 统一使用 PostgreSQL 18，不用 SQLite 替代。已有隔离的 PostgreSQL 18 实例可直接配置；有 Docker Compose 时可运行：

```sh
cp .env.example .env
docker compose up -d --wait postgres
npm run db:check
npm run db:setup
```

没有 Docker 的 Apple Silicon macOS 可安装 `brew install postgresql@18`，再执行 `npm run db:local:start`。该脚本使用 PostgreSQL 18 的二进制，在本仓库 `.local/postgresql18` 创建独立数据目录，仅监听 `127.0.0.1:54329`；不会启动 Homebrew 全局服务或复用其他数据库目录。其他安装路径可通过 `PG_BIN` 指定二进制目录。`npm run db:local:stop` 停止项目实例并保留数据。两种启动方式使用相同端口，选择其一。

Compose 使用命名卷。示例凭证只适用于本地隔离环境。`.env`、`.local/`、凭证与数据库文件不入 Git；已有 `.env` 不要覆盖。`db:check` 只读探测版本，`db:setup` 在事务内执行有序迁移、检查已应用 SQL 摘要，再幂等导入固定样本。服务启动不自动执行 DDL 或覆盖样本。

## 数据与数据库测试

```sh
npm run test:db
# 或通过 Sumi 获取数据库检查回执
npm exec --offline -- sumi run database --all
```

数据库测试优先使用 `TEST_DATABASE_URL`，否则使用 `.env` 的 `DATABASE_URL`；目标须是允许创建测试 schema 的隔离开发/测试数据库。每例创建随机 schema，连接 search_path 指向该 schema，结束后删除自己的 schema，不清空开发快照表。CI 使用临时 PostgreSQL 18。

当前数据接口为 `GET /api/snapshots` 与 `GET /api/snapshots/:id?version=1`。后者返回指定快照、前序快照身份和计算依据。不支持的日期/版本返回 404，非法参数返回 400，数据库不可用返回 503；无替代日期或内存数据回退。

样本原始金额为整数亿元，板块涨跌幅为整数基点（100 基点 = 1%）。相对成交额变化采用整数比率计算，百分比保留两位小数，恰好半个最小单位时远离零舍入；板块差值以百分点展示。缺失为 `null`，前值为零时相对变化不可计算。快照内容与版本固定；数据库首次导入时间单独生成，重复导入不改变它。

## 检查与协作

```sh
npm run check
```

该命令使用项目锁定的 Sumi 编排格式/静态检查、类型、测试与构建。实际流程见 `control/flows/check.flow.yaml`。`npm run hooks:install` 将本仓库 Git hook 指向 `.githooks`；提交前调用同一检查命令。初版 hook 检查整个工作目录，不证明提交的暂存区与测试内容完全一致；提交前保持暂存区和预期内容一致，并查看差异。后续增加按提交对象验收的推送门禁。

安装临时使用 `--no-audit`：已复现 npm 10.9.8 与 12.2.3 的内置审计在解析 Sumi 捆绑的 `@sumi/*` 依赖时抛出 `Cannot read properties of null (reading 'trim')`。锁文件与安装完整性校验保留，格式、类型、测试与构建没有跳过。**依赖漏洞审计尚未完成**，发布前需解决审计工具兼容并形成独立证据；不能将这个参数理解为依赖安全认证。

GitHub Actions 在 PR 和 main 推送时独立安装锁文件依赖、运行常规检查和 Sumi `database` 流程，并连接临时 PostgreSQL 18。骨架的真实 Linux CI 已通过，首个[功能 PR #1](https://github.com/IAMWHYHR/market-research-workbench/pull/1) 已建立；最新功能状态以该 PR 当前提交的检查为准。

`main` 已配置 PR 与 GitHub Actions `check` 必需检查、最新基线、管理员受约束、禁止强推/删除、线性历史和对话解决规则。已用明确的 CI 失败探针观察到非草稿 PR 被标为 BLOCKED，随后撤销探针并重跑；完整证据见[GitHub 交付记录](docs/verification/0004-github-delivery.md)。配置副本 `.github/main-protection.json` 不会自动应用或防止管理员修改实际规则。当前单人模式不要求第二位审查者批准，也未接入独立 AI 审查或 OpenSpec CLI 校验。

CI 将实际测试 commit/tree 与 Sumi 回执作为 artifact 保留 14 天；PR 默认验证合并预览提交，不能混同于仅测试分支 head。后续 PR 按 `.github/pull_request_template.md` 关联 Spec、差异、验证与审查限制。

## 规格与学习路线

- [战略与里程碑](docs/strategy.md)
- [首份需求规格](openspec/changes/create-daily-review/specs/daily-review/spec.md)
- [架构方案](openspec/changes/create-daily-review/design.md)
- [PostgreSQL 与 MCP 决策](docs/decisions/0001-postgresql-mcp-first.md)
- [本切片任务](openspec/changes/create-daily-review/tasks.md)
- [骨架验证记录与未完成项](docs/verification/0001-scaffold.md)
- [数据底座、数据库与浏览器验证记录](docs/verification/0002-data-foundation.md)
- [数据底座代码自审与迁移修复](docs/verification/0003-code-review.md)
- [首次 GitHub 交付与门禁实验](docs/verification/0004-github-delivery.md)

工程检查证明代码满足已接入的规则；软件测试验证确定性行为；真实模型评测验证分析结果与语义质量。这三者分别记录证据，逐步接入。
