/**
 * ImageService.js
 * Mengambil gambar ASLI dari internet (tidak ditanam di kode) dengan pencocokan nama yang ketat.
 *
 *  Logo klub   : TheSportsDB (liga sekaligus -> klub satuan) -> Wikipedia (hanya file bertipe logo)
 *  Foto pemain : Wikipedia (halaman bertipe footballer + nama belakang cocok) -> TheSportsDB (nama persis)
 *
 * Aturan "tidak ngaco": kalau tidak ada yang COCOK, tidak ada gambar yang dipakai —
 * elemen <img> tetap memakai placeholder (crest inisial / siluet), bukan gambar orang/klub lain.
 * Hasil disimpan di localStorage supaya tiap gambar hanya dicari sekali.
 */
import { OnlineDataService } from '../database/OnlineDataService.js';
import { CLUB_LOGOS, LEAGUE_LOGOS } from '../database/LogoManifest.js';

export class ImageService {
  static SPORTSDB = 'https://www.thesportsdb.com/api/v1/json/123';
  static WIKI = 'https://en.wikipedia.org/w/api.php';
  static LS_KEY = 'UFM_IMG_V4'; // reset cache badge rusak dari versi sebelumnya
  static MISS_TTL = 12 * 3600 * 1000;   // miss hanya disimpan 12 jam
  static BADGE_RETRY_DELAY = 5000;
  static badgeRetryAfter = new Map();

  static store = null;                      // { c: {club}, p: {player} }
  static pending = new Map();
  static leagueMap = new Map();             // key nama klub -> url badge (dari 1 request per liga)
  static leaguePromises = new Map();
  static chains = {};
  static blockedUntil = { sdb: 0 };

  /** Nama klub di game -> nama alternatif di TheSportsDB. */
  static CLUB_ALIASES = {
    'Brighton & Hove Albion': ['Brighton and Hove Albion', 'Brighton'],
    'Tottenham Hotspur': ['Tottenham', 'Spurs'],
    'Wolverhampton Wanderers': ['Wolves'],
    'Manchester United': ['Man United'], 'Manchester City': ['Man City'],
    'Newcastle United': ['Newcastle'], 'West Ham United': ['West Ham'],
    'FC Barcelona': ['Barcelona'], 'Atlético Madrid': ['Atletico Madrid', 'Ath Madrid'],
    'Athletic Bilbao': ['Athletic Club', 'Ath Bilbao'], 'Athletic Club': ['Athletic Bilbao', 'Ath Bilbao'],
    'Atlético de Madrid': ['Atlético Madrid', 'Atletico Madrid', 'Ath Madrid'],
    'RCD Espanyol': ['Espanyol Barcelona', 'Espanyol'], 'RC Deportivo': ['Deportivo La Coruña', 'Deportivo La Coruna'],
    'Racing Santander': ['Racing de Santander', 'Real Racing Club'],
    'Deportivo Alavés': ['Alaves', 'Deportivo Alaves'], 'Málaga CF': ['Malaga', 'Malaga CF'],
    'Levante UD': ['Levante'], 'Elche CF': ['Elche'], 'Villarreal CF': ['Villarreal'],
    'Sevilla FC': ['Sevilla'], 'Valencia CF': ['Valencia'], 'RC Celta': ['Celta Vigo', 'Celta'],
    'CA Osasuna': ['Osasuna'], 'Celta Vigo': ['Celta'],
    'Inter Milan': ['Inter', 'Internazionale'], 'AC Milan': ['Milan'], 'AS Roma': ['Roma'],
    'Bayern Munich': ['FC Bayern Munich', 'Bayern München'], 'RB Leipzig': ['Leipzig'],
    'Borussia Dortmund': ['Dortmund'], 'Bayer Leverkusen': ['Leverkusen'],
    'Borussia Mönchengladbach': ['Borussia Monchengladbach', "M'gladbach"],
    'Eintracht Frankfurt': ['Frankfurt'], 'VfB Stuttgart': ['Stuttgart'], 'Mainz 05': ['Mainz'],
    'Paris Saint-Germain': ['Paris SG', 'PSG', 'Paris Saint Germain'], 'AS Monaco': ['Monaco'],
    'Olympique Lyonnais': ['Lyon'], 'LOSC Lille': ['Lille'], 'Marseille': ['Olympique de Marseille'],
    'OGC Nice': ['Nice'], 'RC Lens': ['Lens'], 'Stade Rennais': ['Rennes'], 'Stade Brestois': ['Brest'],
    'Sporting CP': ['Sporting Lisbon', 'Sporting'], 'SL Benfica': ['Benfica'], 'FC Porto': ['Porto'],
    'SC Braga': ['Braga'], 'PSV Eindhoven': ['PSV'], 'AFC Ajax': ['Ajax'], 'AZ Alkmaar': ['AZ'],
    'Hellas Verona': ['Verona'], 'Rayo Vallecano': ['Rayo Vallecano'], 'Real Betis': ['Betis'],
    'Liverpool': ['Liverpool FC', 'Liverpool F.C.'],
    'Liverpool FC': ['Liverpool', 'Liverpool F.C.'],
    'Persib Bandung': ['Persib', 'Persib Bandung FC'],
    'Persija Jakarta': ['Persija', 'Persija Jakarta FC'],
    'Persebaya Surabaya': ['Persebaya'], 
    'Bhayangkara Presisi Lampung FC': ['Bhayangkara FC', 'Bhayangkara Presisi Lampung'],
    'Dewa United Banten FC': ['Dewa United', 'Dewa United Banten'],
    'Garudayaksa FC': ['Garudayaksa'], 'Isenmulang Kalteng FC': ['Isen Mulang Kalteng'],
    'Java United FC': ['Java United'], 'Persijap Jepara': ['Persijap'], 'PSIM Yogyakarta': ['PSIM'],
    'Adhyaksa Bekasi FC': ['Adhyaksa FC'],
    'Borneo FC Samarinda': ['Borneo Samarinda', 'Borneo FC', 'Pusamania Borneo'],
    'Bali United': ['Bali United FC'], 'PSM Makassar': ['PSM'], 'Arema FC': ['Arema', 'Arema Malang'],
    'Persis Solo': ['Persis', 'Persis Surakarta'], 'Dewa United': ['Dewa United Banten', 'Dewa United FC'],
    'PSIS Semarang': ['PSIS'], 'Madura United': ['Madura United FC'], 'Persik Kediri': ['Persik'],
    'Persita Tangerang': ['Persita'], 'Barito Putera': ['Barito Putera FC', 'Barito'],
    'PSS Sleman': ['PSS'], 'Semen Padang': ['Semen Padang FC'], 'PSBS Biak': ['PSBS', 'PSBS Biak Numfor'],
    'Malut United': ['Malut United FC'],
    'Chelsea': ['Chelsea FC'], 'Juventus': ['Juventus FC'], 'Napoli': ['SSC Napoli'],
    'Atalanta': ['Atalanta BC']
  };

