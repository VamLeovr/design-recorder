# 阶段 6 测试验证报告（V0.1）

Date: 2026-02-27

## 验证目标

- 以 TDD 方式补齐关键业务约束测试。
- 提供 fresh verification evidence，证明当前代码可通过单元/集成/E2E。
- 产出覆盖率统计，作为阶段 6 输出物。

## 新增测试点（本阶段）

1. `asset import rejects unsupported file extension`
- 文件：`tests/integration/asset-import.spec.js`
- 价值：约束图片白名单，仅允许 `png/jpg/jpeg/webp`。

2. `analysis marks job failed when analyzer exceeds timeout`
- 文件：`tests/integration/analysis-retry.spec.js`
- 价值：覆盖 PRD 要求的“分析超时视为失败”。

3. `buildAssetViewModels maps status view for assets`
- 文件：`tests/unit/use-assets.spec.js`
- 价值：补齐渲染状态映射逻辑覆盖。

## RED -> GREEN 证据

### RED（失败已观察）
- 运行：`npm run test:integration -- tests/integration/asset-import.spec.js tests/integration/analysis-retry.spec.js`
- 失败点：
  - 不支持文件类型未被拒绝（缺少 `UNSUPPORTED_FILE_TYPE`）。
  - 分析超时未判失败（返回了 `success`）。

### GREEN（修复后通过）
- 运行：`npm run test:integration -- tests/integration/asset-import.spec.js tests/integration/analysis-retry.spec.js`
- 结果：`6 passed, 0 failed`

## 最终验证命令与结果

1. `npm run test:all`
- Unit: 4 passed, 0 failed
- Integration: 6 passed, 0 failed
- E2E: 1 passed, 0 failed
- Total: 11 passed, 0 failed

2. `node --test --experimental-test-coverage tests/unit/*.spec.js tests/integration/*.spec.js tests/e2e/*.spec.js`
- Total tests: 11 passed, 0 failed
- Coverage summary:
  - line: `95.35%`
  - branch: `83.33%`
  - funcs: `81.61%`

## 本阶段代码修复点

1. `src/main/services/asset-service.js`
- 增加文件类型白名单校验。
- 新增 `UnsupportedFileTypeError`（`code=UNSUPPORTED_FILE_TYPE`）。

2. `src/main/services/analysis-service.js`
- 增加可配置分析超时（默认 30s）。
- 超时抛出 `ANALYSIS_TIMEOUT` 并走失败状态流。

3. `src/renderer/hooks/useAssets.js`
- 增加对应单测覆盖（功能逻辑本身保持不变）。

## 约束说明

- 当前环境无法访问 npm registry，测试框架使用 Node 内置 `node:test`，数据库使用 `node:sqlite`。
- Electron/React 的完整运行时打包验证需在可联网安装依赖后补做。
