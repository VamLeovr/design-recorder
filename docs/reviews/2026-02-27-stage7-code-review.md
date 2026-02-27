# 阶段 7 代码审查报告（V0.1）

Date: 2026-02-27

## 审查范围

- 主流程服务层：`asset-service`, `analysis-service`
- 数据层：`asset-repository`, `analyze-job-repository`, `keyword-repository`
- IPC 层与渲染交互层
- 测试完整性与关键验收约束

## Findings（按严重级别）

### Important（已修复）

1. 导入流程缺少 DB 失败后的文件回滚，可能产生孤儿文件
- 文件：`src/main/services/asset-service.js`
- 影响：写盘成功但入库失败时，本地文件残留，长期会累积脏数据。
- 修复：在入库异常分支增加文件清理；并将文件命名切换为 `assetId`，避免并发重复导入时误删共享文件。
- 验证：`asset import cleans up written file when db insert fails` 通过。

2. 并发重复导入时，唯一键冲突未映射为业务错误
- 文件：`src/main/services/asset-service.js`
- 影响：用户会收到底层 SQLite 错误，不符合 `DUPLICATE_ASSET` 业务语义。
- 修复：识别 `assets.sha256` 唯一约束冲突并抛出 `DuplicateAssetError`。
- 验证：`asset import maps sha uniqueness constraint error to duplicate asset error` 通过。

3. 分析成功路径未校验关键词数量，可能违反 PRD 的“5+关键词”约束
- 文件：`src/main/services/analysis-service.js`
- 影响：分析返回过少关键词时仍标记成功，影响检索质量与验收一致性。
- 修复：增加关键词归一化与最小数量校验，不足 5 条直接走失败状态。
- 验证：`analysis marks job failed when analyzer returns fewer than 5 keywords` 通过。

### Open Findings

- 当前未发现阻塞进入下一阶段的 Critical/Important 未解决问题。

## 验证证据

1. `npm run test:all`
- Unit: 4 passed, 0 failed
- Integration: 9 passed, 0 failed
- E2E: 1 passed, 0 failed

2. `node --test --experimental-test-coverage tests/unit/*.spec.js tests/integration/*.spec.js tests/e2e/*.spec.js`
- Total: 14 passed, 0 failed
- Coverage:
  - line: 95.71%
  - branch: 83.92%
  - funcs: 82.69%

## 剩余风险与建议（非阻塞）

1. `node:sqlite` 仍为 experimental API
- 影响：Node 版本升级时可能出现兼容性波动。
- 建议：后续迁移到稳定 SQLite 驱动（如 `better-sqlite3`）并补迁移测试。

2. Electron/React 真实运行时尚未在联网依赖环境下执行打包验证
- 影响：当前是离线可运行核心实现，生产打包链路仍需补验。
- 建议：在可联网环境执行依赖安装、构建与桌面端冒烟测试。
