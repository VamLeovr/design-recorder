# 发布检查清单（V0.1）

Date: 2026-02-27

## 代码与测试

- [ ] `npm run build` 通过
- [ ] `npm run test:all` 通过
- [ ] 安全扫描报告已更新
- [ ] E2E 报告已更新

## 质量门禁

- [ ] 去重逻辑可拦截重复素材（`DUPLICATE_ASSET`）
- [ ] 非图片类型被拒绝（`UNSUPPORTED_FILE_TYPE`）
- [ ] 超大 payload 被拒绝（`PAYLOAD_TOO_LARGE`）
- [ ] 分析超时与关键词不足都走失败状态
- [ ] Retry 可将失败任务回到 queued 并重新执行
- [ ] 启动恢复可重排 running 任务

## 文档

- [ ] `README.md` 已更新
- [ ] `docs/deploy/DEPLOYMENT.md` 已更新
- [ ] `docs/workflow-state.json` 阶段状态准确

## 部署准备（联网环境）

- [ ] Electron 生产配置（contextIsolation/sandbox）检查
- [ ] 打包脚本执行通过
- [ ] 安装包冒烟测试通过（导入/分析/归档）

## 发布后

- [ ] 记录版本号与发布时间
- [ ] 归档测试与审查报告
- [ ] 建立首周问题追踪列表
