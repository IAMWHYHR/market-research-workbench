# 工程骨架验证记录

日期：2026-12-05。范围：`create-daily-review` 的工程准备，不代表复盘 Spec 验收完成。当前尚无 Git 提交，记录对应本地源文件；后续 PR 必须重新取得提交对应的 CI 回执。

## 已验证

| 检查 | 实际结果与范围 |
| --- | --- |
| 锁文件安装 | Node 22.23.2、npm 10.9.8；`npm ci --ignore-scripts --no-audit` 成功，安装 136 个包；未修改全局 npm |
| 项目 Sumi | 0.14.22；`sumi vendor --dependency` 校验并记录发布构建身份，不借用 aigc 的 node_modules |
| 确定性门禁 | `npm run check` 通过：Biome、TypeScript、Vitest、前后端构建 |
| 测试 | 1 个测试文件、8 个用例通过；HTTP 存活与尚未开放能力声明、端口配置的正常及错误边界 |
| 拒绝实验 | 临时向 `src/server/config.ts` 加入错误类型赋值，直接运行 `.githooks/pre-commit` 返回 1；Sumi 的类型与构建步骤失败。实验在 finally 中恢复原文件 |
| 恢复实验 | 恢复后直接运行同一 hook 返回 0；`check#r20261205044528793-80db95` 通过 |
| 生产启动 | 从 `dist/server/main.js` 启动真实 HTTP 进程；页面、构建 JS、健康接口返回 200；不存在的 API、`.env` 与源文件路径返回 404；结束时关闭进程 |
| Sumi 接线 | doctor 返回 PASS；`sumi update --check` 报告适配无漂移，警告与限制如下 |

临时类型错误对应失败回执：`check#r20261205035005331-9219cf`。完整本地回执位于被忽略的 `.sumi/runs/`，不将本地缓存作为远程审查证据。拒绝实验直接执行 hook，**未创建一次失败或成功的 Git 提交**；尚未验证 Git 对暂存区快照的独立验收。

## 环境与未验证项

- PostgreSQL 18 的 Compose 和 CI 服务已配置。本机仅发现 PostgreSQL 16.15，无运行中的默认实例，未发现 Docker；未启动 PostgreSQL 18，也未运行数据库探测或业务数据库测试。
- GitHub 工作流尚未推送和执行，没有 PR、远程检查或分支合并保护的成功证据。
- Sumi Codex 项目适配已生成，但 doctor 报告四个 hook 尚未获得 Codex 信任，因此不能宣称自动上下文送达或读取门槛已经生效。当前 `rules=off`，规则文件以人工阅读约定为主。
- doctor 不识别自定义 `.githooks` 管理器；本仓库实际 `core.hooksPath=.githooks`，pre-commit 可执行并已直接测试。它与 Codex 项目 hook 是两种入口。
- doctor 提示 Codex 不支持项目级 commands；不依赖这些生成文件提供控制能力。
- 尚无 AI 代码审查、OpenSpec CLI 验证、浏览器交互测试、MCP、Pi、真实模型评测、迁移、报告生成或保存。

## 安装问题与处理

初次默认安装在 npm 审计处理 Sumi 捆绑依赖时失败，留下不完整文件；按锁文件干净安装后，类型声明和原生构建依赖恢复，检查通过。

随后验证默认 `npm ci --ignore-scripts`，npm 10.9.8 仍在审计阶段抛出 `Cannot read properties of null (reading 'trim')`；使用 npx 临时运行 npm 12.2.3 也复现。日志堆栈位于 `@npmcli/metavuln-calculator` / 审计报告路径，涉及捆绑且 registry 不单独公开的 `@sumi/*` 包。没有证据证明更换业务代码能修复此工具兼容问题。

当前明确使用 `--no-audit` 完成可复现安装，保留锁文件完整性验证及全部四项代码门禁；不把禁用安装附带审计称为漏洞审计通过。**依赖漏洞审计是未完成项，需在公开发布前解决并单独验证。**

## 这一片要理解的关系

Spec 规定用户可观察行为；design 记录如何实现及取舍；tasks 跟踪工作状态。Sumi 编排已有检查，不自动创造测试或替代代码审查。Git hook 在本地触发检查，用户可修改本地环境，因此远程 CI 仍需独立执行；只有进一步配置并验证合并规则，检查才成为 GitHub 的合并条件。

下一片将用固定模拟快照把 Spec 的数值、单位、空值与日期隔离落实为领域测试，同时准备隔离的 PostgreSQL 18 环境。
