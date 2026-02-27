# 设计素材记录器（Design Recorder）V0.1

本仓库是「设计素材记录器」V0.1 的离线可运行核心实现，覆盖以下主流程：

1. 导入素材（图片二进制）
2. 去重（`sha256`）
3. 本地持久化（SQLite + 文件存储）
4. AI 分析状态流（排队/分析中/失败/成功）
5. 失败重试与启动恢复
6. 日期归档与基础检索展示模型

## 技术与约束

- 运行时：Node.js 24+
- 测试：Node 内置 `node:test`
- 数据层：`node:sqlite`（当前为 experimental）
- 构建检查：`node --check` 语法级校验

说明：当前环境无法访问 npm registry，因此项目使用离线可执行方案完成核心能力验证；Electron/React 的完整运行时打包在可联网环境补齐。

## 目录结构

```text
electron/      IPC handlers 与主进程桥接
scripts/       构建检查脚本
src/main/      数据层与服务层
src/renderer/  渲染层交互与视图模型
tests/         unit/integration/e2e 测试
docs/          阶段产出文档与报告
```

## 常用命令

```bash
npm run build
npm run demo
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:all
```

## 快速体验画布

1. 启动体验服务：
```bash
npm run demo
```
2. 浏览器打开：
```text
http://localhost:4173
```
3. 体验点：
- 点击“上传图片”导入素材
- 直接拖拽图片到画布
- `Cmd/Ctrl+V` 粘贴剪贴板图片
- 拖拽画布空白区域平移无限画布
- 鼠标滚轮或顶部 `+ / - / 100%` 进行缩放
- 拖动左侧流线时间线手柄（或点击节点）按日期吸附跳转
- 点击素材卡片进入聚焦模式：中间放大图 + 图片上悬浮标签 + 右侧独立评论区
- 分析失败时点击 `Retry`

4. 分析模式说明：
- `本地词池模式`：使用内置关键词池（`const pools`）做离线标签生成，用于无模型环境演示。
- `云端 API 模式`：支持多个已验证配置并可切换。点击顶部 `API 设置`：
  - Provider 选择：`Anthropic` 或 `OpenAI-compatible`
  - 最少填写：`API Key`、`Model`、`Request URL`
  - 先 `测试连接`，通过后才能 `保存配置`
  - 配置保存后会进入“当前配置”下拉，可随时切换

## 当前状态（截至 2026-02-27）

- 阶段 1-10 已完成（需求、规划、设计、实现、测试、审查、构建、安全、E2E）。
- 关键流程测试全部通过：
  - Unit: 12 passed
  - Integration: 10 passed
  - E2E: 3 passed

## 文档索引

- PRD: `docs/prd/PRD-001.md`
- 版本规划: `docs/设计素材记录器-版本规划.md`
- 方案设计: `docs/plans/2026-02-27-design-recorder-v0.1-design.md`
- 实现计划: `docs/plans/2026-02-27-design-recorder-v0.1-plan.md`
- 测试验证: `docs/testing/2026-02-27-stage6-test-validation.md`
- 代码审查: `docs/reviews/2026-02-27-stage7-code-review.md`
- 安全扫描: `docs/security/2026-02-27-stage9-security-scan.md`
- E2E 报告: `docs/e2e/2026-02-27-stage10-e2e-report.md`
- 工作流状态: `docs/workflow-state.json`

## 下一步（建议）

1. 在可联网环境安装完整依赖（Electron/React/Vite/Playwright GUI）。
2. 将 `node:sqlite` 迁移到稳定驱动并补迁移测试。
3. 增加图片 magic-byte 校验与生产安全配置（contextIsolation/sandbox）。
