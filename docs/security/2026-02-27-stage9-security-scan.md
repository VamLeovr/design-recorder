# 阶段 9 安全扫描报告（V0.1）

Date: 2026-02-27

## 扫描范围

- IPC 边界与 payload 校验
- 文件导入链路（输入、写盘、错误映射）
- 分析链路（超时/关键词约束）
- 资源滥用风险（大 payload）

## Findings（按严重级别）

### Important（已修复）

1. 导入 payload 缺少大小限制，存在资源耗尽风险（内存/磁盘）
- 文件：`src/main/services/asset-service.js`
- 修复：新增 `MAX_IMPORT_BYTES=20MB` 限制，超限抛 `PAYLOAD_TOO_LARGE`。
- 测试：`asset import rejects oversized payload`。

2. IPC handler 未校验 payload 结构，畸形输入可能触发进程异常（DoS）
- 文件：`electron/ipc/handlers/assets.js`, `electron/ipc/handlers/analysis.js`
- 修复：新增 payload 校验，异常统一映射为 `INVALID_IMPORT_PAYLOAD` / `INVALID_ARCHIVE_PAYLOAD` / `INVALID_RETRY_PAYLOAD`。
- 测试：
  - `asset handler rejects malformed import payload`
  - `analysis handler rejects malformed retry payload`

### Important（延续修复，已验证）

3. DB 失败时文件残留（孤儿文件）
- 文件：`src/main/services/asset-service.js`
- 状态：已在阶段 7 修复，阶段 9 复核通过。

4. 分析结果关键词最小数量不达标
- 文件：`src/main/services/analysis-service.js`
- 状态：已在阶段 7 修复，阶段 9 复核通过。

## Open Risks（非阻塞）

1. 文件类型校验当前基于扩展名，未做 magic-byte 检测
- 影响：可能将伪装扩展名文件当图片处理。
- 建议：V1.0 增加文件头校验（PNG/JPEG/WebP signature）。

2. `node:sqlite` 为 experimental API
- 影响：未来 Node 升级可能引入兼容性波动。
- 建议：迁移到稳定 SQLite 驱动并补迁移测试。

3. Electron 真实 contextBridge/权限配置仍待联网依赖环境下验证
- 影响：当前为离线核心实现，生产级安全加固尚未完成。
- 建议：联网后补充 `contextIsolation/sandbox` 配置审计与端到端验证。

## 验证证据（fresh）

1. 安全相关回归
- `npm run test:integration -- tests/integration/asset-import.spec.js`
- `npm run test:unit -- tests/unit/ipc-handlers-security.spec.js`
- 结果：全部通过。

2. 全量回归
- `npm run test:all`
- 结果：
  - Unit: 6 passed, 0 failed
  - Integration: 10 passed, 0 failed
  - E2E: 1 passed, 0 failed

## 结论

- 本阶段未发现未修复的 Critical/Important 安全问题。
- 可进入下一阶段（阶段 10：E2E 测试）。
