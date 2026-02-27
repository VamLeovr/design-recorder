# 设计素材记录器 V0.1 方案设计

## 1. 目标与范围
- 目标：在 V0.1 跑通“素材录入 -> AI 关键词提取 -> 日期归档回看”的最小可验证闭环。
- 范围：支持 `Cmd+V`、拖拽、文件选择三种录入；本地持久化；AI 分析状态流；失败重试；日期归档展示。
- 非目标：不做云同步、不做完整检索视图、不做评论与删除完整管理。

## 2. 方案对比与技术决策

### 2.1 候选方案
1. Electron + React + TypeScript + SQLite（推荐）
2. Tauri + React + TypeScript + SQLite
3. PWA + 浏览器本地存储

### 2.2 取舍结论
- 结论：采用 `Electron + React + TypeScript + SQLite`，稳定优先，避免后续改栈。
- 原因：
  - 桌面生态与能力成熟，剪贴板/文件系统/全局快捷键支持完整。
  - 调试与排障链路成熟，适合快速交付并长期维护。
  - 与 PRD 的本地优先、macOS 首发目标匹配度最高。
- 接受代价：包体与内存占用相对更高，后续通过性能优化缓解。

## 3. 系统架构

### 3.1 架构分层
```text
Electron Main Process
  - 生命周期/窗口管理
  - IPC 路由与权限边界
  - 文件系统访问
  - 全局快捷键与系统集成

React Renderer Process
  - 无限画布 UI、日期分区、时间线
  - 状态管理与交互控制
  - 通过 typed IPC 调用服务能力

Service Layer
  - AssetService (录入/去重/归档)
  - AnalyzeService (分析队列/重试/超时)
  - SearchService (关键词检索，V0.3 主用)
  - CommentService (评论 CRUD，V0.4 主用)

Persistence Layer
  - SQLite (素材/关键词/评论/任务元数据)
  - File Storage (原图文件)
```

### 3.2 模块边界
- Renderer 禁止直接访问文件系统与数据库，只允许经由 Main IPC。
- 去重、任务调度、状态迁移统一在 Service 层实现，避免 UI 逻辑分叉。
- AI 分析采用异步队列，不阻塞主交互线程。

## 4. 核心数据模型

### 4.1 数据表（V0.1）
```sql
assets(
  id TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL UNIQUE,
  original_name TEXT,
  file_path TEXT NOT NULL,
  width INTEGER,
  height INTEGER,
  discovered_at TEXT NOT NULL,
  archived_date TEXT NOT NULL,      -- YYYY-MM-DD
  status TEXT NOT NULL,             -- pending|analyzing|analyzed|failed
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

asset_keywords(
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  keyword TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

comments(
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

analyze_jobs(
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL,              -- queued|running|success|failed
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  started_at TEXT,
  finished_at TEXT
);
```

### 4.2 一致性约束
- 删除 `assets` 时级联删除 `asset_keywords/comments/analyze_jobs`。
- 文件写盘成功后才允许写入 DB；DB 失败时回滚并删除文件。
- 应用重启时将 `running` 任务重置为 `queued`。

## 5. 核心流程与状态流

### 5.1 录入与去重
1. 用户触发录入（粘贴/拖拽/上传）。
2. 计算 `sha256` 执行去重。
3. 去重命中则提示“该素材已存在”并终止。
4. 去重通过则写盘文件并写 `assets(status=pending)`。

### 5.2 归档
1. 录入后素材先展示在画布中心。
2. 用户点击空白区域时，设置 `archived_date` 并归入日期分区。

### 5.3 AI 分析
1. 创建 `analyze_jobs(state=queued)`。
2. Worker 拉取任务：`pending -> analyzing`。
3. 成功：写入 5+ 关键词，状态 `analyzed`。
4. 失败或超时（30s）：状态 `failed`，展示 `Retry`。
5. 用户点击 `Retry`：`retry_count + 1` 并重新入队。

## 6. 异常处理与可靠性

### 6.1 录入异常
- 剪贴板无图：提示并不入库。
- 不支持格式：提示并拒绝。
- 写盘失败：提示“保存失败，请检查存储空间”。

### 6.2 分析异常
- 分析超时：标记失败，允许手动重试。
- 服务错误：记录 `last_error`，保留可重试入口。
- V0.1 不上自动重试，避免复杂度外溢。

### 6.3 稳定性保障
- 启动恢复：重置卡住任务为 `queued`。
- 图片加载失败：显示占位图，不阻塞交互。
- 日志分层：Main/Renderer 分离记录，支持故障定位。

## 7. 测试策略与验收门禁

### 7.1 测试分层
1. 单元测试（Vitest）
- Asset/Analyze/Search/Comment 服务核心分支与状态迁移。

2. 集成测试（Main + DB + FS）
- 写盘与入库原子性、级联删除、启动恢复、IPC 合约。

3. E2E 冒烟（Playwright）
- 录入去重、失败重试、重启恢复、画布基础浏览。

### 7.2 V0.1 门禁
- 功能门禁：录入三入口可用；去重准确；分析失败可重试；日期归档可恢复。
- 质量门禁：关键服务覆盖率 >= 80%，关键集成链路全绿。
- 稳定性门禁：100 张素材导入无崩溃，重试流程状态一致。

## 8. 待确认项（阶段 4 继续收敛）
1. AI 分析服务供应商与模型选择。
2. SQLite ORM/Query 层具体选型。
3. 素材文件目录结构与备份策略。
4. 去重是否需要后续引入“近似图像”能力。

## 9. 下一步
- 进入阶段 4（writing-plans），将本设计拆解为可执行任务、里程碑与测试清单。
