/**
 * SquadSync.js — skuad ASLI musim 2026/27 untuk setiap klub, dari Wikidata (SPARQL publik).
 *
 *  - 1 query per klub: pemain yang masih tercatat di klub itu (P54 tanpa tanggal berakhir) + tanggal lahir (presisi hari).
 *  - Umur pemain = dari tanggal lahir asli (ageVerified) -> ikut dicache sebagai data verifikasi di PlayerData.
 *  - OVR TIDAK tersedia di Wikidata -> diestimasi dari reputasi klub + ketenaran pemain (jumlah sitelink Wikipedia).
 *  - Klub dengan skuad terverifikasi manual (VERIFIED_2026_SQUADS) tidak diganti; hanya diambil tanggal lahirnya.
 *  - Antrean 1 klub per waktu, cache IndexedDB (store club_squads), fallback offline = skuad lama/generator.
 *
 * Catatan kejujuran data: Wikidata adalah sumber komunitas; transfer terbaru bisa belum tercatat dan
 * pemain yang sudah pindah kadang belum punya tanggal akhir. Karena itu ada filter usia, kuota posisi,
 * dan syarat minimal pemain; bila tidak memenuhi, skuad TIDAK dipakai (kembali ke data lama).
 */
import { StorageManager } from '../engine/StorageManager.js';
import { OnlineDataService } from '../database/OnlineDataService.js';
import { PlayerData } from './PlayerData.js';
import { WikiEngine } from './WikiEngine.js';

export class SquadSync {
  static ENDPOINT = 'https://query.wikidata.org/sparql';
  static SEASON = '2026/2027';
  static GAP_MS = 1700;
  static TM_GAP_MS = 1600;
  static TIMEOUT_MS = 14000;
  static MIN_PLAYERS = 16;
  static MAX_PLAYERS = 25;
  static FAIL_TTL = 10 * 60 * 1000;
  static REFRESH_TTL = 6 * 3600 * 1000;

  static queue = [];
  static pending = new Map();
  static running = false;
  static ready = false;
  static stats = { synced: 0, harvested: 0, failed: 0, skipped: 0 };
  static onApplied = null;       // (club, mode) => void
  static onIdle = null;

  /* ---------- init: muat cache skuad ke memori OnlineDataService ---------- */
  static async init() {
    if (this.ready) return;
    this.ready = true;
    try {
      const rows = await StorageManager.cacheGetAll('club_squads');
      rows.forEach(r => {
        if (r.status === 'ok' && r.source === 'transfermarkt' && r.season === this.SEASON && Array.isArray(r.players)) this.register(r, false);
        this.records.set(r.key, r);
      });
    } catch (_) {}
  }
  static records = new Map();    // key -> record (ok / failed)

  static clubKey(name) { return PlayerData.nameKey(name); }

  /** Daftarkan skuad hasil sync ke OnlineDataService + cache umur (tanggal lahir asli). */
  static register(rec, prime = true) {
    OnlineDataService.syncedSquads[rec.key] = {
      name: rec.clubName, season: rec.season, leagueId: rec.leagueId || null,
      list: rec.players.map(p => [p.name, p.pos, p.ovr, p.foot || 'RF']),
      meta: Object.fromEntries(rec.players.map(p => [PlayerData.nameKey(p.name), {
        dob: p.dob, age: p.age, ageSource: p.ageSource, qid: p.qid, tmId: p.tmId, nat: p.nat
      }]))
    };
    rec.players.forEach(p => {
      if (!p.dob) return;
      if (rec.source === 'transfermarkt') PlayerData.primeFromApi(p.name, p.dob, p.tmId, prime);
      else PlayerData.primeFromWikidata(p.name, p.dob, p.qid, prime);
    });
  }

