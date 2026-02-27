import { createHash, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { createAssetRepository } from '../repositories/asset-repository.js';
import { AssetStatus } from '../../shared/types.js';

const SUPPORTED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export class DuplicateAssetError extends Error {
  constructor(message = 'Asset already exists') {
    super(message);
    this.name = 'DuplicateAssetError';
    this.code = 'DUPLICATE_ASSET';
  }
}

export class UnsupportedFileTypeError extends Error {
  constructor(message = 'Unsupported file type') {
    super(message);
    this.name = 'UnsupportedFileTypeError';
    this.code = 'UNSUPPORTED_FILE_TYPE';
  }
}

export class InvalidImportPayloadError extends Error {
  constructor(message = 'Invalid import payload') {
    super(message);
    this.name = 'InvalidImportPayloadError';
    this.code = 'INVALID_IMPORT_PAYLOAD';
  }
}

export class AssetPayloadTooLargeError extends Error {
  constructor(message = 'Payload exceeds size limit') {
    super(message);
    this.name = 'AssetPayloadTooLargeError';
    this.code = 'PAYLOAD_TOO_LARGE';
  }
}

function resolveFileName(assetId, originalName) {
  const extension = extname(originalName || '').toLowerCase() || '.png';
  const safeExtension = extension.slice(0, 10);
  const name = basename(originalName || '', extension).trim();
  const safeName = name ? name.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 40) : 'asset';
  return `${safeName}_${assetId}${safeExtension}`;
}

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function resolveExtension(originalName) {
  return extname(originalName || '').toLowerCase() || '.png';
}

function isDuplicateShaConstraintError(error) {
  const message = String(error?.message ?? '');
  return message.includes('UNIQUE constraint failed: assets.sha256');
}

function removeIfExists(filePath) {
  if (existsSync(filePath)) {
    unlinkSync(filePath);
  }
}

function normalizeInputBuffer(input) {
  if (Buffer.isBuffer(input)) {
    return input;
  }
  if (input instanceof Uint8Array) {
    return Buffer.from(input);
  }
  throw new InvalidImportPayloadError('INVALID_IMPORT_PAYLOAD');
}

export function createAssetService({ dbPath, storageRoot, repository }) {
  const assetRepository = repository ?? createAssetRepository(dbPath);
  mkdirSync(storageRoot, { recursive: true });

  return {
    async importBuffer(input, originalName) {
      const binaryInput = normalizeInputBuffer(input);
      if (binaryInput.length > MAX_IMPORT_BYTES) {
        throw new AssetPayloadTooLargeError('PAYLOAD_TOO_LARGE');
      }

      const extension = resolveExtension(originalName);
      if (!SUPPORTED_IMAGE_EXTENSIONS.has(extension)) {
        throw new UnsupportedFileTypeError('UNSUPPORTED_FILE_TYPE');
      }

      const sha256 = createHash('sha256').update(binaryInput).digest('hex');
      const existing = assetRepository.findBySha256(sha256);
      if (existing) {
        throw new DuplicateAssetError('DUPLICATE_ASSET');
      }

      const id = randomUUID();
      const fileName = resolveFileName(id, originalName);
      const filePath = join(storageRoot, fileName);
      writeFileSync(filePath, binaryInput);

      try {
        return assetRepository.insert({
          id,
          sha256,
          originalName: originalName ?? fileName,
          filePath,
          discoveredAt: new Date().toISOString(),
          archivedDate: null,
          status: AssetStatus.PENDING
        });
      } catch (error) {
        removeIfExists(filePath);
        if (isDuplicateShaConstraintError(error)) {
          throw new DuplicateAssetError('DUPLICATE_ASSET');
        }
        throw error;
      }
    },

    archiveAsset(assetId, archivedDate = todayDate()) {
      return assetRepository.archiveAsset(assetId, archivedDate);
    },

    listAssets() {
      return assetRepository.listAll();
    },

    updateStatus(assetId, status) {
      return assetRepository.updateStatus(assetId, status);
    },

    close() {
      assetRepository.close();
    }
  };
}
