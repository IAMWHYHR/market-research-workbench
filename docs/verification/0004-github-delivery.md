# 首个 GitHub 交付与门禁实验

日期：2026-12-05。PR：[数据底座 #1](https://github.com/IAMWHYHR/market-research-workbench/pull/1)。本文件记录实验事实，最新功能提交的状态以 PR 当前 head 对应的检查为准，不沿用旧提交的绿色结果。

## 提交与基线

仓库最初没有提交。先备份全部未提交的项目文件，再整理出可运行的骨架作为 `main` 基线 `70dfa6240dd61cc82ce574eee5927ac86c00fe25`，之后在 `codex/data-foundation` 恢复并提交数据底座。整理的是本次可审查提交边界，不将提交时间伪装成过去的开发时间。

基线通过本地 pre-commit/Sumi 和 PostgreSQL 连通性；[GitHub 基线 CI](https://github.com/IAMWHYHR/market-research-workbench/actions/runs/47490693233) 在 Linux 上安装锁文件依赖并成功执行检查。Git 作者仅在本仓库配置为当前 GitHub 登录 IAMWHYHR 及其公开 noreply 邮箱，没有更改全局 Git 身份。

功能提交 `e785755` 包含数据底座、迁移历史修复及自审记录。原切片的本地证据见 `0002-data-foundation.md`，代码复核见 `0003-code-review.md`。

## 合并规则：已写入并回读确认

`.github/main-protection.json` 是本次期望配置的版本化副本，**文件本身不会自动应用规则**。实际规则已通过有管理员权限的 GitHub CLI 写入，再经 API 回读核对：

- `main` 要求 PR；单人模式批准数量为 0，不宣称有独立批准。
- 必须通过 GitHub Actions（app ID 15368）产生的 `check`，且分支需保持最新基线。
- 管理员也受规则约束；禁止强推与删除；要求线性历史和解决审查对话。
- 没有开启自动合并，也没有绕过规则执行合并。

回读命令：`gh api repos/IAMWHYHR/market-research-workbench/branches/main/protection`。后续规则变更应先审查配置差异，再应用并回读，不把副本的存在视为生效证据。

## 失败探针的实际证据

临时提交 `f315116985e862a2f2da26638fea933c5524b059` 仅在工作流的业务/数据库检查之后加入显式 `exit 1`。本地 pre-commit 照常执行且通过：本地门禁验证代码，不在本机执行 GitHub 工作流。实验没有用 `--no-verify` 绕过检查，也没有故意破坏业务代码。

[探针运行 #2](https://github.com/IAMWHYHR/market-research-workbench/actions/runs/47491063426) 的实际顺序：

1. 干净安装成功。
2. Sumi `check#r20261205065135756-0f2e76` 通过。
3. Sumi `database#r20261205065137926-ec3de2` 通过。
4. 显式探针步骤失败，整个必需 `check` 结论为 FAILURE。
5. 即使失败仍上传 Sumi 回执，artifact ID 为 `15920437735`，保留 14 天。

随后回读 PR：`isDraft=false`、head 为该探针提交、`check=FAILURE`、`mergeStateStatus=BLOCKED`。因此观察到了失败检查对非草稿 PR 的阻断。**未尝试调用合并接口**，不会把只读取 BLOCKED 状态描述成一次被 GitHub 拒绝的合并请求。

探针已在后续提交撤销，最终文件差异不保留失败步骤。恢复后必须等待最新 head 的完整检查，再将其视作可继续审查；不使用 probe 之前的结果替代。

## 证据对应哪个版本

GitHub PR 事件默认检出合并预览提交。失败运行的 PR head 为 `f315116...`，实际测试的 merge commit 为 `5e45244612e71c074010723080944ac3e494161b`。工作流用 Git 记录实际 commit/tree 到 `.sumi/tested-revision.txt`，与 `.sumi/runs/` 一同上传；artifact 名称带实际 `github.sha`。

因此，复核应同时核对 PR head、base、run、测试的 merge commit/tree、Sumi 结果和实际测试日志。base 或 head 改变后，过去的绿色不能证明新的组合通过。

## 仍有边界

这次是实现者会话自审，不是第二位人工或独立模型批准；没有伪造 APPROVED。仓库管理员仍能修改规则；同一作者也能提交工作流修改，当前机制不是对仓库管理员或控制文件作者的独立信任边界。以后有独立审查者时再配置 approvals 和 CODEOWNERS。

依赖漏洞审计兼容、Codex 项目 hook 信任、AI 审查插件、MCP、Pi 与报告生成/保存仍未完成。PR 保持打开供复核，合并作为后续明确动作处理。
