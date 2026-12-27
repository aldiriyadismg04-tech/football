/**
 * PlayerLife.js — Player Life System (hybrid, detail menengah).
 *
 * Dijalankan SEKALI setiap pergantian musim (GameEngine.startNewSeason), urutan:
 *   1 umur -> 2 menit bermain -> 3 performa -> 4 perkembangan (fokus latihan) -> 5 penurunan usia
 *   -> 6 cedera & pemulihan -> 7 pensiun -> 8 OVR -> 9 riwayat/statistik tersimpan.
 *
 * Pemain pengguna: detail penuh. Pemain nyata klub lain: versi ringkas, disimpan di `state.registry`
 * (agar perkembangan/pensiun mereka juga konsisten di transfer market & liga).
 * Potential bersifat tersembunyi; hanya terlihat sebagai perkiraan bila di-scout.
 */
import { PlayerData } from './PlayerData.js';
import { OnlineDataService } from '../database/OnlineDataService.js';
import {
  ATTRS, ATTR_LABEL, POS_WEIGHTS, DEFAULT_FOCUS, posKey, overallFromAttrs, buildAttributes, hash01
} from './PlayerAttributes.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

export class PlayerLife {
  static SCOUT_COST = 250000;
  static MAX_SQUAD = 30;                         // sama dengan GameEngine.MAX_SQUAD
  static FOCUS_LIST = ATTRS;

  /* ---------------- tabel kurva ---------------- */
  /** Perubahan OVR dasar per tahun menurut usia (sebelum menit/performa). GK menua ~2 tahun lebih lambat. */
  static baseDelta(age, pos) {
    if (!Number.isFinite(age)) return 0;
    const a = pos === 'GK' ? age - 2 : age;
    if (a <= 18) return 3.0;
    const table = { 19: 2.6, 20: 2.2, 21: 1.8, 22: 1.4, 23: 1.0, 24: 0.6, 25: 0.3, 26: 0.1, 27: 0, 28: 0,
      29: -0.3, 30: -0.7, 31: -1.1, 32: -1.5, 33: -2.0, 34: -2.5 };
    return table[a] ?? -3.0;
  }

  static attrCurve(attr, growing, pos) {
    const up = { pace: 1.1, physical: 1.0, finishing: 1.0, dribbling: 1.1, passing: 0.9, defending: 0.9 };
    const down = { pace: 1.7, physical: 1.3, finishing: 0.8, dribbling: 1.0, passing: 0.6, defending: 0.6 };
    const m = growing ? up[attr] : down[attr];
    return growing ? m : m * (pos === 'GK' ? 0.8 : 1);
  }

  /** Peluang pensiun per musim menurut usia (rancangan awal dari spesifikasi). */
  static retireChance(age) {
    if (!Number.isFinite(age)) return 0;
    if (age < 30) return 0;
    if (age <= 33) return 0.02 + 0.01 * (age - 30);          // 2% .. 5%
    if (age <= 36) return 0.08 + 0.035 * (age - 34);         // 8% .. 15%
    if (age <= 39) return 0.20 + 0.075 * (age - 37);         // 20% .. 35%
    return Math.min(0.70, 0.50 + 0.05 * (age - 40));         // 50% .. 70%
  }

  static retireModifier(p, share) {
    let m = 1;
    if (p.position === 'GK') m *= 0.7;                      // kiper bermain lebih lama
    if (p.overall >= 80) m *= 0.7; else if (p.overall < 65) m *= 1.3;
    if (share < 0.2) m *= 1.25; else if (share > 0.7) m *= 0.85;
    return m;
  }

  /* ---------------- latihan & scouting ---------------- */
  static setFocus(p, focus) {
    if (!ATTRS.includes(focus)) return false;
    p.trainingFocus = focus;
    return true;
  }

  static stars(potential) { return clamp(Math.round(((potential - 60) / 7) * 2) / 2, 0.5, 5); }

  /** Scout: perkiraan potential (±noise). Sekali per musim per pemain agar tidak bisa di-farm. */
  static scout(st, p) {
    if (p.scout && p.scout.season === st.season) return { ok: true, cached: true, scout: p.scout };
    if (st.budget < this.SCOUT_COST) return { ok: false, reason: 'Kas tidak cukup untuk scouting.' };
    st.budget -= this.SCOUT_COST;
    const sigma = p.age <= 23 ? 4.5 : 3;
    const est = clamp(Math.round(p.potential + gauss() * sigma), p.overall, 99);
    p.scout = { season: st.season, estimate: est, stars: this.stars(est) };
    return { ok: true, scout: p.scout, cost: this.SCOUT_COST };
  }

