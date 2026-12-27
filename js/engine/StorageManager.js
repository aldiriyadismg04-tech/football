/**
 * StorageManager.js
 * Sistem penyimpanan progres permainan menggunakan IndexedDB (dengan fallback LocalStorage).
 */
export class StorageManager {
  static DB_NAME = 'UFM_Database_v1';
  static DB_VERSION = 3;                       // v2: cache umur pemain, v3: cache skuad klub (Squad Sync)
  static STORE_NAME = 'career_saves';
  static CACHE_STORES = { player_cache: 'key', wiki_labels: 'qid', club_squads: 'key' };
  static db = null;

  static async init() {
    if (this.db) return this.db;
    return new Promise((resolve) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      const request = indexedDB.open(this.DB_NAME, this.DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this.STORE_NAME)) {
          db.createObjectStore(this.STORE_NAME, { keyPath: 'slotId' });
        }
        Object.entries(this.CACHE_STORES).forEach(([name, keyPath]) => {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
        });
      };
      request.onblocked = () => resolve(null);
      request.onsuccess = (e) => {
        this.db = e.target.result;
        resolve(this.db);
      };
      request.onerror = () => resolve(null);
    });
  }

  static async saveGame(slotId, savePayload) {
    await this.init();
    const record = {
      slotId,
      updatedAt: new Date().toISOString(),
      ...savePayload
    };

    if (!this.db) {
      localStorage.setItem(`UFM_SAVE_${slotId}`, JSON.stringify(record));
      return true;
    }

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(this.STORE_NAME, 'readwrite');
      tx.objectStore(this.STORE_NAME).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = (err) => reject(err);
    });
  }

  static async loadGame(slotId) {
    await this.init();
    if (!this.db) {
      const raw = localStorage.getItem(`UFM_SAVE_${slotId}`);
      return raw ? JSON.parse(raw) : null;
    }

    return new Promise((resolve) => {
      const tx = this.db.transaction(this.STORE_NAME, 'readonly');
      const req = tx.objectStore(this.STORE_NAME).get(slotId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  static async getAllSaves() {
    await this.init();
    if (!this.db) {
      const saves = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('UFM_SAVE_')) {
          saves.push(JSON.parse(localStorage.getItem(k)));
        }
      }
      return saves.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    }

    return new Promise((resolve) => {
      const tx = this.db.transaction(this.STORE_NAME, 'readonly');
      const req = tx.objectStore(this.STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        resolve(list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
      };
      req.onerror = () => resolve([]);
    });
  }

  static async deleteSave(slotId) {
    await this.init();
    if (!this.db) {
      localStorage.removeItem(`UFM_SAVE_${slotId}`);
      return true;
    }
    return new Promise((resolve) => {
      const tx = this.db.transaction(this.STORE_NAME, 'readwrite');
      tx.objectStore(this.STORE_NAME).delete(slotId);
      tx.oncomplete = () => resolve(true);
    });
  }

  /* ---------- Cache generik (data pemain Wikidata, label entitas) ---------- */
  static async cacheGetAll(store) {
    await this.init();
    if (!this.db) {
      try { return Object.values(JSON.parse(localStorage.getItem(`UFM_CACHE_${store}`) || '{}')); } catch (_) { return []; }
    }
    return new Promise((resolve) => {
      try {
        const req = this.db.transaction(store, 'readonly').objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (_) { resolve([]); }
    });
  }

  static async cachePut(store, record) {
    await this.init();
    if (!this.db) {
      try {
        const key = record[this.CACHE_STORES[store]];
        const all = JSON.parse(localStorage.getItem(`UFM_CACHE_${store}`) || '{}');
        all[key] = record;
        localStorage.setItem(`UFM_CACHE_${store}`, JSON.stringify(all));
        return true;
      } catch (_) { return false; }
    }
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(store, 'readwrite');
        tx.objectStore(store).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) { resolve(false); }
    });
  }
}