  /** Judul artikel Wikipedia (EN) untuk klub yang namanya ambigu / beda dari nama game. */
  static DIRECT_CLUB_BADGES = {
    'realmadrid': 'https://upload.wikimedia.org/wikipedia/en/5/56/Real_Madrid_CF.svg',
    'liverpool': 'https://upload.wikimedia.org/wikipedia/en/0/0c/Liverpool_FC.svg'
  };

  static WIKI_TITLES = {
    'Real Madrid': ['Real Madrid CF'],
    'Liverpool': ['Liverpool F.C.', 'Liverpool FC'],
    'Liverpool FC': ['Liverpool F.C.', 'Liverpool'],
    'FC Barcelona': ['FC Barcelona'],
    'Atlético de Madrid': ['Atlético Madrid'],
    'Athletic Club': ['Athletic Club'],
    'Real Sociedad': ['Real Sociedad'],
    'Villarreal CF': ['Villarreal CF'],
    'Real Betis': ['Real Betis'],
    'Sevilla FC': ['Sevilla FC'],
    'Valencia CF': ['Valencia CF'],
    'RC Celta': ['RC Celta de Vigo'],
    'CA Osasuna': ['CA Osasuna'],
    'Getafe CF': ['Getafe CF'],
    'Rayo Vallecano': ['Rayo Vallecano'],
    'Deportivo Alavés': ['Deportivo Alavés'],
    'RCD Espanyol': ['RCD Espanyol'],
    'Elche CF': ['Elche CF'],
    'Levante UD': ['Levante UD'],
    'Málaga CF': ['Málaga CF'],
    'Racing Santander': ['Racing de Santander'],
    'RC Deportivo': ['Deportivo de La Coruña'],
    'Persib Bandung': ['Persib Bandung', 'Persib'],
    'Persija Jakarta': ['Persija Jakarta', 'Persija'],
    'Persebaya Surabaya': ['Persebaya Surabaya'], 'Borneo FC Samarinda': ['Borneo F.C.', 'Borneo FC Samarinda'],
    'Bali United': ['Bali United F.C.', 'Bali United'], 'PSM Makassar': ['PSM Makassar'],
    'Arema FC': ['Arema F.C.', 'Arema FC'], 'Persis Solo': ['Persis Solo'],
    'Dewa United': ['Dewa United F.C.', 'Dewa United Banten F.C.'], 'PSIS Semarang': ['PSIS Semarang'],
    'Madura United': ['Madura United F.C.'], 'Persik Kediri': ['Persik Kediri'],
    'Persita Tangerang': ['Persita Tangerang'], 'Barito Putera': ['Barito Putera'],
    'PSS Sleman': ['PSS Sleman'], 'Semen Padang': ['Semen Padang F.C.', 'Semen Padang'],
    'PSBS Biak': ['PSBS Biak'], 'Malut United': ['Malut United F.C.', 'Malut United']
  };

