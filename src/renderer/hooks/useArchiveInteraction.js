function defaultDate() {
  return new Date().toISOString().slice(0, 10);
}

export function createArchiveOnBlankClick({ getSelectedAssetId, archiveAsset, getArchivedDate = defaultDate }) {
  return async function onBlankClick() {
    const assetId = getSelectedAssetId();
    if (!assetId) return null;
    return archiveAsset({ assetId, archivedDate: getArchivedDate() });
  };
}