  /* ---------------- perkembangan satu pemain ---------------- */
  /**
   * @param ctx { share: 0..1 (menit bermain), perf: -1..1, recovering: bool }
   * @returns { before, after, delta }
   */
  static develop(p, ctx) {
    const pos = posKey(p.position);
    const before = p.overall;
    if (!p.attributes) p.attributes = buildAttributes(p.name, pos, p.overall);
    if (!p.trainingFocus) p.trainingFocus = DEFAULT_FOCUS[pos];

    const share = clamp(ctx.share ?? 0.5, 0, 1);
    const perf = clamp(ctx.perf ?? 0, -1, 1);
    let g = this.baseDelta(p.age, pos);
    if (g > 0) {
      const gap = clamp((p.potential - p.overall) / 8, 0.15, 1.3);            // makin dekat potential makin lambat
      g *= (0.7 + 0.6 * share) * (1 + 0.25 * perf) * gap;
      if (ctx.recovering) g *= 0.5;
    } else {
      if (share < 0.2) g *= 1.1;                                              // jarang main: menurun sedikit lebih cepat
      g *= (1 - 0.1 * perf);
      if (ctx.recovering) g -= 0.4;
    }

    const growing = g > 0;
    ATTRS.forEach(a => {
      let d = g * this.attrCurve(a, growing, pos) + gauss() * 0.55;
      if (a === p.trainingFocus) {
        if (growing || g === 0) d += (growing ? 0.9 : 0.4) * (0.5 + 0.5 * share);   // fokus latihan mempercepat
        else d *= 0.6;                                                              // ...atau memperlambat penurunan
      }
      p.attributes[a] = clamp(Math.round((p.attributes[a] + d) * 10) / 10, 25, 99);
    });

    // Potential tersembunyi membatasi puncak (toleransi +1).
    let ovr = overallFromAttrs(p.attributes, pos);
    let guard = 0;
    while (ovr > p.potential + 1 && guard++ < 12) {
      ATTRS.forEach(a => { p.attributes[a] = Math.max(25, Math.round((p.attributes[a] - 0.5) * 10) / 10); });
      ovr = overallFromAttrs(p.attributes, pos);
    }
    ovr = clamp(ovr, before - 7, before + 6);
    p.overall = clamp(ovr, 30, 99);

    // Potential ikut bergerak: bakat muda yang tampil bagus naik sedikit; pemain 30+ potential = OVR.
    if (p.age >= 30) p.potential = p.overall;
    else {
      if (p.overall > p.potential) p.potential = p.overall;
      if (p.age <= 23 && perf > 0.5 && share > 0.6 && Math.random() < 0.35) p.potential = Math.min(97, p.potential + 1 + Math.round(Math.random()));
    }
    return { before, after: p.overall, delta: p.overall - before };
  }

  /** Cedera musiman (ringkas). Cedera berat membuat perkembangan musim berikutnya terhambat. */
  static rollInjury(p, share) {
    const chance = 0.16 + 0.12 * share + (p.age >= 31 ? 0.05 : 0);
    if (Math.random() > chance) { p.recovering = false; return null; }
    const major = Math.random() < (p.age >= 31 ? 0.24 : 0.16);
    const weeks = major ? 12 + Math.floor(Math.random() * 19) : 2 + Math.floor(Math.random() * 7);
    p.injuryHistory = [...(p.injuryHistory || []), { weeks, major }].slice(-10);
    p.recovering = major;                                                  // dibawa ke musim berikut (sekali)
    return { weeks, major };
  }

  static performance(p, row, matches, success, pos) {
    const apps = row?.appearances || 0;
    const expect = { F: 0.55, M: 0.3, FB: 0.15, CB: 0.08, GK: 0.02 }[posKey(pos)];
    const contrib = apps ? ((row.goals || 0) + (row.assists || 0)) / apps : 0;
    const ratio = clamp(contrib / expect - 1, -1, 1) * (apps >= 8 ? 1 : 0.3);
    const attackWeight = { F: 0.7, M: 0.5, FB: 0.35, CB: 0.2, GK: 0.1 }[posKey(pos)];
    return clamp(attackWeight * ratio + (1 - attackWeight) * (success - 0.5) * 2, -1, 1);
  }

