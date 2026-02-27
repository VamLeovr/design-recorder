import { IPC_CONTRACT } from '../src/shared/ipc-contract.js';

/**
 * In production this file should use Electron contextBridge.
 * For offline tests we expose a contract factory only.
 */
export function createPreloadContract(invoke) {
  return {
    assetsImport: (payload) => invoke(IPC_CONTRACT.assetsImport, payload),
    assetsArchive: (payload) => invoke(IPC_CONTRACT.assetsArchive, payload),
    assetsList: () => invoke(IPC_CONTRACT.assetsList),
    analysisRetry: (payload) => invoke(IPC_CONTRACT.analysisRetry, payload)
  };
}
