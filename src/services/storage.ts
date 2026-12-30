import { PracticeSession, SongItem, StudioSettings } from '@/src/types/studio';

const DB_NAME = 'gospel_piano_studio_db';
const DB_VERSION = 1;
const STORE_SONGS = 'songs';
const STORE_PRACTICE = 'practice';
const STORE_META = 'meta';

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_SONGS)) {
          db.createObjectStore(STORE_SONGS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PRACTICE)) {
          db.createObjectStore(STORE_PRACTICE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadSongsFromDB(): Promise<SongItem[] | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SONGS, 'readonly');
      const store = tx.objectStore(STORE_SONGS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = req.result as SongItem[];
        resolve(rows && rows.length > 0 ? rows : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSongsToDB(songs: SongItem[]): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_SONGS, 'readwrite');
    const store = tx.objectStore(STORE_SONGS);
    store.clear();
    for (const song of songs) {
      // Avoid persisting transient blob URLs that expire across reloads
      const { audioObjectUrl: _omit, ...serializable } = song;
      store.put(serializable);
    }
  } catch {
    // Graceful no-op in restricted browser storage contexts
  }
}

export async function loadPracticeFromDB(): Promise<PracticeSession[] | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PRACTICE, 'readonly');
      const store = tx.objectStore(STORE_PRACTICE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = req.result as PracticeSession[];
        resolve(rows && rows.length > 0 ? rows : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePracticeToDB(sessions: PracticeSession[]): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_PRACTICE, 'readwrite');
    const store = tx.objectStore(STORE_PRACTICE);
    store.clear();
    for (const session of sessions) {
      store.put(session);
    }
  } catch {
    // Graceful no-op
  }
}

export async function loadSettingsFromDB(): Promise<StudioSettings | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const store = tx.objectStore(STORE_META);
      const req = store.get('settings');
      req.onsuccess = () => {
        resolve(req.result?.value ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSettingsToDB(settings: StudioSettings): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    store.put({ key: 'settings', value: settings });
  } catch {
    // Graceful no-op
  }
}

export async function saveMetaValue<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    store.put({ key, value });
  } catch {
    // Graceful no-op
  }
}

export async function loadMetaValue<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const store = tx.objectStore(STORE_META);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
