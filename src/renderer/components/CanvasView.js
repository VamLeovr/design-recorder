import { createArchiveOnBlankClick } from '../hooks/useArchiveInteraction.js';
import { buildAssetViewModels } from '../hooks/useAssets.js';

export class CanvasView {
  constructor({ assets = [], archiveAsset }) {
    this.assets = assets;
    this.archiveAsset = archiveAsset;
    this.selectedAssetId = null;
    this.onBlankClick = createArchiveOnBlankClick({
      getSelectedAssetId: () => this.selectedAssetId,
      archiveAsset: this.archiveAsset
    });
  }

  selectAsset(assetId) {
    this.selectedAssetId = assetId;
  }

  listViewModels() {
    return buildAssetViewModels(this.assets);
  }

  async clickBlankArea() {
    return this.onBlankClick();
  }
}