  /* ---------- util ---------- */
  static key(s = '') {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  static load() {
    if (this.store) return;
    try { this.store = JSON.parse(localStorage.getItem(this.LS_KEY) || 'null') || { c: {}, p: {} }; }
    catch (_) { this.store = { c: {}, p: {} }; }
  }

  static save() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => {
      try { localStorage.setItem(this.LS_KEY, JSON.stringify(this.store)); } catch (_) {}
    }, 600);
  }

  /** string = url | '' = sudah dicari & tidak ada | undefined = belum pernah dicari */
  static read(kind, k) {
    this.load();
    const e = this.store[kind][k];
    if (!e) return undefined;
    if (e.u) return e.u;
    return Date.now() - (e.t || 0) < this.MISS_TTL ? '' : undefined;
  }

  static write(kind, k, url) {
    this.load();
    this.store[kind][k] = url ? { u: url } : { u: '', t: Date.now() };
    this.save();
  }

  static invalidate(kind, k) {
    this.load();
    if (this.store?.[kind]) delete this.store[kind][k];
    this.save();
  }

  static primeClub(name, url) { if (name && url) this.write('c', this.key(name), url); }
  static primePlayer(name, url) { if (name && url && /^https?:/.test(url)) this.write('p', this.key(name), url); }

  static async fetchJSON(url, ms = 7000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return await res.json();
    } finally { clearTimeout(t); }
  }

  /** Serialkan request per host + jeda, supaya tidak kena rate-limit. */
  static throttled(host, gap, fn) {
    const prev = this.chains[host] || Promise.resolve();
    const run = prev.then(fn);
    this.chains[host] = run.catch(() => {}).then(() => new Promise(r => setTimeout(r, gap)));
    return run;
  }

  static async sdb(path) {
    if (Date.now() < this.blockedUntil.sdb) throw new Error('rate-limited');
    return this.throttled('sdb', 900, async () => {
      try { return await this.fetchJSON(`${this.SPORTSDB}/${path}`); }
      catch (e) {
        if (e.status === 429) this.blockedUntil.sdb = Date.now() + 60000;
        throw e;
      }
    });
  }

  static wiki(params) {
    const qs = new URLSearchParams({ action: 'query', format: 'json', origin: '*', ...params });
    return this.throttled('wiki', 80, () => this.fetchJSON(`${this.WIKI}?${qs}`));
  }

  static teamNameKeys(team) {
    const keys = new Set([this.key(team.strTeam)]);
    String(team.strTeamAlternate || '').split(',').forEach(a => { const k = this.key(a); if (k) keys.add(k); });
    return keys;
  }

  static badgeOf(team) { return team.strBadge || team.strTeamBadge || ''; }

  /* =====================  LOGO LOKAL (assets/logos)  ===================== */
  /** Cari logo klub di folder lokal (semua variasi nama). Return path atau null. */
  static localClubLogo(name) {
    if (!name) return null;
    for (const v of this.clubVariants(name)) {
      const hit = CLUB_LOGOS[this.key(v)];
      if (hit) return hit;
    }
    return null;
  }

  static localLeagueLogo(leagueId, tier = 1) {
    return LEAGUE_LOGOS[`${tier}:${leagueId}`] || null;
  }

  /* =====================  LOGO KLUB  ===================== */

  /** Ambil thumbnail halaman klub secara batch agar 20+ logo tidak memicu puluhan pencarian terpisah. */
  static prefetchWikiClubs(names = []) {
    const uniqueNames = [...new Set(names.filter(n => n && !this.localClubLogo(n)))].slice(0, 50);
    if (!uniqueNames.length) return Promise.resolve();
    const titles = uniqueNames.flatMap(name => this.WIKI_TITLES[name] || [name]);
    this.clubWikiPrefetch = this.wiki({
      prop: 'pageimages|description',
      titles: [...new Set(titles)].slice(0, 50).join('|'),
      piprop: 'thumbnail',
      pithumbsize: '240'
    }).then(data => {
      const pages = Object.values(data?.query?.pages || {});
      for (const name of uniqueNames) {
        const titleKeys = new Set((this.WIKI_TITLES[name] || [name]).map(t => this.key(t)));
        const page = pages.find(p => titleKeys.has(this.key(p.title)));
        if (!page?.thumbnail?.source) continue;
        if (page.description && !/football|soccer|klub|sepak/i.test(page.description)) continue;
        if (/women|season|derby|rivalry|stadium/i.test(page.title || '')) continue;
        this.clubVariants(name).forEach(v => this.leagueMap.set(this.key(v), page.thumbnail.source));
        this.leagueMap.set(this.key(name), page.thumbnail.source);
      }
    }).catch(() => null);
    return this.clubWikiPrefetch;
  }

  /** 1 request per liga -> badge semua klub liga itu (pencocokan nama persis). */
  static prefetchLeague(queryOrList) {
    const list = [].concat(queryOrList || []).filter(Boolean);
    if (!list.length) return Promise.resolve();
    return Promise.all(list.map(q => this.prefetchOneLeague(q)));
  }

  static prefetchOneLeague(query) {
    if (this.leaguePromises.has(query)) return this.leaguePromises.get(query);
    const p = (async () => {
      try {
        const data = await this.sdb(`search_all_teams.php?l=${encodeURIComponent(query)}`);
        (data?.teams || []).forEach(t => {
          if (t.strSport !== 'Soccer') return;
          const badge = this.badgeOf(t);
          if (!badge) return;
          this.teamNameKeys(t).forEach(k => { if (!this.leagueMap.has(k)) this.leagueMap.set(k, badge); });
        });
      } catch (_) { /* offline / limit: lanjut ke pencarian per klub */ }
    })();
    this.leaguePromises.set(query, p);
    return p;
  }

  static clubVariants(name) {
    const set = new Set([name, name.replace(/&/g, 'and')]);
    (this.CLUB_ALIASES[name] || []).forEach(a => set.add(a));
    set.add(name.replace(/\b(FC|CF|AFC|SC|AC|AS|SL|RC|OGC|LOSC)\b/g, '').replace(/\s+/g, ' ').trim());
    return [...set].filter(Boolean);
  }

  static async sdbClubBadge(name) {
    const variants = this.clubVariants(name);
    const wanted = new Set(variants.map(v => this.key(v)));
    for (const k of wanted) { if (this.leagueMap.has(k)) return this.leagueMap.get(k); }
    for (const v of variants.slice(0, 6)) {
      const data = await this.sdb(`searchteams.php?t=${encodeURIComponent(v)}`);
      const hit = (data?.teams || []).find(t =>
        t.strSport === 'Soccer' && [...this.teamNameKeys(t)].some(k => wanted.has(k)) && this.badgeOf(t));
      if (hit) return this.badgeOf(hit);
    }
    return null;
  }

  /** Ambil gambar utama (infobox = logo klub) dari halaman Wikipedia klub. Nama harus cocok. */
  static pickClubLogoFromPages(pages, name) {
    const aliases = [...new Set([name, ...(this.WIKI_TITLES[name] || []), ...this.clubVariants(name)])]
      .map(v => this.key(v)).filter(v => v.length >= 5);
    for (const page of pages) {
      const title = page.title || '';
      const titleKey = this.key(title);
      const desc = page.description || '';
      const titleMatch = aliases.some(alias => titleKey === alias || titleKey.includes(alias) || alias.includes(titleKey));
      if (!titleMatch) continue;
      if (/women|season|derby|rivalry|stadium|arena|league table|football league system|national team/i.test(title)) continue;
      // Untuk judul klub yang cocok, deskripsi boleh memakai istilah kompetisi seperti "Liga 1".
      if (desc && !/football|soccer|association|club|klub|sepak bola|liga/i.test(desc) && !titleMatch) continue;
      const file = page.pageimage || '';
      const photoLike = /stadium|stadion|ground|players|squad|celebrat|fans|supporters|match|manager|coach|portrait|\.jpe?g$/i.test(file);
      const source = page.thumbnail?.source;
      if (source && !photoLike) return source;
    }
    return null;
  }

  static async wikiClubImage(name) {
    const base = { prop: 'pageimages|description', piprop: 'thumbnail|name', pithumbsize: '160', redirects: '1' };
    // 1) judul artikel persis (paling akurat)
    const titles = [...new Set([...(this.WIKI_TITLES[name] || []), ...this.clubVariants(name).slice(0, 3)])].slice(0, 4);
    try {
      const data = await this.wiki({ ...base, titles: titles.join('|') });
      const pages = Object.values(data?.query?.pages || {}).filter(p => !('missing' in p));
      const hit = this.pickClubLogoFromPages(pages, name);
      if (hit) return hit;
    } catch (_) {}
    // 2) pencarian "<nama> football club"
    const data = await this.wiki({ ...base, generator: 'search', gsrsearch: `${name} football club`, gsrlimit: '4' });
    const pages = Object.values(data?.query?.pages || {}).sort((a, b) => a.index - b.index);
    return this.pickClubLogoFromPages(pages, name);
  }

  /** Fallback lebar: cek Wikipedia bahasa lokal + Wikidata (P154) bila sumber utama tidak menemukan logo. */
  static async deepClubLogo(name) {
    const variants = this.clubVariants(name);
    const aliasKeys = [...new Set([name, ...(this.WIKI_TITLES[name] || []), ...variants])]
      .map(v => this.key(v)).filter(v => v.length >= 4);
    const labelOk = (lbl) => {
      const lk = this.key(lbl);
      return !!lk && aliasKeys.some(a => lk === a || (a.length >= 6 && (lk.includes(a) || a.includes(lk)) && lk.length >= 5));
    };
    // 1) Wikidata: logo resmi (P154), pencocokan label ketat
    const wd = await this.wikidataLogo([...new Set([name, ...variants])].slice(0, 4), {
      labelOk, descOk: /football|soccer|sepak|club|klub|association/i
    });
    if (wd && await this.probeImage(wd)) return wd;
    // 2) Wikipedia bahasa lain (Indonesia untuk klub lokal, lalu bahasa liga lain)
    const titles = [...new Set([...(this.WIKI_TITLES[name] || []), ...variants])].slice(0, 2);
    for (const lang of ['id', 'es', 'it', 'de', 'fr']) {
      for (const t of titles) {
        const u = await this.wikiSummaryImage(t, lang);
        if (u && await this.probeImage(u)) return u;
      }
    }
    return null;
  }

  static clubBadge(name, force = false) {
    const own = this.localClubLogo(name);
    if (own) return Promise.resolve(own);
    const k = this.key(name);
    const direct = this.DIRECT_CLUB_BADGES[k];
    if (direct) { this.write('c', k, direct); return Promise.resolve(direct); }
    if (force) this.invalidate('c', k);
    const cached = this.read('c', k);
    if (cached !== undefined) return Promise.resolve(cached || null);
    const pk = `c:${k}`;
    if (this.pending.has(pk)) return this.pending.get(pk);

    const job = (async () => {
      const direct = this.DIRECT_CLUB_BADGES[k];
      if (direct) { this.write('c', k, direct); return direct; }

      // Pakai badge dari batch Wikipedia / TheSportsDB; placeholder sudah tampil sejak awal.
      const fromLeague = this.clubVariants(name).map(v => this.leagueMap.get(this.key(v))).find(Boolean);
      if (fromLeague) { this.write('c', k, fromLeague); return fromLeague; }
      const batchUrl = await Promise.race([
        Promise.resolve(this.clubWikiPrefetch || null).then(() =>
          this.clubVariants(name).map(v => this.leagueMap.get(this.key(v))).find(Boolean) || null
        ),
        new Promise(resolve => setTimeout(() => resolve(null), 1800))
      ]);
      if (batchUrl) { this.write('c', k, batchUrl); return batchUrl; }

      // Fallback pencarian per klub hanya jika batch tidak menemukan badge.
      const wikiTask = this.wikiClubImage(name).catch(() => null);
      const leagueTask = Promise.allSettled([...this.leaguePromises.values()]).then(() =>
        this.clubVariants(name).map(v => this.leagueMap.get(this.key(v))).find(Boolean) || null
      );
      const result = await Promise.race([
        wikiTask.then(url => ({ url, source: 'wiki' })),
        leagueTask.then(url => ({ url, source: 'league' }))
      ]);
      if (result.url) {
        this.write('c', k, result.url);
        return result.url;
      }
      // Jika sumber pertama belum menemukan logo, tetap tunggu sumber kedua sebentar.
      const otherTask = result.source === 'wiki' ? leagueTask : wikiTask;
      const lateUrl = await Promise.race([
        otherTask,
        new Promise(resolve => setTimeout(() => resolve(null), 1500))
      ]);
      if (lateUrl) { this.write('c', k, lateUrl); return lateUrl; }
      // Perluas pencarian: Wikidata (P154) + Wikipedia bahasa lain.
      const deep = await this.deepClubLogo(name).catch(() => null);
      if (deep) { this.write('c', k, deep); return deep; }
      // Gagal/offline tidak disimpan sebagai miss agar bisa dicoba lagi nanti.
      return null;
    })();
    this.pending.set(pk, job);
    job.finally(() => this.pending.delete(pk));
    return job;
  }


  /* =====================  LOGO LIGA  ===================== */
  static LS_LEAGUE = 'UFM_LEAGUE_BADGE_V2';

  /** Sumber pencarian logo per liga: TheSportsDB (id / pencarian negara) -> Wikipedia -> Wikidata (P154). */
  static LEAGUE_SOURCES = {
    '1:ENG': { sdb: 4328, re: /premier/i, wiki: ['Premier League'], wd: ['Premier League'] },
    '1:ESP': { sdb: 4335, re: /la liga|primera/i, wiki: ['La Liga'], wd: ['La Liga'] },
    '1:ITA': { sdb: 4332, re: /serie a/i, wiki: ['Serie A'], wd: ['Serie A'] },
    '1:GER': { sdb: 4331, re: /bundesliga/i, wiki: ['Bundesliga'], wd: ['Bundesliga'] },
    '1:FRA': { sdb: 4334, re: /ligue 1/i, wiki: ['Ligue 1'], wd: ['Ligue 1'] },
    '1:NED': { sdb: 4337, re: /eredivisie/i, wiki: ['Eredivisie'], wd: ['Eredivisie'] },
    '1:POR': { sdb: 4344, re: /primeira|liga portugal/i, wiki: ['Primeira Liga'], wd: ['Primeira Liga'] },
    '1:IDN': {
      country: 'Indonesia', re: /liga 1|super league|bri/i,
      wiki: ['Super League (Indonesia)', 'Liga 1 (Indonesia)', 'Indonesian Super League'],
      wikiId: ['Super League Indonesia', 'Liga 1 (Indonesia)', 'Liga 1 Indonesia'],
      wd: ['Super League Indonesia', 'Liga 1 Indonesia', 'BRI Super League', 'Indonesian Super League', 'Liga 1']
    },
    '2:ENG': { sdb: 4329, re: /championship/i, wiki: ['EFL Championship'], wd: ['EFL Championship'] },
    '2:ESP': { sdb: 4396, re: /segunda/i, wiki: ['Segunda División'], wd: ['Segunda División'] },
    '2:ITA': { sdb: 4394, re: /serie b/i, wiki: ['Serie B'], wd: ['Serie B'] },
    '2:GER': { sdb: 4399, re: /2\. ?bundesliga/i, wiki: ['2. Bundesliga'], wd: ['2. Bundesliga'] },
    '2:FRA': { sdb: 4401, re: /ligue 2/i, wiki: ['Ligue 2'], wd: ['Ligue 2'] },
    '2:NED': { re: /eerste divisie|keuken/i, wiki: ['Eerste Divisie'], wd: ['Eerste Divisie'] },
    '2:POR': { re: /liga portugal 2|segunda liga/i, wiki: ['Liga Portugal 2'], wd: ['Liga Portugal 2'] },
    '2:IDN': {
      country: 'Indonesia', re: /liga 2|championship|pegadaian/i,
      wiki: ['Liga 2 (Indonesia)', 'Indonesian Championship'], wikiId: ['Liga 2 (Indonesia)'],
      wd: ['Liga 2 Indonesia', 'Pegadaian Championship', 'Liga 2']
    },
    '1:UCL': { sdb: 4480, re: /champions league/i, wiki: ['UEFA Champions League'], wd: ['UEFA Champions League'] }
  };
  static leagueBadgeCache = new Map();
  static leagueJobs = new Map();

  static readLeagueCache() {
    try { return JSON.parse(localStorage.getItem(this.LS_LEAGUE) || '{}'); } catch (_) { return {}; }
  }
  static writeLeagueCache(key, url) {
    try {
      const all = this.readLeagueCache();
      all[key] = url;
      localStorage.setItem(this.LS_LEAGUE, JSON.stringify(all));
    } catch (_) {}
  }

  /** Pastikan URL benar-benar bisa dimuat sebagai gambar sebelum dipakai. */
  static probeImage(url, ms = 7000) {
    return new Promise(resolve => {
      if (!url) return resolve(false);
      const im = new Image();
      const t = setTimeout(() => { im.onload = im.onerror = null; resolve(false); }, ms);
      im.onload = () => { clearTimeout(t); resolve(im.naturalWidth > 8); };
      im.onerror = () => { clearTimeout(t); resolve(false); };
      im.src = url;
    });
  }

  /** Thumbnail artikel Wikipedia (infobox = logo) via REST summary; mendukung wiki bahasa lain. */
  static async wikiSummaryImage(title, lang = 'en') {
    try {
      const d = await this.throttled('wiki', 80, () =>
        this.fetchJSON(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`));
      if (!d || d.type === 'disambiguation') return null;
      const src = d.thumbnail?.source || d.originalimage?.source || '';
      if (!src) return null;
      if (/stadium|stadion|ground|squad|players|celebrat|fans|match|\.jpe?g$/i.test(decodeURIComponent(src))) return null;
      return src;
    } catch (_) { return null; }
  }

  /** Logo (properti P154) dari Wikidata, dicocokkan lewat label entitas. */
  static async wikidataLogo(queries, { labelOk, descOk } = {}) {
    const WD = 'https://www.wikidata.org/w/api.php';
    for (const q of queries) {
      try {
        const sr = await this.throttled('wd', 120, () => this.fetchJSON(
          `${WD}?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&uselang=en&type=item&limit=7&format=json&origin=*`));
        const cands = (sr?.search || []).filter(x =>
          (!descOk || descOk.test(x.description || '')) && (!labelOk || labelOk(x.label || '')));
        for (const c of cands.slice(0, 3)) {
          const ent = await this.throttled('wd', 120, () => this.fetchJSON(
            `${WD}?action=wbgetentities&ids=${c.id}&props=claims&format=json&origin=*`));
          const file = ent?.entities?.[c.id]?.claims?.P154?.[0]?.mainsnak?.datavalue?.value;
          if (file) return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=220`;
        }
      } catch (_) {}
    }
    return null;
  }

  static async resolveLeagueBadge(key) {
    const meta = this.LEAGUE_SOURCES[key];
    if (!meta) return null;
    const candidates = [];
    // 1) TheSportsDB: lewat id liga
    if (meta.sdb) {
      try {
        const d = await this.sdb(`lookupleague.php?id=${meta.sdb}`);
        const l = d?.leagues?.[0];
        if (l && meta.re.test(l.strLeague || '') && l.strBadge) candidates.push(l.strBadge);
      } catch (_) {}
    }
    // 2) TheSportsDB: cari semua liga di negara itu (BRI Liga 1 dll.)
    if (!candidates.length && meta.country) {
      try {
        const d = await this.sdb(`search_all_leagues.php?c=${encodeURIComponent(meta.country)}&s=Soccer`);
        (d?.countries || d?.leagues || []).forEach(l => {
          if (meta.re.test(`${l.strLeague || ''} ${l.strLeagueAlternate || ''}`) && l.strBadge) candidates.push(l.strBadge);
        });
      } catch (_) {}
    }
    for (const u of candidates) {
      const url = /thesportsdb\.com/.test(u) ? `${u}/small` : u;
      if (await this.probeImage(url)) return url;
      if (await this.probeImage(u)) return u;
    }
    // 3) Wikipedia (EN, lalu ID untuk liga Indonesia)
    for (const t of (meta.wiki || [])) {
      const u = await this.wikiSummaryImage(t, 'en');
      if (u && await this.probeImage(u)) return u;
    }
    for (const t of (meta.wikiId || [])) {
      const u = await this.wikiSummaryImage(t, 'id');
      if (u && await this.probeImage(u)) return u;
    }
    // 4) Wikidata P154
    const wd = await this.wikidataLogo(meta.wd || [], {
      labelOk: (lbl) => meta.re.test(lbl),
      descOk: /league|liga|football|soccer|sepak|competition|kompetisi/i
    });
    if (wd && await this.probeImage(wd)) return wd;
    return null;
  }

  /** Logo liga: emblem SVG lokal langsung tampil, lalu diganti logo asli bila ketemu (hasil di-cache). */
  static hydrateLeague(img, leagueId = 'ENG', tier = 1) {
    if (!img) return;
    const key = `${tier}:${leagueId}`;
    const local = OnlineDataService.makeLeagueCrest(leagueId, tier);
    img.dataset.league = key;
    const setLocal = () => { img.onerror = null; img.src = local; };
    const apply = (url) => {
      if (!url || img.dataset.league !== key) return;
      img.onerror = setLocal;
      img.src = url;
    };
    // Logo susunan sendiri (assets/logos/leagues) selalu diutamakan; tanpa jaringan.
    const own = this.localLeagueLogo(leagueId, tier);
    if (own) { img.onerror = setLocal; img.src = own; return; }
    setLocal();

    if (this.leagueBadgeCache.has(key)) return apply(this.leagueBadgeCache.get(key));
    const cached = this.readLeagueCache()[key];
    if (cached) { this.leagueBadgeCache.set(key, cached); return apply(cached); }

    if (!this.leagueJobs.has(key)) {
      this.leagueJobs.set(key, this.resolveLeagueBadge(key).then(url => {
        if (url) { this.leagueBadgeCache.set(key, url); this.writeLeagueCache(key, url); }
        return url;
      }).catch(() => null).finally(() => {
        // boleh dicoba lagi nanti kalau gagal (offline)
        setTimeout(() => this.leagueJobs.delete(key), 60000);
      }));
    }
    this.leagueJobs.get(key).then(apply);
  }

  /** Pasang logo klub ke <img>: crest placeholder dulu, lalu diganti logo asli bila cocok. */
  static hydrateClub(img, name) {
    if (!img || !name) return;
    img.dataset.club = name;
    const k = this.key(name);
    const fallback = OnlineDataService.makeCrest(name);
    img.decoding = 'async';
    img.loading = 'lazy';
    img.fetchPriority = 'low';

    const fallbackOnly = () => {
      img.onerror = null;
      img.src = fallback;
    };

    // Logo susunan sendiri (assets/logos/clubs) selalu diutamakan; tanpa jaringan.
    const own = this.localClubLogo(name);
    if (own) {
      img.onerror = fallbackOnly;
      img.src = own;
      return;
    }

    const apply = (full, canRetry = true) => {
      if (!full || img.dataset.club !== name) return;
      const urls = /thesportsdb\.com/.test(full) ? [`${full}/small`, full] : [full];
      let index = 0;
      img.onload = () => {
        img.dataset.badgeRetry = '0';
        img.onload = null;
      };
      img.onerror = () => {
        index++;
        if (index < urls.length) {
          img.src = urls[index];
          return;
        }
        fallbackOnly();
        // URL yang gagal tidak boleh tersimpan sebagai cache logo valid.
        if (!this.DIRECT_CLUB_BADGES[k]) this.invalidate('c', k);
        if (!canRetry || img.dataset.badgeRetry === '1') return;
        const retryAt = this.badgeRetryAfter.get(k) || 0;
        if (Date.now() < retryAt) return;
        img.dataset.badgeRetry = '1';
        this.badgeRetryAfter.set(k, Date.now() + 30 * 60 * 1000);
        setTimeout(() => {
          if (!img.isConnected || img.dataset.club !== name) return;
          this.clubBadge(name, true).then(url => {
            if (url && img.dataset.club === name) apply(url, false);
          }).catch(() => {});
        }, this.BADGE_RETRY_DELAY);
      };
      img.src = urls[0];
    };

    const direct = this.DIRECT_CLUB_BADGES[k];
    if (direct) { apply(direct); return; }

    const cached = this.read('c', k);
    if (cached) { apply(cached); return; }
    fallbackOnly();
    if (cached === '') return;
    if ((this.badgeRetryAfter.get(k) || 0) > Date.now()) return;

    this.clubBadge(name).then(url => {
      if (url && img.dataset.club === name) {
        apply(url);
        return;
      }
      // Jika pencarian tidak menemukan badge, lakukan satu percobaan ulang tertunda.
      if (img.dataset.club !== name || img.dataset.badgeRetry === '1') return;
      img.dataset.badgeRetry = '1';
      this.badgeRetryAfter.set(k, Date.now() + 30 * 60 * 1000);
      setTimeout(() => {
        if (!img.isConnected || img.dataset.club !== name) return;
        this.clubBadge(name, true).then(retryUrl => {
          if (retryUrl && img.dataset.club === name) apply(retryUrl, false);
        }).catch(() => {});
      }, this.BADGE_RETRY_DELAY);
    }).catch(() => {});
  }

  static hydrateAll(root = document) {
    root.querySelectorAll('img[data-club]').forEach(img => this.hydrateClub(img, img.dataset.club));
  }

  /* =====================  FOTO PEMAIN  ===================== */

  static async wikiPlayerImage(name, clubHint) {
    const data = await this.wiki({
      generator: 'search', gsrsearch: `${name} ${clubHint || ''} footballer`.replace(/\s+/g, ' ').trim(), gsrlimit: '3',
      prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '180'
    });
    const surname = this.key(name.trim().split(/\s+/).slice(-1)[0]);
    const pages = Object.values(data?.query?.pages || {}).sort((a, b) => a.index - b.index);
    for (const p of pages) {
      if (!/footballer|soccer player|football player/i.test(p.description || '')) continue;
      if (surname.length >= 3 && !this.key(p.title).includes(surname)) continue;
      if (p.thumbnail?.source) return p.thumbnail.source;
    }
    return null;
  }

  static async sdbPlayerImage(name, clubHint) {
    const k = this.key(name);
    const data = await this.sdb(`searchplayers.php?p=${encodeURIComponent(name)}`);
    const list = (data?.player || []).filter(p => p.strSport === 'Soccer' && this.key(p.strPlayer) === k);
    const hint = this.key(clubHint || '');
    const best = list.find(p => hint && this.key(p.strTeam || '').includes(hint.slice(0, 6))) || list[0];
    return best ? (best.strCutout || best.strThumb || best.strRender || null) : null;
  }

  static playerPhoto(name, clubHint = '') {
    const k = this.key(name);
    const cached = this.read('p', k);
    if (cached !== undefined) return Promise.resolve(cached || null);
    const pk = `p:${k}`;
    if (this.pending.has(pk)) return this.pending.get(pk);

    const job = (async () => {
      let url = null, definitive = false;
      try { url = await this.wikiPlayerImage(name, clubHint); definitive = true; } catch (_) {}
      if (!url) {
        try { url = await this.sdbPlayerImage(name, clubHint); definitive = true; } catch (_) { definitive = definitive && !!url; }
      }
      if (url || definitive) this.write('p', k, url || '');
      return url || null;
    })();
    this.pending.set(pk, job);
    job.finally(() => this.pending.delete(pk));
    return job;
  }

  /** Foto pemain asli bila ketemu & cocok; kalau tidak, siluet inisial (bukan foto orang lain). */
  static hydratePlayer(img, player, clubHint = '') {
    if (!img || !player) return;
    const name = player.name || '';
    const fallback = OnlineDataService.makeAvatarSVG(name);
    const k = this.key(name);
    img.dataset.pk = k;
    img.decoding = 'async';
    img.onerror = () => { img.onerror = null; img.src = fallback; };

    // pemain rekaan generator tidak punya foto asli -> jangan dicari (supaya tidak salah orang)
    if (player.generated) { img.src = fallback; return; }

    const cached = this.read('p', k);
    if (cached) { img.src = cached; return; }
    img.src = fallback;
    if (cached === '') return;
    this.playerPhoto(name, player.photoHint || player.currentClubName || clubHint).then(url => {
      if (url && img.dataset.pk === k) img.src = url;
    }).catch(() => {});
  }
}