  /* ---------------- pergantian musim ---------------- */
  static nextSeasonStart(st) {
    const y = parseInt(String(st.season).split('/')[0], 10) || 2026;
    return new Date(Date.UTC(y + 1, 7, 1));
  }

  static ageForNextSeason(p, nextStart) {
    if (p.ageVerified && p.dateOfBirth) return PlayerData.ageOnDate(p.dateOfBirth, nextStart);
    return Number.isFinite(p.age) ? p.age + 1 : null;
  }

  static ensureRegistry(st) {
    if (!st.registry) st.registry = { players: {}, retired: {}, regens: {} };
    st.registry.players ||= {}; st.registry.retired ||= {}; st.registry.regens ||= {};
    return st.registry;
  }

  static snapshot(p) {
    return JSON.parse(JSON.stringify({
      overall: p.overall, potential: p.potential, attributes: p.attributes, trainingFocus: p.trainingFocus,
      age: p.age, dateOfBirth: p.dateOfBirth, ageSource: p.ageSource, ageVerified: p.ageVerified,
      externalPlayerId: p.externalPlayerId, lastAgeSync: p.lastAgeSync
    }));
  }

  /**
   * Jalankan seluruh proses akhir musim. Mengubah st (squad, registry, retiredPlayers, lifeReport).
   * @returns laporan { season, growth[], decline[], retired[], academy[], injuries[], league:{retired,regens} }
   */
  static processSeasonEnd(st) {
    const reg = this.ensureRegistry(st);
    const nextStart = this.nextSeasonStart(st);
    const seasonLabel = st.season;
    const report = { season: seasonLabel, growth: [], decline: [], retired: [], academy: [], injuries: [], league: { retired: 0, regens: 0 } };
    st.retiredPlayers ||= [];

    const results = st.results || [];
    const maxMinutes = Math.max(1, results.length * 90);
    const n = Math.max(2, (st.standings || []).length);
    const rank = Math.max(1, (st.standings || []).findIndex(r => r.clubId === st.clubId) + 1);
    const success = st.mode === 'ARCADE' ? (st.eliminated ? 0.25 : 0.65) : clamp((n - rank) / (n - 1), 0, 1);
    const rows = new Map((st.playerStats || []).map(r => [r.playerId, r]));

    /* ---- pemain pengguna (detail penuh) ---- */
    const keep = [];
    (st.squad || []).forEach(p => {
      PlayerData.ensureFields(p);
      const row = rows.get(p.id);
      const share = clamp((p.seasonMinutes || 0) / maxMinutes, 0, 1);
      p.history = [...(p.history || []), {
        season: seasonLabel, club: st.clubName, age: p.age, overall: p.overall,
        apps: row?.appearances || 0, goals: row?.goals || 0, assists: row?.assists || 0, minutes: p.seasonMinutes || 0
      }].slice(-25);

      // 1) umur baru
      p.age = this.ageForNextSeason(p, nextStart);
      // 3) performa, 4-5) perkembangan/penurunan, 6) cedera
      const perf = this.performance(p, row, results.length, success, p.position);
      const recovering = !!p.recovering;
      const dev = this.develop(p, { share, perf, recovering });
      const inj = this.rollInjury(p, share);
      if (inj?.major) report.injuries.push({ name: p.name, weeks: inj.weeks });
      if (dev.delta >= 2) report.growth.push({ id: p.id, name: p.name, from: dev.before, to: dev.after, age: p.age, position: p.position });
      if (dev.delta <= -2) report.decline.push({ id: p.id, name: p.name, from: dev.before, to: dev.after, age: p.age, position: p.position });

      // 7) pensiun
      const chance = this.retireChance(p.age) * this.retireModifier(p, share);
      if (chance > 0 && Math.random() < chance) {
        st.retiredPlayers.push({
          id: p.id, name: p.name, position: p.position, age: p.age, overall: p.overall, season: seasonLabel,
          club: st.clubName, history: p.history, dateOfBirth: p.dateOfBirth, ageVerified: !!p.ageVerified
        });
        report.retired.push({ name: p.name, age: p.age, overall: p.overall, position: p.position });
        reg.retired[PlayerData.nameKey(p.name)] = { season: seasonLabel, club: st.clubName };
        if (st.captainId === p.id) st.captainId = null;
        return;
      }
      p.seasonMinutes = 0;
      if (!p.generated) reg.players[PlayerData.nameKey(p.name)] = this.snapshot(p);
      keep.push(p);
    });
    st.squad = keep;

    /* ---- pemain nyata klub lain (ringkas) ---- */
    const owned = new Set(keep.map(p => PlayerData.nameKey(p.name)));
    const lg = this.processLeagueRegistry(st, reg, nextStart, seasonLabel, owned);
    report.league = lg;

    /* ---- regenerasi: pemain akademi untuk klub pengguna ---- */
    report.academy = this.generateAcademy(st, report.retired.length, nextStart, seasonLabel);

    // harga & gaji mengikuti OVR baru (rumus yang sama dengan migrate)
    const scale = st.leagueId === 'IDN' ? 65000 : 550000;
    st.squad.forEach(p => {
      p.marketValue = Math.round(Math.pow((p.overall || 60) / 52, 7) * scale);
      p.wage = Math.max(p.academy ? 2500 : 5000, Math.round(p.marketValue / 240));
    });

    report.growth.sort((a, b) => (b.to - b.from) - (a.to - a.from));
    report.decline.sort((a, b) => (a.to - a.from) - (b.to - b.from));
    st.lifeReport = report;
    st.lifeHistory = [...(st.lifeHistory || []), { season: seasonLabel, growth: report.growth.length, decline: report.decline.length, retired: report.retired.length, academy: report.academy.length }].slice(-30);
    return report;
  }