  static toIsoDob(value) {
    const raw = String(value || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = Date.parse(raw);
    if (!Number.isFinite(parsed)) return null;
    const date = new Date(parsed);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  static async fetchTransfermarktJson(url) {
    const wait = Math.max(0, this.TM_GAP_MS - (Date.now() - (this.lastTMRequest || 0)));
    if (wait) await WikiEngine.sleep(wait);
    this.lastTMRequest = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw Object.assign(new Error(`Transfermarkt API HTTP ${res.status}`), { code: 'tm-http' });
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  static lastTMRequest = 0;

  static async fetchTransfermarktSquad(club) {
    const data = await this.fetchTransfermarktJson(
      `${OnlineDataService.TM_API_BASE}/clubs/search/${encodeURIComponent(club.name)}`
    );
    const search = data?.results || [];
    const wanted = PlayerData.nameKey(club.name);
    const exact = search.find(item => PlayerData.nameKey(item.name || item.clubName || '') === wanted);
    const selected = exact || search[0];
    const tmClubId = selected?.id;
    if (!tmClubId) return null;

    const squadData = await this.fetchTransfermarktJson(
      `${OnlineDataService.TM_API_BASE}/clubs/${encodeURIComponent(tmClubId)}/players?season_id=2026`
    );
    const rawPlayers = Array.isArray(squadData?.players) ? squadData.players : [];
    const players = rawPlayers.filter(p => p?.name).map((p, index) => {
      const rawPosition = p.position?.name || p.position || '';
      const pos = rawPosition ? OnlineDataService.mapShortPos(rawPosition) : null;
      const dob = this.toIsoDob(p.dateOfBirth || p.dob);
      const providerAge = Number.parseInt(p.age, 10);
      const marketValueText = String(p.marketValue || '');
      const value = Number(marketValueText.replace(/[^\d.,]/g, '').replace(/,(?=\d{3})/g, '').replace(',', '.'));
      const overall = OnlineDataService.getKnownPlayerRating(p.name)
        || Math.max(54, Math.min(91, Math.round((club.reputation || 70) - 7 + ((index * 7) % 8))));
      return {
        tmId: p.id || null,
        name: p.name,
        pos,
        ovr: overall,
        foot: /left/i.test(String(p.foot || '')) ? 'LF' : 'RF',
        dob,
        age: Number.isFinite(providerAge) ? providerAge : null,
        ageSource: Number.isFinite(providerAge) ? 'transfermarkt' : (dob ? 'transfermarkt' : null),
        qid: null,
        nat: Array.isArray(p.nationality) ? p.nationality.join(', ') : (p.nationality || ''),
        marketValue: Number.isFinite(value) ? value : null
      };
    }).filter(p => p.name && p.pos);
    const hasGk = players.some(p => p.pos === 'GK');
    if (players.length < 11 || !hasGk) return null;
    return players.slice(0, 30);
  }

  /* ---------- pembantu parsing ---------- */
  static mapPosition(label = '') {
    const s = String(label).toLowerCase();
    if (/goalkeeper/.test(s)) return 'GK';
    if (/(left|right|wing|full)[- ]?back|wing-back|fullback/.test(s)) return 'FB';
    if (/defender|centre-back|center-back|sweeper|centre back/.test(s)) return 'CB';
    if (/midfield/.test(s)) return 'M';
    if (/forward|striker|winger|attacker|centre-forward|second striker/.test(s)) return 'F';
    return null;
  }

  static buildSparql(qid) {
    return `SELECT ?p ?pLabel ?dob ?posLabel ?citLabel ?links WHERE {
  ?p p:P54 ?s . ?s ps:P54 wd:${qid} .
  FILTER NOT EXISTS { ?s pq:P582 ?end }
  ?p wdt:P106 wd:Q937857 .
  ?p p:P569/psv:P569 ?dv . ?dv wikibase:timeValue ?dob ; wikibase:timePrecision ?prec . FILTER(?prec >= 11)
  ?p wikibase:sitelinks ?links .
  OPTIONAL { ?p wdt:P413 ?pos . }
  OPTIONAL { ?p wdt:P27 ?cit . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
} LIMIT 120`;
  }

  /** Gabungkan baris SPARQL (satu pemain bisa banyak baris posisi/kewarganegaraan). */
  static parseRows(json) {
    const byQid = new Map();
    for (const b of json?.results?.bindings || []) {
      const uri = b.p?.value || '';
      const qid = uri.split('/').pop();
      const name = b.pLabel?.value || '';
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((b.dob?.value || '').replace(/^\+/, ''));
      if (!qid || !/^Q\d+$/.test(qid) || !name || /^Q\d+$/.test(name) || !m) continue;
      let e = byQid.get(qid);
      if (!e) { e = { qid, name, dob: `${m[1]}-${m[2]}-${m[3]}`, links: Number(b.links?.value) || 0, positions: [], nat: '' }; byQid.set(qid, e); }
      const pos = this.mapPosition(b.posLabel?.value);
      if (pos && !e.positions.includes(pos)) e.positions.push(pos);
      if (!e.nat && b.citLabel?.value) e.nat = b.citLabel.value;
    }
    return [...byQid.values()];
  }

  /** Filter pemain aktif + kuota posisi + batas jumlah. */
  static selectSquad(rows, refDate = new Date(Date.UTC(2026, 7, 1))) {
    const active = rows.filter(r => {
      const age = PlayerData.ageOnDate(r.dob, refDate);
      return age != null && age >= 16 && age <= 40;
    });
    const posOf = (r) => r.positions[0] || null;
    const list = active.map(r => ({ ...r, pos: posOf(r) })).filter(r => r.pos)
      .sort((a, b) => b.links - a.links);
    const need = { GK: 2, CB: 3, FB: 3, M: 5, F: 3 };
    const picked = [];
    const used = new Set();
    for (const [pos, n] of Object.entries(need)) {
      list.filter(r => r.pos === pos).slice(0, n).forEach(r => { picked.push(r); used.add(r.qid); });
    }
    for (const r of list) {
      if (picked.length >= this.MAX_PLAYERS) break;
      if (!used.has(r.qid)) { picked.push(r); used.add(r.qid); }
    }
    return picked.sort((a, b) => b.links - a.links);
  }

  /** OVR estimasi: peringkat ketenaran di klub + reputasi klub + faktor usia. Rating bintang dikenal tetap dipakai. */
  static estimateOvr(sorted, rep, leagueId, refDate = new Date(Date.UTC(2026, 7, 1))) {
    const profile = OnlineDataService.LEAGUE_PROFILES[leagueId] || OnlineDataService.LEAGUE_PROFILES.ENG;
    const cap = Math.min(profile.first[0], leagueId === 'IDN' ? 79 : 91);
    return sorted.map((p, i) => {
      const age = PlayerData.ageOnDate(p.dob, refDate);
      const adj = age == null ? 0 : age <= 19 ? -4 : age <= 21 ? -2 : age >= 35 ? -3 : age >= 33 ? -1 : 0;
      const raw = Math.round(rep + 1 - i * 0.45 + adj);
      const known = OnlineDataService.getKnownPlayerRating(p.name);
      return known || Math.max(52, Math.min(cap, raw));
    });
  }

  /* ---------- HTTP ---------- */
  static async sparql(query) {
    if (WikiEngine.isOffline) throw Object.assign(new Error('offline'), { code: 'offline' });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
    try {
      const res = await fetch(`${this.ENDPOINT}?${new URLSearchParams({ query, format: 'json' })}`, { signal: ctrl.signal });
      if (res.status === 429) { WikiEngine.blockedUntil = Date.now() + 90000; throw Object.assign(new Error('rate'), { code: 'rate' }); }
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: 'http' });
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  /** Cari QID klub sepak bola dari nama (label harus cocok, deskripsi harus klub sepak bola). */
  static async clubQid(name) {
    const cached = this.records.get(`qid:${this.clubKey(name)}`);
    if (cached?.qid) return cached.qid;
    const data = await WikiEngine.fetchJSON({ action: 'wbsearchentities', search: name, language: 'en', uselang: 'en', type: 'item', limit: 8 });
    const hits = (data?.search || []).filter(h => /football club|soccer club|association football club|football team/i.test(h.description || '')
      && !/women|female|reserve|youth|under-\d|u\d\d|futsal|basketball|handball|rugby/i.test(`${h.label} ${h.description}`));
    const exact = hits.filter(h => WikiEngine.clubMatches(h.label, name) || WikiEngine.clubMatches(h.match?.text || '', name));
    const pick = exact.length === 1 ? exact[0] : (exact.length > 1 ? exact.find(h => WikiEngine.normClub(h.label) === WikiEngine.normClub(name)) : null);
    if (!pick) return null;
    const rec = { key: `qid:${this.clubKey(name)}`, qid: pick.id, status: 'qid', ts: Date.now() };
    this.records.set(rec.key, rec);
    StorageManager.cachePut('club_squads', rec);
    return pick.id;
  }

  /* ---------- sinkron 1 klub ---------- */
  /** @returns 'synced' | 'harvested' | 'failed' | 'skipped' */
  static async syncOne(club) {
    const key = this.clubKey(club.name);
    const prev = this.records.get(key);
    if (prev?.status === 'ok' && prev.source === 'transfermarkt' && Date.now() - prev.ts < this.REFRESH_TTL) { this.stats.skipped++; return 'skipped'; }
    if (prev?.status === 'failed' && Date.now() - prev.ts < this.FAIL_TTL) { this.stats.skipped++; return 'skipped'; }

    try {
      const livePlayers = await this.fetchTransfermarktSquad(club);
      if (livePlayers) {
        const rec = {
          key, status: 'ok', season: this.SEASON, source: 'transfermarkt',
          clubName: club.name, leagueId: club.leagueId || club.league || 'ENG',
          ts: Date.now(), players: livePlayers
        };
        this.register(rec);
        this.records.set(key, rec);
        StorageManager.cachePut('club_squads', rec);
        this.stats.synced++;
        return 'synced';
      }
    } catch (_) {}

    const staticEntry = OnlineDataService.getStaticList(club.name);
    try {
      const qid = await this.clubQid(club.name);
      if (!qid) throw Object.assign(new Error('club-not-found'), { code: 'nf' });
      await WikiEngine.sleep(300);
      const rows = this.parseRows(await this.sparql(this.buildSparql(qid)));

      if (staticEntry) {                                                // harvest: tanggal lahir untuk nama yang cocok persis
        let n = 0;
        const byName = new Map(rows.map(r => [PlayerData.nameKey(r.name), r]));
        staticEntry.list.forEach(([name]) => {
          const r = byName.get(PlayerData.nameKey(name));
          if (r && PlayerData.primeFromWikidata(name, r.dob, r.qid)) n++;
        });
        this.records.set(key, { key, status: 'ok-harvest', ts: Date.now(), n });
        StorageManager.cachePut('club_squads', { key, status: 'harvest', clubName: club.name, ts: Date.now(), n });
        this.stats.harvested++;
        return 'harvested';
      }

      const picked = this.selectSquad(rows);
      const hasGk = picked.some(p => p.pos === 'GK');
      if (picked.length < this.MIN_PLAYERS || !hasGk) throw Object.assign(new Error('insufficient'), { code: 'insufficient' });
      const ovrs = this.estimateOvr(picked, club.reputation || 75, club.leagueId || club.league || 'ENG');
      const rec = {
        key, status: 'ok', season: this.SEASON, clubName: club.name, leagueId: club.leagueId || club.league || 'ENG', qid, ts: Date.now(), ovrEstimated: true,
        players: picked.map((p, i) => ({ name: p.name, pos: p.pos, ovr: ovrs[i], foot: 'RF', dob: p.dob, qid: p.qid, nat: p.nat }))
      };
      this.register(rec);
      this.records.set(key, rec);
      StorageManager.cachePut('club_squads', rec);
      this.stats.synced++;
      return 'synced';
    } catch (err) {
      if (err.code === 'offline' || err.code === 'rate' || err.name === 'AbortError' || err instanceof TypeError) { this.stats.failed++; return 'failed-net'; }
      const rec = { key, status: 'failed', clubName: club.name, reason: err.code || err.message, ts: Date.now() };
      this.records.set(key, rec);
      StorageManager.cachePut('club_squads', rec);
      this.stats.failed++;
      return 'failed';
    }
  }

  /* ---------- antrean ---------- */
  static syncClubs(clubs, priority = 3) {
    let n = 0;
    (clubs || []).forEach((club, i) => {
      const key = this.clubKey(club.name);
      if (!key || this.pending.has(key)) return;
      const entry = { key, club, priority, seq: i };
      this.pending.set(key, entry);
      this.queue.push(entry);
      n++;
    });
    this.queue.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
    this.pump();
    return n;
  }

  /** Untuk klub pengguna saat career dimulai: tunggu sebentar (batas waktu) agar skuad asli langsung dipakai. */
  static async fetchNow(club, budgetMs = 12000) {
    const key = this.clubKey(club.name);
    if (OnlineDataService.syncedSquads[key]) return true;
    const task = this.syncOne(club);
    const res = await Promise.race([task, new Promise(r => setTimeout(() => r('timeout'), budgetMs))]);
    return res === 'synced' || !!OnlineDataService.syncedSquads[key];
  }

  static async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const entry = this.queue.shift();
        this.pending.delete(entry.key);
        const res = await this.syncOne(entry.club);
        if ((res === 'synced' || res === 'harvested') && typeof this.onApplied === 'function') {
          try { this.onApplied(entry.club, res); } catch (_) {}
        }
        if (res === 'failed-net' && WikiEngine.isOffline) { this.queue.length = 0; this.pending.clear(); break; }
        await WikiEngine.sleep(this.GAP_MS);
      }
    } finally {
      this.running = false;
      if (typeof this.onIdle === 'function') { try { this.onIdle(); } catch (_) {} }
    }
  }

  static get size() { return this.queue.length + (this.running ? 1 : 0); }
}
