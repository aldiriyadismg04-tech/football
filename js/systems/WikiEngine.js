/**
 * WikiEngine.js — UFM Wiki Engine
 * Mencari identitas & tanggal lahir pemain dari Wikidata (endpoint publik, tanpa API key).
 *
 *  - Antrean bertahap (1 request berjalan) + jeda antar request + backoff saat 429 / koneksi gagal.
 *  - Pencegahan pencarian ganda (satu lookup per nama pemain, prioritas bisa dinaikkan).
 *  - Pencocokan identitas BERLAPIS (nama, klub, keunikan, tahun lahir di deskripsi) — bukan hasil pertama.
 *  - Tidak pernah membuat tanggal lahir palsu: bila tidak pasti -> status 'ambiguous' / 'notfound'.
 *
 * Modul ini TIDAK menyentuh state game. Hasil disimpan/dipakai oleh PlayerData.js.
 * Data: Wikidata (CC0). Endpoint: https://www.wikidata.org/w/api.php
 */
import { StorageManager } from '../engine/StorageManager.js';

export class WikiEngine {
  static API = 'https://www.wikidata.org/w/api.php';
  static GAP_MS = 220;                 // jeda minimum antar request
  static TIMEOUT_MS = 8000;
  static MAX_CANDIDATES = 3;
  static ACCEPT_SCORE = 7;
  static ACCEPT_MARGIN = 2;

  static queue = [];                   // { key, hints, priority, seq, resolvers: [] }
  static pending = new Map();          // key -> entry (menunggu / sedang diproses)
  static running = false;
  static seq = 0;
  static blockedUntil = 0;             // backoff 429
  static offlineUntil = 0;             // koneksi gagal beruntun
  static netFailures = 0;
  static labelCache = new Map();       // QID -> label (memori + IndexedDB)
  static labelsLoaded = false;
  static stats = { requests: 0, found: 0, notfound: 0, ambiguous: 0, error: 0 };
  static onIdle = null;

