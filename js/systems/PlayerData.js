/**
 * PlayerData.js — Player Data Manager + Player Cache.
 *  - Menjaga field kehidupan pemain (umur, DOB, status verifikasi, id Wikidata).
 *  - Cache hasil pencarian Wikidata (memori + IndexedDB via StorageManager).
 *  - Menentukan siapa yang perlu dicari online (hanya pemain nyata, belum terverifikasi, belum ada di cache).
 *  - Umur dihitung dari KALENDER GAME (bukan tanggal perangkat).
 */
import { StorageManager } from '../engine/StorageManager.js';
import { WikiEngine } from './WikiEngine.js';
import { buildAttributes, DEFAULT_FOCUS, hash01, posKey } from './PlayerAttributes.js';

export class PlayerData {
  static cache = new Map();           // nameKey -> { key, status, dob, qid, label, ts }
  static state = null;                // state career aktif (di-bind oleh GameEngine)
  static getGameDate = () => new Date(Date.UTC(2026, 7, 1));
  static listeners = new Set();
  static ready = false;
  static NOTFOUND_TTL = 14 * 24 * 3600 * 1000;
  static ERROR_TTL = 20 * 60 * 1000;
  static sessionVerified = 0;

  /* ---------- util ---------- */
  static nameKey(name = '') {
    return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  static bindState(st) { this.state = st || null; }
  static get registry() { return this.state?.registry || null; }

  static async init() {
    if (this.ready) return;
    this.ready = true;
    try {
      const rows = await StorageManager.cacheGetAll('player_cache');
      rows.forEach(r => this.cache.set(r.key, r));
    } catch (_) {}
  }

  static onUpdate(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /* ---------- umur ---------- */
  static pad(n) { return String(n).padStart(2, '0'); }

  static ageOnDate(dob, date = this.getGameDate()) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || '');
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    let age = date.getUTCFullYear() - y;
    const before = (date.getUTCMonth() + 1 < mo) || (date.getUTCMonth() + 1 === mo && date.getUTCDate() < d);
    if (before) age--;
    return age;
  }

  /** Potential tersembunyi: bergantung usia & hash nama (deterministik). */
  static potentialFor(name, overall, age) {
    const u = hash01(this.nameKey(name), 43);
    let gap = 0;
    if (Number.isFinite(age)) {
      if (age <= 20) gap = 6 + Math.round(u * 10);
      else if (age <= 23) gap = 3 + Math.round(u * 8);
      else if (age <= 26) gap = 1 + Math.round(u * 4);
      else gap = Math.round(u * 1.5);
    }
    return Math.min(97, overall + gap);
  }

  /** Field kehidupan untuk objek pemain baru (tidak menimpa field yang sudah ada). */
  static createLifeFields({ name, position, overall, age = null, dateOfBirth = null, ageSource = null }) {
    const verifiedAge = dateOfBirth ? this.ageOnDate(dateOfBirth) : null;
    const realAge = Number.isFinite(age) ? age : verifiedAge;
    return {
      dateOfBirth, age: realAge, ageSource: ageSource || (dateOfBirth ? 'database' : null),
      ageVerified: Number.isFinite(realAge) && (!!dateOfBirth || !!ageSource),
      externalPlayerId: null, lastAgeSync: null,
      attributes: buildAttributes(name, position, overall),
      trainingFocus: DEFAULT_FOCUS[posKey(position)],
      seasonMinutes: 0, lifeV: 1
    };
  }

  /** Lengkapi field yang belum ada (kompatibel dengan save lama). Tidak menimpa data yang sudah ada. */
  static ensureFields(p) {
    if (!p) return p;
    const base = this.createLifeFields({
      name: p.name, position: p.position || 'M', overall: Number(p.overall) || 60,
      age: Number.isFinite(p.age) ? p.age : null
    });
    for (const [k, v] of Object.entries(base)) {
      if (p[k] === undefined || p[k] === null && (k === 'attributes' || k === 'trainingFocus')) p[k] = v;
    }
    if (p.dateOfBirth) {
      const realAge = this.ageOnDate(p.dateOfBirth);
      if (realAge != null) {
        p.age = realAge;
        p.ageVerified = true;
        if (!p.ageSource || p.ageSource === 'estimated') p.ageSource = 'database';
      }
    } else if (p.ageSource === 'transfermarkt' && Number.isFinite(p.age)) {
      p.ageVerified = true;
    } else if (!p.generated || !p.academy) {
      p.age = null;
      p.ageVerified = false;
      p.ageSource = null;
    }
    return p;
  }

  static ageLabel(p) {
    return p?.ageVerified && Number.isFinite(p.age) ? `${p.age}` : '—';
  }

  /** Terapkan record cache (Wikidata) ke satu objek pemain. */
  static applyRecord(p, rec) {
    if (!p || !rec || rec.status !== 'found' || !rec.dob) return false;
    if (p.ageVerified && p.dateOfBirth === rec.dob) return false;
    p.dateOfBirth = rec.dob;
    p.ageSource = rec.source || 'wikidata';
    p.ageVerified = true;
    p.externalPlayerId = rec.qid || p.externalPlayerId || null;
    p.lastAgeSync = new Date().toISOString().slice(0, 10);
    p.age = this.ageOnDate(rec.dob);
    return true;
  }