  /** Versi ringkas untuk semua pemain nyata di daftar skuad terverifikasi + regen klub lain. */
  static processLeagueRegistry(st, reg, nextStart, seasonLabel, owned) {
    let retired = 0, regens = 0;
    // 1) regen yang SUDAH ada tumbuh dulu (agar regen baru tidak ikut tumbuh di musim yang sama)
    for (const [clubKey, arr] of Object.entries(reg.regens)) {
      arr.forEach(r => {
        r.age = (r.age || 17) + 1;
        const tmp = { ...r, generated: true };
        this.develop(tmp, { share: 0.5, perf: 0, recovering: false });
        Object.assign(r, { overall: tmp.overall, potential: tmp.potential, attributes: tmp.attributes, age: tmp.age });
      });
      reg.regens[clubKey] = arr.filter(r => !(this.retireChance(r.age) > 0 && Math.random() < this.retireChance(r.age) * 0.8));
    }
    // 2) pemain nyata klub lain
    for (const { key: clubKey, list, meta } of OnlineDataService.allRealLists()) {
      const squad = OnlineDataService.verifiedSquadFor(clubKey, list, `LIFE_${clubKey}`, { includeRegens: false, meta: meta || {} });
      const topIds = new Set([...squad].sort((a, b) => b.overall - a.overall).slice(0, 14).map(p => p.id));
      squad.forEach(p => {
        const k = PlayerData.nameKey(p.name);
        if (reg.retired[k] || owned.has(k)) return;    // pensiun / milik pengguna (diproses detail)
        p.age = this.ageForNextSeason(p, nextStart);
        const share = topIds.has(p.id) ? 0.75 : 0.25;
        this.develop(p, { share, perf: (Math.random() - 0.5) * 0.6, recovering: false });
        const chance = this.retireChance(p.age) * this.retireModifier(p, share);
        if (chance > 0 && Math.random() < chance) {
          reg.retired[k] = { season: seasonLabel, club: clubKey };
          retired++;
          (reg.regens[clubKey] ||= []).push(this.makeProspect(st, clubKey, nextStart, `${clubKey.replace(/\s+/g, '')}_${seasonLabel.replace('/', '-')}_${retired}`));
          regens++;
          return;
        }
        reg.players[k] = this.snapshot(p);
      });
    }
    return { retired, regens };
  }

  /* ---------------- akademi ---------------- */
  static CLUB_LEAGUE_HINT = {
    'real madrid': 'ESP', 'fc barcelona': 'ESP', 'bayern munich': 'GER', 'borussia dortmund': 'GER',
    'inter milan': 'ITA', 'paris saint-germain': 'FRA', 'persib bandung': 'IDN', 'persija jakarta': 'IDN'
  };

  static pickProspectName(poolId, taken) {
    const pool = OnlineDataService.NAME_POOLS[poolId] || OnlineDataService.NAME_POOLS.ENG;
    for (let t = 0; t < 40; t++) {
      const name = `${pool.first[Math.floor(Math.random() * pool.first.length)]} ${pool.last[Math.floor(Math.random() * pool.last.length)]}`;
      const k = PlayerData.nameKey(name);
      if (!taken.has(k)) { taken.add(k); return { name, nat: pool.nat }; }
    }
    return { name: `Prospect ${Math.floor(Math.random() * 9999)}`, nat: pool.nat };
  }

