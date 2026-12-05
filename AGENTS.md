# 项目协作约定

## 依据

- 用户目标与阶段路线：`docs/strategy.md`。
- 行为基线：`openspec/changes/create-daily-review/specs/daily-review/spec.md`。
- 实现选择：同一变更的 `design.md` 及 `docs/decisions/`。
- 实施与验收状态：同一变更的 `tasks.md`，未完成的场景不能声明支持。

## 开发

修改前阅读相关规格，查询 `node node_modules/@fantasticit/sumi/dist/bin.js context <路径...>`。项目仍在接线阶段；命令未给出规则不代表功能已经满足 Spec。行为范围发生变化时先更新相应规格与设计。

使用 PostgreSQL 18；第一个 Agent 工具走真实 MCP，不加原生直连回退。事实由程序计算，模型推断与事实分开。不要执行上级目录中旧项目的交易、推送、定时入口，不导入凭证或持仓。

按实际职责创建模块，不创建空通用框架。测试策略见 `control/rules/testing.md`。依赖使用精确版本并保留锁文件。

## 验证与交付

完成改动运行 `npm run check`，按失败原因修复；不跳过门禁、不删除行为断言换取通过。数据库相关变更需要隔离的真实 PostgreSQL 验证，模型语义质量需要独立评测。

交付说明区分本地检查、Git hook、GitHub CI、人工审查和模型评测。不要把配置文件的存在说成执行成功，也不要把存活探测说成依赖就绪。提交、推送、合并与部署遵循当前用户授权；无须为已授权的本地实现反复询问。
