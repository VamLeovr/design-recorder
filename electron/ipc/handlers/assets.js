function invalidPayload(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function validateImportPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw invalidPayload('INVALID_IMPORT_PAYLOAD', 'Import payload must be an object');
  }
  const { buffer, originalName } = payload;
  const isBinary = Buffer.isBuffer(buffer) || buffer instanceof Uint8Array;
  if (!isBinary) {
    throw invalidPayload('INVALID_IMPORT_PAYLOAD', 'Import payload buffer must be binary');
  }
  if (typeof originalName !== 'string' || originalName.trim().length === 0) {
    throw invalidPayload('INVALID_IMPORT_PAYLOAD', 'Import payload originalName must be a non-empty string');
  }
  return { buffer, originalName };
}

function validateArchivePayload(payload) {
  if (!payload || typeof payload !== 'object' || typeof payload.assetId !== 'string' || payload.assetId.trim().length === 0) {
    throw invalidPayload('INVALID_ARCHIVE_PAYLOAD', 'Archive payload must include non-empty assetId');
  }
  return payload;
}

export function createAssetHandlers(assetService) {
  return {
    importAsset: async (payload) => {
      const { buffer, originalName } = validateImportPayload(payload);
      return assetService.importBuffer(buffer, originalName);
    },
    archiveAsset: (payload) => {
      const { assetId, archivedDate } = validateArchivePayload(payload);
      return assetService.archiveAsset(assetId, archivedDate);
    },
    listAssets: () => assetService.listAssets()
  };
}