  static randomDob(age, nextStart) {
    const y = nextStart.getUTCFullYear() - age - (Math.random() < 0.5 ? 0 : 1);
    const m = 1 + Math.floor(Math.random() * 12), d = 1 + Math.floor(Math.random() * 28);
    const dob = `${y}-${PlayerData.pad(m)}-${PlayerData.pad(d)}`;
    return { dob, age: PlayerData.ageOnDate(dob, nextStart) };
  }

  /** Prospek akademi klub lain (ringkas, tersimpan di registry.regens). */
  static makeProspect(st, clubKey, nextStart, idSeed) {
    const taken = new Set(Object.keys(st.registry?.players || {}));
    const poolId = this.CLUB_LEAGUE_HINT[clubKey] || OnlineDataService.syncedSquads[clubKey]?.leagueId || 'ENG';
    const { name } = this.pickProspectName(poolId, taken);
    const positions = ['GK', 'CB', 'CB', 'FB', 'M', 'M', 'F', 'F'];
    const position = positions[Math.floor(Math.random() * positions.length)];
    const overall = 50 + Math.floor(Math.random() * 12);
    const { dob, age } = this.randomDob(16 + Math.floor(Math.random() * 3), nextStart);
    return {
      id: `REGEN_${idSeed}`, name, position, overall, potential: clamp(70 + Math.floor(Math.random() * 20), overall, 95),
      age, dateOfBirth: dob, ageSource: 'academy', ageVerified: true, attributes: buildAttributes(name, position, overall),
      generated: true
    };
  }

  /** Pemain akademi klub pengguna: umur, OVR, atribut & potential tersembunyi. */
  static generateAcademy(st, retiredCount, nextStart, seasonLabel) {
    const out = [];
    const room = Math.max(0, this.MAX_SQUAD - st.squad.length);
    const want = clamp(2 + retiredCount, 2, 5);
    const count = Math.min(want, room);
    if (count <= 0) return out;
    const club = (st.clubs || []).find(c => c.id === st.clubId) || {};
    const rep = club.reputation || 75;
    const repScale = clamp((rep - 60) / 30, 0, 1);
    const taken = new Set([...st.squad.map(p => PlayerData.nameKey(p.name)), ...Object.keys(st.registry?.players || {})]);
    const gkCount = st.squad.filter(p => p.position === 'GK').length;
    for (let i = 0; i < count; i++) {
      let position;
      if (gkCount + out.filter(x => x.position === 'GK').length < 3 && i === 0) position = 'GK';
      else {
        const r = Math.random();
        position = r < 0.10 ? 'GK' : r < 0.30 ? 'CB' : r < 0.45 ? 'FB' : r < 0.75 ? 'M' : 'F';
      }
      const { name, nat } = this.pickProspectName(st.leagueId || 'ENG', taken);
      const overall = clamp(Math.round(46 + Math.random() * 8 + repScale * 6), 44, 64);
      const wonder = Math.random() < 0.08 ? 8 : 0;
      const potential = clamp(Math.round(68 + Math.random() * 18 + repScale * 5 + wonder), overall + 4, 95);
      const { dob, age } = this.randomDob(16 + Math.floor(Math.random() * 3), nextStart);
      const base = OnlineDataService.buildPlayerObj(name, position, overall, Math.random() < 0.25 ? 'LF' : 'RF', st.clubId, 900 + i);
      const p = {
        ...base, id: `ACA_${seasonLabel.replace('/', '-')}_${i}_${name.replace(/\s+/g, '')}`,
        potential, age, dateOfBirth: dob, ageSource: 'academy', ageVerified: true,
        generated: true, academy: true, nationality: nat, isStarter: false, resting: false, unplayedStreak: 0,
        attributes: buildAttributes(name, position, overall), trainingFocus: DEFAULT_FOCUS[posKey(position)],
        history: []
      };
      st.squad.push(p);
      out.push({ id: p.id, name, position, overall, age, wonderkid: wonder > 0 });
    }
    return out;
  }

  /** Ringkasan teks untuk satu pemain (dipakai UI). */
  static focusLabel(p) { return ATTR_LABEL[p?.trainingFocus] || '—'; }
}
