const STATUS_VIEW = {
  pending: { label: '待分析', showRetry: false },
  analyzing: { label: '分析中', showRetry: false },
  analyzed: { label: '已分析', showRetry: false },
  failed: { label: '分析失败', showRetry: true }
};

export function getAssetStatusView(asset) {
  return STATUS_VIEW[asset.status] ?? { label: '未知状态', showRetry: false };
}