  /* ---------- util nama ---------- */
  static norm(s = '') {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  static normClub(s = '') {
    return this.norm(s).replace(/\b(fc|cf|afc|sc|ac|as|sl|rc|ogc|losc|cd|ud|sv|fk|bc|rcd|tsg|vfb|vfl|sco|ssc|us|f c|a f c|c f)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  static clubMatches(label, clubName) {
    const a = this.normClub(label), b = this.normClub(clubName);
    if (!a || !b) return false;
    if (a === b) return true;
    const short = a.length < b.length ? a : b, long = a.length < b.length ? b : a;
    return short.length >= 5 && long.includes(short);
  }

  /* ---------- HTTP ---------- */
  static get isOffline() { return Date.now() < this.offlineUntil; }

  static async fetchJSON(params) {
    if (Date.now() < this.blockedUntil) throw Object.assign(new Error('rate-limited'), { code: 'rate' });
    const url = `${this.API}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
    this.stats.requests++;
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.status === 429 || res.status === 503) {
        this.blockedUntil = Date.now() + 60000;
        throw Object.assign(new Error('rate-limited'), { code: 'rate' });
      }
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: 'http' });
      const data = await res.json();
      this.netFailures = 0;
      return data;
    } catch (err) {
      if (err.code !== 'rate' && err.code !== 'http') {
        this.netFailures++;
        if (this.netFailures >= 3) this.offlineUntil = Date.now() + 5 * 60 * 1000;   // anggap offline 5 menit
      }
      throw err;
    } finally { clearTimeout(timer); }
  }

  static sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  /* ---------- label klub (cache) ---------- */
  static async loadLabels() {
    if (this.labelsLoaded) return;
    this.labelsLoaded = true;
    try {
      (await StorageManager.cacheGetAll('wiki_labels')).forEach(r => this.labelCache.set(r.qid, r.label));
    } catch (_) {}
  }

  static async labelsFor(qids) {
    await this.loadLabels();
    const need = [...new Set(qids)].filter(q => q && !this.labelCache.has(q)).slice(0, 50);
    if (need.length) {
      await this.sleep(this.GAP_MS);
      const data = await this.fetchJSON({ action: 'wbgetentities', ids: need.join('|'), props: 'labels', languages: 'en' });
      need.forEach(q => {
        const label = data?.entities?.[q]?.labels?.en?.value || '';
        this.labelCache.set(q, label);
        StorageManager.cachePut('wiki_labels', { qid: q, label });
      });
    }
    return Object.fromEntries(qids.map(q => [q, this.labelCache.get(q) || '']));
  }

  /* ---------- parsing ---------- */
  static parseDob(claims) {
    const c = claims?.P569?.find(x => x.rank !== 'deprecated' && x.mainsnak?.datavalue);
    const v = c?.mainsnak?.datavalue?.value;
    if (!v?.time || (v.precision || 0) < 11) return null;               // wajib akurat sampai hari
    const m = /^\+?(\d{4})-(\d{2})-(\d{2})T/.exec(v.time);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1965 || y > 2012 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${m[1]}-${m[2]}-${m[3]}`;
  }

  static parseClubs(claims) {
    const rows = (claims?.P54 || []).filter(x => x.rank !== 'deprecated' && x.mainsnak?.datavalue?.value?.id);
    const list = rows.map(x => ({ qid: x.mainsnak.datavalue.value.id, current: !x.qualifiers?.P582 }));
    return list.slice(-14);                                             // klub terbaru saja
  }

  static isFootballerDescription(desc = '') {
    if (!/football|soccer/i.test(desc)) return false;
    if (/american|australian|gaelic|rugby|canadian|futsal|beach|women|female|manager|coach|referee|executive|chairman/i.test(desc)) return false;
    return true;
  }

  /* ---------- inti: cari 1 pemain ---------- */
  /**
   * @param {{name:string, clubName?:string}} hints
   * @returns {Promise<{status:'found'|'notfound'|'ambiguous'|'error', dob?:string, qid?:string, label?:string, score?:number}>}
   */
  static async resolveOne(hints) {
    const name = String(hints.name || '').trim();
    if (!name || name.length < 3) return { status: 'notfound' };
    const target = this.norm(name);
    const targetTokens = target.split(' ');

    const search = async (term) => {
      const d = await this.fetchJSON({ action: 'wbsearchentities', search: term, language: 'en', uselang: 'en', type: 'item', limit: 10 });
      return d?.search || [];
    };

    await this.sleep(this.GAP_MS);
    let hits = (await search(name)).filter(h => this.isFootballerDescription(h.description));
    if (!hits.length) {
      await this.sleep(this.GAP_MS);
      hits = (await search(`${name} footballer`)).filter(h => this.isFootballerDescription(h.description));
    }
    if (!hits.length) return { status: 'notfound' };

    // Tahap 1: nama (label/alias) harus cocok. Bukan hasil pertama begitu saja.
    const named = [];
    for (const h of hits) {
      const labelN = this.norm(h.label || h.display?.label?.value || '');
      const aliasN = [h.match?.text, ...(h.aliases || [])].filter(Boolean).map(a => this.norm(a));
      let nameScore = 0;
      if (labelN === target) nameScore = 4;
      else if (aliasN.includes(target)) nameScore = 3;
      else {
        const lt = labelN.split(' ');
        if (lt.length >= 2 && targetTokens.length >= 2 && lt[lt.length - 1] === targetTokens[targetTokens.length - 1]
          && lt[0][0] === targetTokens[0][0]) nameScore = 2;
      }
      if (nameScore > 0) named.push({ h, nameScore });
    }
    if (!named.length) return { status: 'notfound' };
    const strong = named.filter(n => n.nameScore >= 3);
    const unique = strong.length === 1 && named.length === 1;
    const shortlist = named.sort((a, b) => b.nameScore - a.nameScore).slice(0, this.MAX_CANDIDATES);

    // Tahap 2: tanggal lahir tiap kandidat (klaim kecil, 1 request/kandidat).
    const cands = [];
    for (const { h, nameScore } of shortlist) {
      await this.sleep(this.GAP_MS);
      const data = await this.fetchJSON({ action: 'wbgetclaims', entity: h.id, property: 'P569' });
      const dob = this.parseDob(data?.claims);
      if (!dob) continue;
      let score = nameScore + (unique ? 3 : 0);
      const born = /born\s+(\d{4})/i.exec(h.description || '');
      if (born) score += born[1] === dob.slice(0, 4) ? 1 : -4;           // tahun di deskripsi harus konsisten
      cands.push({ id: h.id, label: h.label, dob, score, clubScore: 0 });
    }
    if (!cands.length) return { status: 'notfound' };

    // Tahap 3: kalau belum meyakinkan, cocokkan klub (P54).
    const needClub = hints.clubName && (cands.length > 1 || Math.max(...cands.map(c => c.score)) < this.ACCEPT_SCORE);
    if (needClub) {
      for (const c of cands) {
        try {
          await this.sleep(this.GAP_MS);
          const data = await this.fetchJSON({ action: 'wbgetclaims', entity: c.id, property: 'P54' });
          const clubs = this.parseClubs(data?.claims);
          const labels = await this.labelsFor(clubs.map(x => x.qid));
          let best = 0;
          clubs.forEach(cl => {
            if (this.clubMatches(labels[cl.qid], hints.clubName)) best = Math.max(best, cl.current ? 4 : 2);
          });
          c.score += best;
        } catch (err) { if (err.code === 'rate' || this.isOffline) throw err; }
      }
    }

    cands.sort((a, b) => b.score - a.score);
    const best = cands[0], second = cands[1];
    if (best.score < this.ACCEPT_SCORE) return { status: 'ambiguous', score: best.score };
    if (second && best.score - second.score < this.ACCEPT_MARGIN) return { status: 'ambiguous', score: best.score };
    return { status: 'found', dob: best.dob, qid: best.id, label: best.label, score: best.score };
  }

  /* ---------- antrean ---------- */
  /**
   * Masukkan pencarian ke antrean. Pencarian untuk nama yang sama digabung (tidak ganda).
   * priority: 1 = liga aktif / klub pengguna, 2 = transfer market, 3 = lainnya.
   */
  static enqueue(key, hints, priority = 3) {
    const existing = this.pending.get(key);
    if (existing) {
      if (priority < existing.priority) { existing.priority = priority; this.sortQueue(); }
      return existing.promise;
    }
    const entry = { key, hints, priority, seq: this.seq++ };
    entry.promise = new Promise(resolve => { entry.resolve = resolve; });
    this.pending.set(key, entry);
    this.queue.push(entry);
    this.sortQueue();
    this.pump();
    return entry.promise;
  }

  static sortQueue() { this.queue.sort((a, b) => a.priority - b.priority || a.seq - b.seq); }

  static get size() { return this.queue.length + (this.running ? 1 : 0); }

  static async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        if (this.isOffline) {                       // fallback offline: kosongkan antrean dengan status error sementara
          const entry = this.queue.shift();
          this.pending.delete(entry.key);
          this.stats.error++;
          entry.resolve({ status: 'error' });
          continue;
        }
        if (Date.now() < this.blockedUntil) { await this.sleep(Math.min(5000, this.blockedUntil - Date.now())); continue; }
        const entry = this.queue.shift();
        let result;
        try { result = await this.resolveOne(entry.hints); }
        catch (_) { result = { status: 'error' }; }
        this.stats[result.status] = (this.stats[result.status] || 0) + 1;
        this.pending.delete(entry.key);
        entry.resolve(result);
        await this.sleep(this.GAP_MS);
      }
    } finally {
      this.running = false;
      if (typeof this.onIdle === 'function') { try { this.onIdle(); } catch (_) {} }
    }
  }
}
