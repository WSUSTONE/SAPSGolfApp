/**
 * IndexedDB-based score caching for offline support
 * Stores scores locally and syncs when online
 */

const DB_NAME = 'saps_golf_scores';
const DB_VERSION = 1;
const STORE_NAME = 'pending_scores';

interface PendingScore {
  id: string; // session_match_id
  tournamentId: string;
  sessionMatchId: string;
  playerScores: any[];
  holeScores: any[];
  matchResult: any;
  savedAt: number;
  synced: boolean;
  syncAttempts: number;
  lastSyncError?: string;
}

let db: IDBDatabase | null = null;

/**
 * Initialize the IndexedDB database
 */
export async function initScoreCache(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (db) {
      resolve();
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('Failed to open score cache database:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      db = request.result;
      console.log('Score cache database initialized');
      resolve();
    };

    request.onupgradeneeded = (event) => {
      const database = (event.target as IDBOpenDBRequest).result;
      
      // Create object store for pending scores
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('synced', 'synced', { unique: false });
        store.createIndex('savedAt', 'savedAt', { unique: false });
        store.createIndex('tournamentId', 'tournamentId', { unique: false });
      }
    };
  });
}

/**
 * Save scores to local cache
 */
export async function cacheScores(data: Omit<PendingScore, 'id' | 'savedAt' | 'synced' | 'syncAttempts'>): Promise<void> {
  await initScoreCache();
  
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error('Database not initialized'));
      return;
    }

    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    const record: PendingScore = {
      ...data,
      id: data.sessionMatchId,
      savedAt: Date.now(),
      synced: false,
      syncAttempts: 0,
    };

    const request = store.put(record);

    request.onerror = () => {
      console.error('Failed to cache scores:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      console.log('Scores cached locally:', data.sessionMatchId);
      resolve();
    };
  });
}

/**
 * Get cached scores for a match
 */
export async function getCachedScores(sessionMatchId: string): Promise<PendingScore | null> {
  await initScoreCache();
  
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error('Database not initialized'));
      return;
    }

    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(sessionMatchId);

    request.onerror = () => {
      reject(request.error);
    };

    request.onsuccess = () => {
      resolve(request.result || null);
    };
  });
}

/**
 * Get all unsynced scores
 */
export async function getUnsyncedScores(): Promise<PendingScore[]> {
  await initScoreCache();
  
  return new Promise((resolve) => {
    if (!db) {
      resolve([]); // Return empty array if db not initialized
      return;
    }

    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onerror = () => {
      console.error('Error getting unsynced scores:', request.error);
      resolve([]); // Don't reject, just return empty
    };

    request.onsuccess = () => {
      // Filter for unsynced in JS since IndexedDB doesn't handle boolean keys well
      const all = request.result || [];
      const unsynced = all.filter((item: PendingScore) => !item.synced);
      resolve(unsynced);
    };
  });
}

/**
 * Mark scores as synced
 */
export async function markAsSynced(sessionMatchId: string): Promise<void> {
  await initScoreCache();
  
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error('Database not initialized'));
      return;
    }

    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const getRequest = store.get(sessionMatchId);

    getRequest.onsuccess = () => {
      const record = getRequest.result;
      if (record) {
        record.synced = true;
        const putRequest = store.put(record);
        putRequest.onsuccess = () => resolve();
        putRequest.onerror = () => reject(putRequest.error);
      } else {
        resolve();
      }
    };

    getRequest.onerror = () => {
      reject(getRequest.error);
    };
  });
}

/**
 * Mark sync attempt failed
 */
export async function markSyncFailed(sessionMatchId: string, error: string): Promise<void> {
  await initScoreCache();
  
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error('Database not initialized'));
      return;
    }

    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const getRequest = store.get(sessionMatchId);

    getRequest.onsuccess = () => {
      const record = getRequest.result;
      if (record) {
        record.syncAttempts += 1;
        record.lastSyncError = error;
        const putRequest = store.put(record);
        putRequest.onsuccess = () => resolve();
        putRequest.onerror = () => reject(putRequest.error);
      } else {
        resolve();
      }
    };

    getRequest.onerror = () => {
      reject(getRequest.error);
    };
  });
}

/**
 * Delete synced scores older than specified days
 */
export async function cleanupOldScores(daysOld: number = 7): Promise<number> {
  await initScoreCache();
  
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error('Database not initialized'));
      return;
    }

    const cutoff = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('savedAt');
    const request = index.openCursor(IDBKeyRange.upperBound(cutoff));

    let deleted = 0;

    request.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
      if (cursor) {
        const record = cursor.value as PendingScore;
        if (record.synced) {
          cursor.delete();
          deleted++;
        }
        cursor.continue();
      } else {
        resolve(deleted);
      }
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/**
 * Check if we're online
 */
export function isOnline(): boolean {
  return navigator.onLine;
}

/**
 * Listen for online/offline events
 */
export function onConnectivityChange(callback: (online: boolean) => void): () => void {
  const handleOnline = () => callback(true);
  const handleOffline = () => callback(false);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

/**
 * Get count of pending (unsynced) scores
 */
export async function getPendingCount(): Promise<number> {
  const unsynced = await getUnsyncedScores();
  return unsynced.length;
}
