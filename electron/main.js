import { createAssetHandlers } from './ipc/handlers/assets.js';
import { createAnalysisHandlers } from './ipc/handlers/analysis.js';

export function createMainRuntime({ assetService, analysisService, recoverOnStart }) {
  return {
    ready: true,
    bootstrap() {
      return typeof recoverOnStart === 'function' ? recoverOnStart() : 0;
    },
    handlers: {
      ...createAssetHandlers(assetService),
      ...createAnalysisHandlers(analysisService)
    }
  };
}
