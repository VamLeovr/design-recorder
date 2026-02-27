# 部署说明（V0.1）

Date: 2026-02-27

## 1. 当前交付类型

当前仓库为 **离线可验证核心实现**，可完成：

- 业务逻辑运行与测试验证
- 语法级构建检查（`npm run build`）
- Unit/Integration/E2E（Node 环境）测试

当前不包含：

- Electron 打包产物（`.app` / `.dmg`）
- 前端资源构建流水线（Vite 等完整链路）

## 2. 本地验证部署（离线）

### 2.1 前置

- Node.js `>=24`
- macOS / Linux / Windows 任一可运行 Node 环境

### 2.2 验证步骤

```bash
npm run build
npm run test:all
```

预期：

- `build-check: syntax validated for N file(s)`
- 全部测试通过，无 fail

## 3. 联网环境正式部署建议

在可联网环境执行以下工作：

1. 安装完整依赖（Electron/React/Vite/Playwright GUI）。
2. 增加生产脚本（示例）：
   - `dev`: 本地桌面调试
   - `bundle`: 前端资源打包
   - `dist`: Electron 打包出产物
3. 配置安全基线：
   - `contextIsolation: true`
   - `sandbox: true`
   - 严格 preload 白名单
4. 补充打包验收：
   - 安装包可启动
   - 核心流程可用（导入/分析/归档/重试）

## 4. 运行时配置建议

建议使用环境变量集中配置：

```bash
DR_STORAGE_ROOT=/path/to/assets
DR_DB_PATH=/path/to/app.db
DR_ANALYSIS_TIMEOUT_MS=30000
DR_MAX_IMPORT_BYTES=20971520
```

说明：当前代码已内置默认值，后续可在主进程启动时接入环境变量覆盖。

## 5. 回滚策略

1. 保留上一个可用发布包。
2. 数据层保持向后兼容前，禁止 destructive migration。
3. 回滚时优先恢复可执行包，再恢复数据目录快照。
