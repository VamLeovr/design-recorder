import { CanvasView } from './components/CanvasView.js';

export function createApp(deps = {}) {
  const canvas = new CanvasView({
    assets: deps.assets ?? [],
    archiveAsset: deps.archiveAsset ?? (async () => null)
  });

  return {
    name: 'design-recorder-renderer',
    version: '0.1.0',
    canvas
  };
}
