function invalidPayload(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function validateRetryPayload(payload) {
  if (!payload || typeof payload !== 'object' || typeof payload.assetId !== 'string' || payload.assetId.trim().length === 0) {
    throw invalidPayload('INVALID_RETRY_PAYLOAD', 'Retry payload must include non-empty assetId');
  }
  return payload;
}

export function createAnalysisHandlers(analysisService) {
  return {
    retryAnalysis: (payload) => {
      const { assetId } = validateRetryPayload(payload);
      return analysisService.retryByAssetId(assetId);
    },
    runNextAnalysis: () => analysisService.runNext()
  };
}
