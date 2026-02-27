import { IPC_CHANNELS } from '../../electron/ipc/channels.js';

/**
 * IPC whitelist used by preload and renderer.
 * Keep every channel name in one place to avoid drift.
 */
export const IPC_CONTRACT = Object.freeze({ ...IPC_CHANNELS });
