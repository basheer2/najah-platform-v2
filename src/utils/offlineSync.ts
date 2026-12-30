import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import type { OfflineQueueActionType, OfflineSyncQueueItem } from '../types';

const STORAGE_KEY = 'najah_offline_sync_queue_v1';
const IDB_NAME = 'najah_offline_db';
const IDB_STORE = 'sync_queue';
const QUEUE_EVENT = 'najah:offline-queue-changed';

type QueueListener = () => void;
const listeners = new Set<QueueListener>();

function emitQueueChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUEUE_EVENT));
  }
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // isolate listener errors
    }
  }
}

function readLocalFallback(): OfflineSyncQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(items: OfflineSyncQueueItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-250)));
  } catch {
    // ignore storage quota errors
  }
}

function openQueueDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getOfflineQueue(): Promise<OfflineSyncQueueItem[]> {
  const db = await openQueueDb();
  if (!db) return readLocalFallback();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as OfflineSyncQueueItem[]) : [];
        if (rows.length === 0) {
          resolve(readLocalFallback());
          return;
        }
        resolve(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      };
      req.onerror = () => resolve(readLocalFallback());
    } catch {
      resolve(readLocalFallback());
    }
  });
}

async function saveOfflineQueue(items: OfflineSyncQueueItem[]): Promise<void> {
  writeLocalFallback(items);
  const db = await openQueueDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      for (const item of items.slice(-250)) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function queueOfflineAction(input: {
  type: OfflineQueueActionType;
  endpoint: string;
  method?: 'POST' | 'PUT' | 'PATCH';
  payload: Record<string, unknown>;
  schoolName?: string;
}): Promise<OfflineSyncQueueItem> {
  const item: OfflineSyncQueueItem = {
    id: `oq-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    type: input.type,
    endpoint: input.endpoint,
    method: input.method || 'POST',
    payload: input.payload,
    schoolName: input.schoolName,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  const current = await getOfflineQueue();
  await saveOfflineQueue([...current, item]);
  emitQueueChange();
  return item;
}

export async function getPendingSyncCount(): Promise<number> {
  const items = await getOfflineQueue();
  return items.length;
}

export async function clearOfflineQueue(): Promise<void> {
  await saveOfflineQueue([]);
  emitQueueChange();
}

let flushInFlight = false;

/**
 * Replays queued attendance check-ins and grade entries against the server API.
 * Keeps failed items for retry on next online event.
 */
export async function flushOfflineQueue(token?: string | null): Promise<{
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
}> {
  if (flushInFlight) {
    const remaining = await getPendingSyncCount();
    return { syncedCount: 0, failedCount: 0, remainingCount: remaining };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const remaining = await getPendingSyncCount();
    return { syncedCount: 0, failedCount: 0, remainingCount: remaining };
  }

  flushInFlight = true;
  let syncedCount = 0;
  let failedCount = 0;
  const remaining: OfflineSyncQueueItem[] = [];

  try {
    const queue = await getOfflineQueue();
    if (queue.length === 0) {
      return { syncedCount: 0, failedCount: 0, remainingCount: 0 };
    }

    for (const item of queue) {
      try {
        await apiFetch(
          item.endpoint,
          {
            method: item.method,
            body: JSON.stringify(item.payload),
          },
          token || null,
          { silent: true }
        );
        syncedCount += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Sync failed';
        // Drop permanent 4xx validation errors after 1 attempt except 401/408/429
        const isAuthOrTransient =
          /401|408|429|5\d\d|fetch|network|offline|Failed to fetch/i.test(message);
        if (isAuthOrTransient || item.attempts < 2) {
          failedCount += 1;
          remaining.push({
            ...item,
            attempts: item.attempts + 1,
            lastError: message,
          });
        } else {
          failedCount += 1;
        }
      }
    }

    await saveOfflineQueue(remaining);
    emitQueueChange();
    return {
      syncedCount,
      failedCount,
      remainingCount: remaining.length,
    };
  } finally {
    flushInFlight = false;
  }
}

export function isProbablyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = err instanceof Error ? err.message : String(err || '');
  return /failed to fetch|networkerror|network request failed|load failed|offline|timeout/i.test(
    msg
  );
}

/**
 * React hook tracking browser online/offline state, pending local queue count,
 * and automatic cloud sync when connectivity returns.
 */
export function useOfflineSync(token?: string | null) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshCount = useCallback(async () => {
    const count = await getPendingSyncCount();
    setPendingCount(count);
  }, []);

  const syncNow = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await flushOfflineQueue(token);
      setPendingCount(res.remainingCount);
      if (res.syncedCount > 0) {
        setLastSyncedAt(new Date().toISOString());
      }
      return res;
    } finally {
      setSyncing(false);
    }
  }, [token, syncing]);

  useEffect(() => {
    void refreshCount();
    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleQueue = () => {
      void refreshCount();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(QUEUE_EVENT, handleQueue);
    listeners.add(handleQueue);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(QUEUE_EVENT, handleQueue);
      listeners.delete(handleQueue);
    };
  }, [refreshCount, syncNow]);

  return {
    isOnline,
    pendingCount,
    syncing,
    lastSyncedAt,
    syncNow,
    refreshCount,
  };
}
