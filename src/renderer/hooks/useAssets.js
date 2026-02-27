import { getAssetStatusView } from '../components/AssetCard.js';

export function buildAssetViewModels(assets) {
  return assets.map((asset) => ({
    ...asset,
    view: getAssetStatusView(asset)
  }));
}