  /** Perbarui umur pemain terverifikasi menurut kalender game (bulan & tanggal lahir diperhatikan). */
  static syncAge(p) {
    if (!p?.ageVerified || !p.dateOfBirth) return false;
    const a = this.ageOnDate(p.dateOfBirth);
    if (a != null && a !== p.age) { p.age = a; return true; }
    return false;
  }

  static syncAges(list = []) { let n = 0; list.forEach(p => { if (this.syncAge(p)) n++; }); return n; }

  /** Ambil data lokal: registry (perkembangan antar-musim) lalu cache Wikidata. Hanya pemain nyata. */
  static hydrate(p) {
    if (!p || p.generated) return p;
    const k = this.nameKey(p.name);
    const reg = this.registry?.players?.[k];
    if (reg) {
      ['overall', 'potential', 'attributes', 'trainingFocus', 'age', 'dateOfBirth', 'ageSource', 'ageVerified',
        'externalPlayerId', 'lastAgeSync'].forEach(f => { if (reg[f] !== undefined) p[f] = JSON.parse(JSON.stringify(reg[f])); });
    }
    this.ensureFields(p);
    const rec = this.cache.get(k);
    if (rec?.status === 'found' && this.applyRecord(p, rec) && !reg) {
      p.potential = this.potentialFor(p.name, p.overall, p.age);      // potential tersembunyi mengikuti umur asli
    }
    this.syncAge(p);
    return p;
  }

  /* ---------- pencarian online ---------- */
  static hasFreshCache(k) {
    const r = this.cache.get(k);
    if (!r) return false;
    if (r.status === 'found') return true;
    const age = Date.now() - (r.ts || 0);
    return r.status === 'error' ? age < this.ERROR_TTL : age < this.NOTFOUND_TTL;
  }

  static needsLookup(p) {
    if (!p || p.generated || p.ageVerified) return false;
    const k = this.nameKey(p.name);
    if (k.length < 4) return false;
    return !this.hasFreshCache(k);
  }

  /**
   * Antrekan pencarian umur untuk pemain-pemain yang belum punya tanggal lahir terverifikasi.
   * Aman dipanggil berulang (cache + pencegahan ganda) — tidak ada request berulang saat render.
   */
  static request(players, priority = 3, clubOf = null) {
    const seen = new Set();
    let queued = 0;
    for (const p of players || []) {
      if (!this.needsLookup(p)) continue;
      const k = this.nameKey(p.name);
      if (seen.has(k)) continue;
      seen.add(k);
      const clubName = (clubOf ? clubOf(p) : null) || p.currentClubName || p.clubName || '';
      queued++;
      WikiEngine.enqueue(k, { name: p.name, clubName }, priority).then(res => this.handleResult(k, p.name, res));
    }
    return queued;
  }

  static handleResult(k, name, res) {
    const rec = { key: k, name, status: res.status, ts: Date.now() };
    if (res.status === 'found') {
      Object.assign(rec, { dob: res.dob, qid: res.qid, label: res.label, source: 'wikidata' });
      this.sessionVerified++;
    }
    this.cache.set(k, rec);
    if (res.status !== 'error') StorageManager.cachePut('player_cache', rec);   // error = sementara, tidak disimpan permanen
    this.listeners.forEach(fn => { try { fn(rec); } catch (_) {} });
  }

  /** Simpan hasil dari sumber lain (mis. TheSportsDB) ke cache dengan penanda sumbernya. */
  static primeFromApi(name, dob, externalPlayerId = null, persist = true) {
    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(dob || '')) return;
    const k = this.nameKey(name);
    const cur = this.cache.get(k);
    if (cur?.status === 'found' && cur.dob === dob && cur.qid === externalPlayerId) return;
    const rec = { key: k, name, status: 'found', dob, qid: externalPlayerId, source: 'transfermarkt', ts: Date.now() };
    this.cache.set(k, rec);
    if (persist) StorageManager.cachePut('player_cache', rec);
    this.listeners.forEach(fn => { try { fn(rec); } catch (_) {} });
  }

  /** Simpan tanggal lahir dari Wikidata (mis. hasil sinkron skuad). Return true bila data baru tersimpan. */
  static primeFromWikidata(name, dob, qid = null, persist = true) {
    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(dob || '')) return false;
    const k = this.nameKey(name);
    const cur = this.cache.get(k);
    if (cur?.status === 'found') return false;
    const rec = { key: k, name, status: 'found', dob, qid, source: 'wikidata', ts: Date.now() };
    this.cache.set(k, rec);
    if (persist) StorageManager.cachePut('player_cache', rec);
    this.listeners.forEach(fn => { try { fn(rec); } catch (_) {} });
    return true;
  }

  static get pendingCount() { return WikiEngine.size; }

  static summary(players = []) {
    const real = players.filter(p => !p.generated);
    const verified = real.filter(p => p.ageVerified).length;
    return { total: real.length, verified, unknown: real.length - verified };
  }
}
