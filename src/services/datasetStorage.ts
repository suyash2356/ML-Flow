export const BROWSER_DATASET_MAX_BYTES = 50 * 1024 * 1024; // 50 MB

export interface StorageEstimateInfo {
  supported: boolean;
  usageBytes?: number;
  quotaBytes?: number;
}

export interface DatasetStorageProvider {
  readonly mode: 'browser' | 'local_agent';
  isAvailable(): boolean;
  saveFile(key: string, file: Blob): Promise<void>;
  getFile(key: string): Promise<Blob | null>;
  deleteFile(key: string): Promise<void>;
  hasFile(key: string): Promise<boolean>;
  getStorageEstimate(): Promise<StorageEstimateInfo>;
}

/**
 * Future interface for datasets >= 50 MB managed by a local desktop/Jupyter agent.
 * Not implemented in browser-only mode.
 */
export interface LocalAgentDatasetProvider extends DatasetStorageProvider {
  readonly mode: 'local_agent';
  readonly agentEndpoint: string;
  checkAgentHealth(): Promise<boolean>;
}

const DB_NAME = 'mlflow_datasets_db';
const DB_VERSION = 1;
const STORE_NAME = 'dataset_blobs';

function openDatasetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export class BrowserDatasetProvider implements DatasetStorageProvider {
  readonly mode = 'browser' as const;

  isAvailable(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  async saveFile(key: string, file: Blob): Promise<void> {
    const db = await openDatasetDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(file, key);
      req.onsuccess = () => resolve();
      req.onerror = () => {
        const err = req.error;
        if (err && err.name === 'QuotaExceededError') {
          reject(new Error('Browser storage quota exceeded. Free up space or delete unused datasets.'));
        } else {
          reject(err ?? new Error('Failed to store dataset in IndexedDB.'));
        }
      };
      tx.oncomplete = () => db.close();
    });
  }

  async getFile(key: string): Promise<Blob | null> {
    if (!this.isAvailable()) return null;
    const db = await openDatasetDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read dataset from IndexedDB.'));
      tx.oncomplete = () => db.close();
    });
  }

  async deleteFile(key: string): Promise<void> {
    if (!this.isAvailable()) return;
    const db = await openDatasetDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to delete dataset from IndexedDB.'));
      tx.oncomplete = () => db.close();
    });
  }

  async hasFile(key: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const db = await openDatasetDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getKey(key);
      req.onsuccess = () => resolve(req.result !== undefined);
      req.onerror = () => resolve(false);
      tx.oncomplete = () => db.close();
    });
  }

  async getStorageEstimate(): Promise<StorageEstimateInfo> {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return { supported: false };
    }
    try {
      const est = await navigator.storage.estimate();
      return {
        supported: true,
        usageBytes: est.usage,
        quotaBytes: est.quota,
      };
    } catch {
      return { supported: false };
    }
  }
}

export const browserDatasetStorage = new BrowserDatasetProvider();
