import { OnlineDataService } from './database/OnlineDataService.js';
import { GameEngine } from './engine/GameEngine.js';
import { StorageManager } from './engine/StorageManager.js';
import { SoundManager } from './systems/SoundManager.js';
import { DragDrop } from './systems/DragDrop.js';
import { ImageService } from './systems/ImageService.js';
import { icon, hydrateIcons } from './systems/Icons.js';
import { PlayerData } from './systems/PlayerData.js';
import { PlayerLife } from './systems/PlayerLife.js';
import { SquadSync } from './systems/SquadSync.js';
import { ATTRS, ATTR_LABEL, POS_WEIGHTS } from './systems/PlayerAttributes.js';
import { BeAStar } from './systems/BeAStar.js';
import { Lifestyle } from './systems/Lifestyle.js';

/* =========================================================
   LIVE MATCH VIEW — 2D radar interaktif (canvas)
   ========================================================= */
class MatchView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.players = [];
    this.ball = { x: 0.5, y: 0.5 };
    this.trail = [];
    this.minute = 0;
    this.running = false;
    this.paused = false;
    this.speed = 1;
    this.raf = 0;
    this.last = 0;
    this.onGoal = null;
    this.onFeed = null;
    this.onMinute = null;
    this.onEnd = null;
    this.W = 320; this.H = 224;
    this.M = 12;            // margin garis lapangan
    this.pr = 10;           // jari-jari pemain
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const box = this.canvas.parentElement;
    const w = Math.max(260, box.clientWidth || 320);
    const h = Math.max(120, box.clientHeight || Math.round(w * 0.7));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.W = w; this.H = h;
    this.pr = Math.max(8, Math.min(12, w * 0.027));
    this.draw();
  }

  px(x, y) { const m = this.M; return { x: m + x * (this.W - 2 * m), y: m + y * (this.H - 2 * m) }; }

  setup({ homeXI, awayXI, possessionHome, events, homeName, awayName }) {
    this.homeName = homeName;
    this.awayName = awayName;
    this.players = [];
    const build = (xi, team) => xi.forEach((p, i) => {
      const bx = team === 'home' ? p.x / 100 : 1 - p.x / 100;
      const by = p.y / 100;
      this.players.push({
        team, role: p.role, bx, by, x: bx, y: by,
        num: i + 1, name: p.name || '', isGK: p.role === 'GK'
      });
    });
    build(homeXI, 'home');
    build(awayXI, 'away');
    this.possessionHome = Math.min(0.7, Math.max(0.3, possessionHome / 100));
    this.ball = { x: 0.5, y: 0.5 };
    this.trail = [];
    this.minute = 0;
    this.score = { h: 0, a: 0 };
    this.carrier = { team: 'home', idx: 9 };
    this.actionTimer = 0.8;
    this.pending = (events || []).filter(e => ['GOAL_USER', 'GOAL_OPP', 'CHANCE', 'SAVE', 'CORNER', 'YELLOW', 'PRESSURE', 'RESPOND'].includes(e.type))
      .sort((a, b) => a.min - b.min).map(e => ({ ...e, done: false }));
    this.shot = null;
    this.draw();
  }

  /** Susunan berubah di tengah laga: ganti pemain tuan rumah & jadwal kejadian setelah menit sekarang. */
  revise({ homeXI, possessionHome, events }) {
    const m = Math.floor(this.minute);
    const types = ['GOAL_USER', 'GOAL_OPP', 'CHANCE', 'SAVE', 'CORNER', 'YELLOW', 'PRESSURE', 'RESPOND'];
    const kept = this.pending.filter(e => e.min <= m);
    const future = (events || []).filter(e => e.min > m && types.includes(e.type)).map(e => ({ ...e, done: false }));
    this.pending = [...kept, ...future].sort((a, b) => a.min - b.min);
    const home = this.players.filter(p => p.team === 'home');
    (homeXI || []).forEach((p, i) => {
      const pl = home[i];
      if (!pl) return;
      pl.role = p.role; pl.isGK = p.role === 'GK'; pl.name = p.name || '';
      pl.bx = p.x / 100; pl.by = p.y / 100;
    });
    if (possessionHome != null) this.possessionHome = Math.min(0.7, Math.max(0.3, possessionHome / 100));
    this.draw();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.last = performance.now();
    const loop = (t) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      if (!this.paused) this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  update(dt) {
    const sp = this.speed;
    this.minute += dt * sp * 1.6;
    if (this.onMinute) this.onMinute(Math.min(90, this.minute));

    // giliran aksi
    this.actionTimer -= dt * sp;
    if (this.actionTimer <= 0) {
      this.actionTimer = 0.55 + Math.random() * 0.9;
      this.chooseAction();
    }

    // kejar bola
    this.players.forEach(p => {
      let tx = p.bx, ty = p.by;
      const dx = this.ball.x - p.bx;
      tx = p.bx + Math.max(-0.12, Math.min(0.12, dx * 0.28));
      ty = p.by + Math.max(-0.12, Math.min(0.12, (this.ball.y - p.by) * 0.22));
      if (p.team === 'home') tx = Math.min(0.94, Math.max(0.03, tx));
      else tx = Math.min(0.97, Math.max(0.06, tx));
      p.x += (tx - p.x) * Math.min(1, dt * sp * 4.5);
      p.y += (ty - p.y) * Math.min(1, dt * sp * 4.5);
    });

    // bola bergerak ke target
    const teamPlayers = this.players.filter(p => p.team === this.carrier.team);
    const c = teamPlayers[this.carrier.idx];
    if (c && !this.shot) {
      const tx = c.x + (c.team === 'home' ? 0.012 : -0.012);
      this.ball.x += (tx - this.ball.x) * Math.min(1, dt * sp * 6);
      this.ball.y += (c.y - this.ball.y) * Math.min(1, dt * sp * 6);
    }
    if (this.shot) {
      this.ball.x += (this.shot.tx - this.ball.x) * Math.min(1, dt * sp * 7);
      this.ball.y += (this.shot.ty - this.ball.y) * Math.min(1, dt * sp * 7);
      if (Math.abs(this.ball.x - this.shot.tx) < 0.02 && Math.abs(this.ball.y - this.shot.ty) < 0.03) {
        this.resolveShot();
      }
    }

    this.trail.push({ x: this.ball.x, y: this.ball.y });
    if (this.trail.length > 18) this.trail.shift();

    // Kejadian visual dan teks komentator dipicu dari event yang sama.
    const nextEvent = this.pending.find(e => !e.done && this.minute >= e.min);
    if (nextEvent && !this.shot) {
      nextEvent.done = true;
      const team = nextEvent.side === 'away' ? 'away' : 'home';
      this.carrier.team = team;
      if (nextEvent.type === 'GOAL_USER' || nextEvent.type === 'GOAL_OPP') {
        this.shot = { team, tx: team === 'home' ? 1.0 : 0.0, ty: 0.5, goal: nextEvent };
      } else {
        if (this.onFeed) this.onFeed(nextEvent);
        if (nextEvent.type === 'CHANCE' || nextEvent.type === 'SAVE') {
          const missY = nextEvent.type === 'CHANCE' ? (nextEvent.min % 2 ? 0.10 : 0.90) : 0.5;
          this.shot = { team, tx: team === 'home' ? 0.91 : 0.09, ty: missY, goal: null };
        } else if (nextEvent.type === 'CORNER') {
          this.shot = { team, tx: team === 'home' ? 0.96 : 0.04, ty: nextEvent.min % 2 ? 0.03 : 0.97, goal: null };
        }
        // YELLOW / PRESSURE / RESPOND: hanya komentar
      }
    }

    if (this.minute >= 90 && !this.shot) {
      this.minute = 90;
      this.running = false;
      cancelAnimationFrame(this.raf);
      if (this.onEnd) this.onEnd(this.score);
    }
  }

  chooseAction() {
    if (this.shot) return;
    const team = Math.random() < this.possessionHome ? 'home' : 'away';
    this.carrier.team = team;
    const teamPlayers = this.players.filter(p => p.team === team);
    const candidates = teamPlayers.map((p, i) => ({ p, i })).filter(x => !x.p.isGK);
    const dir = team === 'home' ? 1 : -1;
    const current = teamPlayers[this.carrier.idx];
    const ahead = candidates.filter(x => !current || x.p.bx * dir > current.bx * dir);
    const chosen = Math.random() < 0.16 && ahead.length
      ? ahead[Math.floor(Math.random() * ahead.length)]
      : candidates[Math.floor(Math.random() * candidates.length)];
    if (chosen) {
      this.carrier.idx = chosen.i;
      if (ahead.includes(chosen)) this.actionTimer = 0.5;
    }
  }

  resolveShot() {
    const s = this.shot;
    this.shot = null;
    if (s.goal) {
      if (s.team === 'home') this.score.h++; else this.score.a++;
      if (this.onGoal) this.onGoal(s.team, this.score, s.goal);
    }
    this.ball = { x: 0.5, y: 0.5 };
    this.trail = [];
    this.carrier = { team: s.team === 'home' ? 'away' : 'home', idx: 9 };
  }

  draw() {
    const ctx = this.ctx, W = this.W, H = this.H, m = this.M, r = this.pr;
    ctx.clearRect(0, 0, W, H);
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? '#33b548' : '#2aa63f';
      ctx.fillRect(Math.floor((i * W) / stripes), 0, Math.ceil(W / stripes) + 1, H);
    }
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
    vg.addColorStop(0, 'rgba(255,255,255,0.07)');
    vg.addColorStop(1, 'rgba(0,40,0,0.28)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    const L = m, T = m, R = W - m, B = H - m, pw = R - L, ph = B - T, cy = (T + B) / 2;
    const LINE = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = LINE; ctx.fillStyle = LINE; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.strokeRect(L, T, pw, ph);
    ctx.beginPath(); ctx.moveTo(W / 2, T); ctx.lineTo(W / 2, B); ctx.stroke();
    const cr = Math.min(ph * 0.17, pw * 0.11);
    ctx.beginPath(); ctx.arc(W / 2, cy, cr, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, cy, 2.6, 0, Math.PI * 2); ctx.fill();

    const boxW = pw * 0.14, boxH = ph * 0.58, sixW = pw * 0.055, sixH = ph * 0.27, spotX = pw * 0.105;
    for (const dir of [1, -1]) {
      const x0 = dir === 1 ? L : R;
      ctx.strokeStyle = LINE; ctx.fillStyle = LINE;
      ctx.strokeRect(dir === 1 ? x0 : x0 - boxW, cy - boxH / 2, boxW, boxH);
      ctx.strokeRect(dir === 1 ? x0 : x0 - sixW, cy - sixH / 2, sixW, sixH);
      const sx = x0 + dir * spotX;
      ctx.beginPath(); ctx.arc(sx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
      const rr = cr * 0.95;
      const a = Math.acos(Math.min(1, Math.max(-1, (boxW - spotX) / rr)));
      ctx.beginPath();
      if (dir === 1) ctx.arc(sx, cy, rr, -a, a); else ctx.arc(sx, cy, rr, Math.PI - a, Math.PI + a);
      ctx.stroke();
      const gh = ph * 0.14;
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(dir === 1 ? x0 - 9 : x0, cy - gh / 2, 9, gh);
      ctx.strokeRect(dir === 1 ? x0 - 9 : x0, cy - gh / 2, 9, gh);
    }
    const cc = Math.min(ph * 0.045, 14);
    [[L, T, 0, Math.PI / 2], [R, T, Math.PI / 2, Math.PI], [R, B, Math.PI, Math.PI * 1.5], [L, B, Math.PI * 1.5, Math.PI * 2]]
      .forEach(([x, y, a0, a1]) => { ctx.beginPath(); ctx.arc(x, y, cc, a0, a1); ctx.stroke(); });

    this.trail.forEach((t, i) => {
      const p = this.px(t.x, t.y);
      ctx.fillStyle = `rgba(255,255,255,${(i / this.trail.length) * 0.35})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill();
    });

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(r * 1.05)}px system-ui, sans-serif`;
    this.players.forEach(p => {
      const pos = this.px(p.x, p.y);
      const isHome = p.team === 'home';
      ctx.beginPath(); ctx.arc(pos.x, pos.y + 1.8, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fill();
      const g = ctx.createRadialGradient(pos.x - r * 0.3, pos.y - r * 0.3, r * 0.15, pos.x, pos.y, r);
      g.addColorStop(0, isHome ? '#5b9bff' : '#ff7676');
      g.addColorStop(1, isHome ? '#1d4ed8' : '#b91c1c');
      ctx.beginPath(); ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.96)'; ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(String(p.num), pos.x, pos.y + 0.6);
    });

    const b = this.px(this.ball.x, this.ball.y), rb = Math.max(5, r * 0.58);
    ctx.beginPath(); ctx.arc(b.x, b.y + 1.8, rb, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y, rb, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = '#111827'; ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const ang = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
      const px = b.x + Math.cos(ang) * rb * 0.46, py = b.y + Math.sin(ang) * rb * 0.46;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fillStyle = '#111827'; ctx.fill();
  }
}

/* ikon komentar pertandingan (SVG berwarna) */
const MI = {
  ball: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#fff" stroke="#0f172a" stroke-width="1.2"/><path d="M12 7.2l3.9 2.8-1.5 4.6H9.6L8.1 10z" fill="#0f172a"/><path d="M12 7.2V2M15.9 10l5-1.6M14.4 14.6l3 4.2M9.6 14.6l-3 4.2M8.1 10l-5-1.6" stroke="#0f172a" stroke-width="1.2" fill="none" stroke-linecap="round"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M5 22V2" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/><path d="M5 3l14 4.5L5 12z" fill="#ef4444"/><path d="M11.5 5.2L19 7.5l-7.5 2.3z" fill="#f59e0b"/></svg>',
  whistle: '<svg viewBox="0 0 24 24"><circle cx="9" cy="15" r="6" fill="#94a3c8"/><circle cx="9" cy="15" r="2.3" fill="#1e293b"/><path d="M12.5 9.5H21a1.2 1.2 0 0 1 1.2 1.2v2.3a1.2 1.2 0 0 1-1.2 1.2h-6.8z" fill="#6b7aa8"/><path d="M4.5 9.5V6.5h6v3" fill="#6b7aa8"/></svg>',
  card: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.2" fill="#facc15"/></svg>',
  glove: '<svg viewBox="0 0 24 24"><path d="M7 11V5.2a1.8 1.8 0 0 1 3.6 0V9M10.6 9V4a1.8 1.8 0 0 1 3.6 0v5M14.2 9V5.4a1.8 1.8 0 0 1 3.6 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5.2-3L3.5 14a1.8 1.8 0 0 1 3-2L7 12.5" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  run: '<svg viewBox="0 0 24 24"><circle cx="15.5" cy="4.5" r="2.4" fill="#fff"/><path d="M13.2 8.6l-3.4 3.3 3.2 2.6-1.6 5.7M13.2 8.6l3.6 3 3.2.4M9.8 11.9l-4.6 1M13 14.5l3.4 1.9.6 4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="#facc15" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>'
};
const ICO = (body) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICO_DOWN = ICO('<path d="M6 9l6 6 6-6"/>');
const ICO_ARROW = ICO('<path d="M5 12h14M13 6l6 6-6 6"/>');
const ICO_FLAG = ICO('<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>');
const ICO_PAUSE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/></svg>';
const ICO_PLAY = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>';

/* =========================================================
   APP
   ========================================================= */
class AppV5 {
  static currentClubs = [];
  static currentTopClubs = [];
  static currentSecondClubs = [];
  static pickedTier = 1;
  static seasonSummaryTab = 'table';
  static selectedSwapIndex = null;
  static flashIdx = [];
  static squadFilter = 'ALL';
  static lastSearch = [];
  static isMatchRunning = false;
  static introMode = 'CLASSIC';
  static pickedLeague = null;
  static pickedClub = null;
  static view = null;
  static matchResult = null;
  static pendingSeasonEnd = null;
  static introLoadToken = 0;
  static profileView = 'trophies';
  static selectedCompetitionId = 'LEAGUE';
  static starState = null;
  static pickedStarOrigin = 'ZERO';
  static pickedStarClub = null;
  static starClubMarket = [];

  static async init() {
    hydrateIcons();
    await StorageManager.init();
    await PlayerData.init();                                  // muat cache umur (IndexedDB) ke memori
    await SquadSync.init();                                   // muat skuad asli 2026/27 yang sudah pernah disinkron
    OnlineDataService.squadFetcher = (club) => SquadSync.fetchNow(club);
    SquadSync.onApplied = (club, mode) => this.onSquadSynced(club, mode);
    SquadSync.onIdle = () => this.onSquadSyncIdle();
    PlayerData.onUpdate((rec) => this.onAgeResolved(rec));
    this.starClubMarket = OnlineDataService.LEAGUES.flatMap(league => [1, 2].flatMap(tier =>
      OnlineDataService.buildClubList(league, tier).map(club => ({ ...club, leagueName: league.name }))
    ));
    this.bindIntro();
    this.bindEvents();
    this.initDragDrop();
    this.view = new MatchView(document.getElementById('match-radar-canvas'));
    this.view.onMinute = (m) => this.updateClock(m);
    this.view.onGoal = (team, score, event) => this.onLiveGoal(team, score, event);
    this.view.onFeed = (ev) => this.pushFeed(ev);
    this.view.onEnd = (score) => this.onLiveEnd(score);

    const saved = await StorageManager.loadGame('ACTIVE_CAREER_V6');
    if (saved && saved.squad && saved.squad.length) {
      document.getElementById('btn-intro-continue').classList.remove('hidden');
    }
    const starSaved = await StorageManager.loadGame('ACTIVE_BE_A_STAR_V1');
    if (starSaved?.mode === 'BE_A_STAR') {
      this.starState = BeAStar.migrate(starSaved, this.starClubMarket);
      await this.saveBeAStar();
      document.getElementById('btn-star-continue').classList.remove('hidden');
    }
    this.renderIntroClubs(OnlineDataService.LEAGUES[0]);
  }

  /* ---------------- INTRO ---------------- */
  static bindIntro() {
    const modeBox = document.getElementById('intro-mode');
    const modes = [
      { key: 'CLASSIC', icon: '🏆', label: 'Classic', sub: 'Multi-musim · kasta 1 & 2' },
      { key: 'ARCADE', icon: '🎮', label: 'Arcade', sub: 'UCL: fase liga + gugur' },
      { key: 'TYCOON', icon: '🏙', label: 'Tycoon', sub: 'Buat klub · skuad kosong · bangun dari nol' },
      { key: 'BE_A_STAR', icon: '🌟', label: 'Be a Star', sub: 'Karier pemain · mulai umur 17' }
    ];
    modeBox.innerHTML = modes.map(m => `
      <button class="intro-mode ${m.key === 'CLASSIC' ? 'active' : ''}" data-mode="${m.key}">
        <span class="im-icon">${m.icon}</span>
        <span class="im-label">${m.label}</span>
        <span class="im-sub">${m.sub}</span>
      </button>`).join('');
    modeBox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (!b) return;
      SoundManager.click();
      const previousMode = this.introMode;
      this.introMode = b.dataset.mode;
      if (previousMode !== this.introMode) {
        this.pickedClub = null;
        const start = document.getElementById('btn-intro-start');
        if (start) start.disabled = true;
      }
      modeBox.querySelectorAll('.intro-mode').forEach(x => x.classList.toggle('active', x === b));
      this.updateIntroModeUI();
    });

    this.introMode = this.introMode || 'CLASSIC';
    const tycoonName = document.getElementById('input-tycoon-club-name');
    if (tycoonName) tycoonName.addEventListener('input', () => this.updateTycoonClubPreview());
    const sel = document.getElementById('intro-league');
    sel.innerHTML = OnlineDataService.LEAGUES.map((l, i) => `<option value="${i}">${l.name}</option>`).join('');
    sel.onchange = (e) => {
      this.pickedClub = null;
      this.pickedTier = 1;
      const tierSelect = document.getElementById('intro-tier');
      if (tierSelect) tierSelect.value = '1';
      document.getElementById('btn-intro-start').disabled = true;
      this.renderIntroClubs(OnlineDataService.LEAGUES[Number(e.target.value)]);
    };
    const tierSelect = document.getElementById('intro-tier');
    if (tierSelect) tierSelect.onchange = (e) => {
      this.pickedTier = Number(e.target.value) === 2 ? 2 : 1;
      this.pickedClub = null;
      document.getElementById('btn-intro-start').disabled = true;
      this.renderIntroClubGrid();
      this.updateTycoonClubPreview();
    };

    document.getElementById('btn-intro-next').onclick = () => {
      const name = document.getElementById('input-manager-name').value.trim();
      if (!name) {
        document.getElementById('input-manager-name').focus();
        return this.toast(this.introMode === 'BE_A_STAR' ? 'Isi nama pemain dulu ya' : 'Isi nama manajer dulu ya', 'error');
      }
      SoundManager.click();
      document.getElementById('intro-step-1').classList.add('hidden');
      if (this.introMode === 'BE_A_STAR') {
        document.getElementById('intro-step-2').classList.add('hidden');
        document.getElementById('intro-step-star').classList.remove('hidden');
        return;
      }
      document.getElementById('intro-step-star').classList.add('hidden');
      document.getElementById('intro-step-2').classList.remove('hidden');
      this.updateIntroModeUI();
      document.getElementById('intro-club-hint').textContent =
        this.introMode === 'ARCADE'
          ? 'Mode Arcade: masuk 8 besar klasemen UCL, lalu menangi perempat final, semifinal & final.'
          : this.introMode === 'TYCOON'
            ? 'Buat nama klub sendiri, lalu pilih liga dan kasta tempat klubmu memulai perjalanan.'
            : 'Pilih liga lalu ketuk klub yang akan kamu tangani.';
    };

    document.getElementById('btn-intro-cancel').onclick = () => {
      SoundManager.click();
      this.showGame();
    };

    document.getElementById('btn-intro-back').onclick = () => {
      document.getElementById('intro-step-2').classList.add('hidden');
      document.getElementById('intro-step-1').classList.remove('hidden');
    };

    document.querySelectorAll('[data-star-origin]').forEach(button => {
      button.addEventListener('click', () => {
        SoundManager.click();
        this.pickedStarOrigin = button.dataset.starOrigin;
        document.querySelectorAll('[data-star-origin]').forEach(item => item.classList.toggle('active', item === button));
        this.pickedStarClub = null;
        this.renderStarClubChoices();
      });
    });
    const starLeague = document.getElementById('star-league');
    starLeague.innerHTML = OnlineDataService.LEAGUES.map(league => `<option value="${league.id}">${this.escapeHTML(league.name)}</option>`).join('');
    starLeague.value = 'IDN';
    starLeague.onchange = () => { this.pickedStarClub = null; this.renderStarClubChoices(); };
    this.renderStarClubChoices();
    document.getElementById('btn-star-back').onclick = () => {
      document.getElementById('intro-step-star').classList.add('hidden');
      document.getElementById('intro-step-1').classList.remove('hidden');
    };
    document.getElementById('btn-star-start').onclick = async () => {
      const name = document.getElementById('input-manager-name').value.trim();
      if (!name) return this.toast('Isi nama pemain terlebih dahulu.', 'error');
      if (!this.pickedStarClub) return this.toast('Pilih salah satu dari tiga klub terlebih dahulu.', 'error');
      SoundManager.whistle();
      const leagueTeams = this.starClubMarket.filter(club => club.leagueId === this.pickedStarClub.leagueId && club.tier === this.pickedStarClub.tier);
      this.starState = BeAStar.create(name, this.pickedStarOrigin, document.getElementById('star-position').value, this.pickedStarClub, leagueTeams);
      await this.saveBeAStar();
      document.getElementById('btn-star-continue').classList.remove('hidden');
      this.showBeAStar();
    };

    document.getElementById('btn-intro-continue').onclick = async () => {
      SoundManager.click();
      const saved = await StorageManager.loadGame('ACTIVE_CAREER_V6');
      if (!saved) return this.toast('Save tidak ditemukan', 'error');
      GameEngine.state = saved;
      GameEngine.migrate();
      this.showGame();
      this.startSquadSync();
    };
    document.getElementById('btn-star-continue').onclick = async () => {
      SoundManager.click();
      const saved = await StorageManager.loadGame('ACTIVE_BE_A_STAR_V1');
      if (!saved || saved.mode !== 'BE_A_STAR') return this.toast('Save Be a Star tidak ditemukan.', 'error');
      this.starState = BeAStar.migrate(saved, this.starClubMarket);
      await this.saveBeAStar();
      this.showBeAStar();
    };

    document.getElementById('btn-intro-start').onclick = async () => {
      if (!this.pickedClub) return;
      SoundManager.whistle();
      const name = document.getElementById('input-manager-name').value.trim() || 'Manager';
      const btn = document.getElementById('btn-intro-start');
      btn.disabled = true;
      btn.textContent = 'Menyiapkan skuad...';
      try {
        await this.startCareerWithClub(this.pickedLeague, this.pickedClub, this.introMode, name);
      } catch (error) {
        console.error('Gagal memulai karier:', error);
        this.toast('Karier gagal dibuat. Coba pilih klub lagi.', 'error');
      } finally {
        btn.textContent = 'Mulai Karier';
        btn.disabled = !this.pickedClub;
      }
    };
  }

  static renderStarClubChoices() {
    const grid = document.getElementById('star-club-choices');
    const start = document.getElementById('btn-star-start');
    const leagueId = document.getElementById('star-league')?.value || 'IDN';
    const league = OnlineDataService.LEAGUES.find(item => item.id === leagueId);
    const tier = this.pickedStarOrigin === 'LEGACY' ? 1 : 2;
    if (!grid) return;
    const list = OnlineDataService.buildClubList(league, tier).sort((a, b) => b.reputation - a.reputation);
    if (list.length < 3) {
      grid.innerHTML = '<div class="club-empty">Database belum menyediakan tiga klub untuk liga ini.</div>';
      if (start) start.disabled = true;
      return;
    }
    const mid = Math.floor((list.length - 1) / 2);
    const picks = [list[0], list[mid], list[list.length - 1]].map(club => ({ ...club, leagueName: league.name }));
    const distinct = [...new Map(picks.map(club => [club.id, club])).values()];
    const tags = ['Tantangan tertinggi', 'Skuad seimbang', 'Peluang berkembang'];
    grid.innerHTML = distinct.map((club, index) => `
      <button type="button" class="star-club-choice ${this.pickedStarClub?.id === club.id ? 'active' : ''}" data-star-club-id="${this.escapeHTML(club.id)}">
        <img data-club="${this.escapeHTML(club.name)}" alt="" />
        <span class="star-club-choice-copy"><small>${tags[index]}</small><strong>${this.escapeHTML(club.name)}</strong><em>Kekuatan klub ${club.reputation} · ${tier === 1 ? 'Divisi utama' : (OnlineDataService.LEAGUE_PROFILES[leagueId]?.secondName || 'Divisi kedua')}</em></span>
        <span class="star-club-check">${this.pickedStarClub?.id === club.id ? 'DIPILIH' : 'PILIH'}</span>
      </button>`).join('');
    grid.querySelectorAll('[data-star-club-id]').forEach(button => {
      button.onclick = () => {
        SoundManager.click();
        this.pickedStarClub = distinct.find(club => club.id === button.dataset.starClubId) || null;
        grid.querySelectorAll('.star-club-choice').forEach(card => card.classList.toggle('active', card.dataset.starClubId === this.pickedStarClub?.id));
        grid.querySelectorAll('.star-club-check').forEach(label => { label.textContent = 'PILIH'; });
        button.querySelector('.star-club-check').textContent = 'DIPILIH';
        if (start) start.disabled = !this.pickedStarClub;
      };
    });
    if (start) start.disabled = !this.pickedStarClub || !distinct.some(club => club.id === this.pickedStarClub.id);
    const hydration = ImageService.hydrateAll(grid);
    if (hydration && typeof hydration.catch === 'function') hydration.catch(() => {});
  }

  static updateIntroModeUI() {
    const isStar = this.introMode === 'BE_A_STAR';
    const isTycoon = this.introMode === 'TYCOON';
    const fields = document.getElementById('intro-tycoon-fields');
    const clubs = document.getElementById('intro-clubs');
    const heading = document.querySelector('#intro-step-2 .intro-h');
    const start = document.getElementById('btn-intro-start');
    const nameLabel = document.getElementById('intro-name-label');
    const nameInput = document.getElementById('input-manager-name');
    const next = document.getElementById('btn-intro-next');
    if (nameLabel) nameLabel.textContent = isStar ? 'Nama Pemain' : 'Nama Manajer';
    if (nameInput) nameInput.placeholder = isStar ? 'cth: Pemain Muda' : 'cth: Ruben Amorim';
    if (next) next.textContent = isStar ? 'Lanjut: Pilih Klub & Posisi' : 'Lanjut: Pilih Klub';
    if (fields) fields.classList.toggle('hidden', !isTycoon);
    if (clubs) clubs.classList.toggle('hidden', isTycoon || isStar);
    if (heading) heading.textContent = isTycoon ? 'Buat Klub Baru' : 'Pilih Klub';
    if (start) start.textContent = isTycoon ? 'Buat Klub & Mulai' : 'Mulai Karier';
    if (isTycoon) this.updateTycoonClubPreview();
    else if (!this.pickedClub && start) start.disabled = true;
  }

  static updateTycoonClubPreview() {
    if (this.introMode !== 'TYCOON') return;
    const input = document.getElementById('input-tycoon-club-name');
    const start = document.getElementById('btn-intro-start');
    const name = input?.value.trim() || '';
    const league = this.pickedLeague || OnlineDataService.LEAGUES[Number(document.getElementById('intro-league')?.value || 0)];
    const tier = this.pickedTier === 2 ? 2 : 1;
    const current = tier === 2 ? (this.currentSecondClubs || []) : (this.currentTopClubs || []);
    const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const duplicate = !!name && current.some(c => normalize(c.name) === normalize(name));
    if (!name || name.length < 3 || duplicate || !league) {
      this.pickedClub = null;
      if (start) start.disabled = true;
      if (input) input.setCustomValidity(duplicate ? 'Nama klub sudah digunakan di kasta ini.' : name && name.length < 3 ? 'Nama klub minimal 3 karakter.' : '');
      if (input && duplicate) input.reportValidity();
      return;
    }
    if (input) input.setCustomValidity('');
    this.pickedClub = {
      id: `TYCOON_${league.id}_T${tier}_${normalize(name)}`,
      name, league: league.id, leagueId: league.id, tier,
      stadium: `Stadion ${name}`, logo: OnlineDataService.makeCrest(name),
      reputation: 45, budget: 50000000, custom: true, tycoon: true
    };
    if (start) start.disabled = false;
  }

  static async renderIntroClubs(leagueObj) {
    if (!leagueObj) return;
    const token = ++this.introLoadToken;
    this.pickedLeague = leagueObj;
    const grid = document.getElementById('intro-clubs');
    if (!grid) return;
    document.getElementById('btn-intro-start').disabled = true;
    grid.innerHTML = '<div class="club-loading">Menyiapkan daftar klub…</div>';
    try {
      try {
        const prefetch = ImageService.prefetchLeague(leagueObj.queries?.[0] || leagueObj.query);
        if (prefetch && typeof prefetch.catch === 'function') prefetch.catch(() => {});
      } catch (_) {}
      const [topResult, secondResult] = await Promise.allSettled([
        OnlineDataService.fetchClubsByLeague(leagueObj, 1),
        OnlineDataService.fetchClubsByLeague(leagueObj, 2)
      ]);
      if (token !== this.introLoadToken || this.pickedLeague !== leagueObj) return;
      const fallbackTop = OnlineDataService.buildClubList(leagueObj, 1);
      const fallbackSecond = OnlineDataService.buildClubList(leagueObj, 2);
      this.currentTopClubs = topResult.status === 'fulfilled' && Array.isArray(topResult.value) && topResult.value.length
        ? topResult.value : fallbackTop;
      this.currentSecondClubs = secondResult.status === 'fulfilled' && Array.isArray(secondResult.value) && secondResult.value.length
        ? secondResult.value : fallbackSecond;
      this.renderIntroClubGrid();
      this.updateTycoonClubPreview();
    } catch (error) {
      console.error('Daftar klub gagal dimuat:', error);
      if (token !== this.introLoadToken || this.pickedLeague !== leagueObj) return;
      this.currentTopClubs = OnlineDataService.buildClubList(leagueObj, 1);
      this.currentSecondClubs = OnlineDataService.buildClubList(leagueObj, 2);
      this.renderIntroClubGrid();
      this.updateTycoonClubPreview();
      if (!this.currentTopClubs.length && !this.currentSecondClubs.length) {
        grid.innerHTML = '<div class="club-empty">Daftar klub belum tersedia. <button type="button" class="link-btn" id="btn-retry-clubs">Coba lagi</button></div>';
        grid.querySelector('#btn-retry-clubs')?.addEventListener('click', () => this.renderIntroClubs(leagueObj));
      }
    }
  }

  static renderIntroClubGrid() {
    const grid = document.getElementById('intro-clubs');
    if (!grid || !this.pickedLeague) return;
    const list = this.pickedTier === 2 ? this.currentSecondClubs : this.currentTopClubs;
    this.currentClubs = Array.isArray(list) ? list : [];
    grid.innerHTML = '';
    if (!this.currentClubs.length) {
      grid.innerHTML = '<div class="club-empty">Belum ada klub pada kasta ini. Pilih liga atau kasta lain.</div>';
      document.getElementById('btn-intro-start').disabled = true;
      return;
    }
    try {
      const prefetch = ImageService.prefetchWikiClubs(this.currentClubs.map(c => c.name));
      if (prefetch && typeof prefetch.catch === 'function') prefetch.catch(() => {});
    } catch (_) {}
    this.currentClubs.forEach(club => {
      const card = document.createElement('button');
      card.className = 'intro-club';
      card.innerHTML = `
        <img data-club="${this.escapeHTML(club.name)}" alt="${this.escapeHTML(club.name)}" class="ic-crest" />
        <span class="ic-name">${this.escapeHTML(club.name)}</span>
        <span class="ic-meta">OVR ${club.reputation} · €${(club.budget / 1e6).toFixed(0)}M</span>`;
      card.onclick = () => {
        SoundManager.click();
        this.pickedClub = club;
        grid.querySelectorAll('.intro-club').forEach(x => x.classList.toggle('active', x === card));
        document.getElementById('btn-intro-start').disabled = false;
      };
      grid.appendChild(card);
    });
    if (this.introMode === 'TYCOON') this.updateTycoonClubPreview();
    try {
      const hydration = ImageService.hydrateAll(grid);
      if (hydration && typeof hydration.catch === 'function') hydration.catch(() => {});
    } catch (error) { console.warn('Logo klub memakai fallback:', error); }
  }

  static showGame() {
    document.getElementById('star-career').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    document.getElementById('intro-screen').classList.add('hidden');
    document.getElementById('app').classList.add('game-on');
    this.refreshAllScreens();
  }

  /** New Game: kembali ke layar intro (pilih mode Classic/Arcade, nama, klub). */
  static openNewGame() {
    const intro = document.getElementById('intro-screen');
    document.getElementById('star-career').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    document.getElementById('app').classList.remove('game-on', 'tactics-on', 'match-on');
    document.body.classList.remove('tactics-lock');
    intro.classList.remove('hidden');
    document.getElementById('intro-step-2').classList.add('hidden');
    document.getElementById('intro-step-star').classList.add('hidden');
    document.getElementById('intro-step-1').classList.remove('hidden');
    document.getElementById('btn-intro-cancel').classList.toggle('hidden', !GameEngine.state);
    const nameInput = document.getElementById('input-manager-name');
    if (!nameInput.value && GameEngine.state?.managerName) nameInput.value = GameEngine.state.managerName;
    this.pickedClub = null;
    this.updateIntroModeUI();
    document.getElementById('btn-intro-start').disabled = true;
    document.querySelectorAll('#intro-clubs .intro-club').forEach(x => x.classList.remove('active'));
  }

  static playGame() {
    if (!GameEngine.state) return this.openNewGame();
    this.switchTab('tab-tactics');
  }

  static async saveBeAStar() {
    if (!this.starState) return;
    await StorageManager.saveGame('ACTIVE_BE_A_STAR_V1', this.starState);
  }

  static showBeAStar() {
    document.getElementById('app').classList.add('hidden');
    const screen = document.getElementById('star-career');
    screen.classList.remove('hidden');
    this.renderBeAStar();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  static leaveBeAStar() {
    document.getElementById('star-career').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    if (GameEngine.state) this.showGame();
    else this.openNewGame();
  }

  static async handleBeAStarAction(action, value = '') {
    const st = this.starState;
    if (!st) return;
    if (action === 'exit') return this.leaveBeAStar();
    if (st.activeMatch && action !== 'match-choice') {
      st.feedback = 'Selesaikan tiga momen pertandingan sebelum memilih aktivitas lain.';
      await this.saveBeAStar();
      this.renderBeAStar();
      return;
    }
    if (st.pendingEvent && action !== 'event-choice') {
      st.feedback = 'Pilih respons untuk peristiwa karier yang sedang menunggu.';
      await this.saveBeAStar();
      this.renderBeAStar();
      return;
    }
    let result = { ok: false, text: 'Aksi tidak tersedia.' };
    if (action === 'play') result = BeAStar.beginMatch(st);
    else if (action === 'match-choice') result = BeAStar.chooseMatchOption(st, value);
    else if (action === 'event-choice') result = BeAStar.resolveCareerEvent(st, value);
    else if (action === 'accept-transfer') result = BeAStar.acceptTransfer(st, value, this.starClubMarket);
    else if (action === 'decline-transfer') { st.transferOffers = []; st.feedback = 'Kamu bertahan di klub saat ini dan fokus ke musim baru.'; result = { ok: true, text: st.feedback }; }
    else if (action === 'train') result = BeAStar.train(st, value);
    else if (action === 'work') result = BeAStar.work(st);
    else if (action === 'rest') result = BeAStar.rest(st, value);
    else if (action === 'media') result = BeAStar.media(st, value);
    else if (action === 'sponsor') result = BeAStar.signSponsor(st);
    else if (action === 'skill') result = BeAStar.allocateSkill(st, value);
    else if (action === 'buy-asset') result = Lifestyle.buy(st, value, 'BE_A_STAR');
    else if (action === 'donate') result = Lifestyle.donate(st, Number(value), 'BE_A_STAR');
    else if (action === 'pay-bill') result = BeAStar.payBill(st);
    else if (action === 'extend-bill') result = BeAStar.extendBill(st);
    else if (action === 'pay-bill-debt') result = BeAStar.payBillDebt(st);
    else if (action === 'retire') {
      if (st.age < 34) result = { ok: false, text: 'Opsi pensiun terbuka mulai usia 34 tahun.' };
      else result = { ok: true, text: BeAStar.retire(st) };
    }
    if (!result.ok) st.feedback = result.text;
    if (result.ok && (action === 'buy-asset' || action === 'donate')) BeAStar.updateSponsorOffer(st);
    if (result.ok && result.seasonSummary) st.transferOffers = BeAStar.buildTransferOffers(st, this.starClubMarket);
    await this.saveBeAStar();
    this.renderBeAStar();
  }

  static renderBeAStar() {
    const root = document.getElementById('star-career');
    const st = this.starState;
    if (!root || !st) return;
    Lifestyle.ensure(st, 'BE_A_STAR');
    const esc = value => this.escapeHTML(value ?? '');
    const positionNames = { GK: 'Penjaga Gawang', CB: 'Bek Tengah', FB: 'Bek Sayap', M: 'Gelandang', F: 'Penyerang' };
    const originNames = { ZERO: 'Berjuang dari Nol', SSB: 'Alumni SSB', LEGACY: 'Keturunan Pemain Ternama' };
    const awardGoals = {
      GK: ['Golden Glove: 5 clean sheet + 34 penyelamatan', "Ballon d'Or: 6 clean sheet + 45 penyelamatan + rating 7,25"],
      CB: ['Defender of the Season: 5 clean sheet + 20 tekel', "Ballon d'Or: 6 clean sheet + 24 tekel + rating 7,25"],
      FB: ['Full-back of the Season: 4 assist + 16 tekel', "Ballon d'Or: 5 assist + 4 clean sheet + rating 7,25"],
      M: ['Midfielder of the Season: 5 assist + 14 kontribusi', "Ballon d'Or: 6 assist + 16 kontribusi + rating 7,25"],
      F: [`Golden Boot / top skor liga: ${BeAStar.goldenBootTarget(st)} gol`, `Ballon d'Or: ${BeAStar.goldenBootTarget(st) + 4} gol + rating 7,25`]
    }[st.position];
    const overall = BeAStar.overall(st);
    const avg = BeAStar.seasonAverage(st);
    const stats = st.stats || BeAStar.emptyStats();
    const career = st.careerStats || BeAStar.emptyStats();
    const contributionLabel = { GK: 'Penyelamatan + clean sheet', CB: 'Tekel + duel udara + clean sheet', FB: 'Tekel + assist + clean sheet', M: 'Gol + assist + kontribusi tengah', F: 'Gol + assist' }[st.position];
    const statCards = st.position === 'GK'
      ? [['PENYELAMATAN', stats.saves], ['CLEAN SHEET', stats.cleanSheets], ['RATING', avg ? avg.toFixed(2) : '—'], ['KONTRIBUSI', stats.contributions]]
      : st.position === 'CB'
        ? [['TEKEL', stats.tackles], ['DUEL UDARA', stats.headers], ['CLEAN SHEET', stats.cleanSheets], ['RATING', avg ? avg.toFixed(2) : '—']]
        : st.position === 'FB'
          ? [['ASSIST', stats.assists], ['TEKEL', stats.tackles], ['CLEAN SHEET', stats.cleanSheets], ['RATING', avg ? avg.toFixed(2) : '—']]
          : [['GOL', stats.goals], ['ASSIST', stats.assists], ['KONTRIBUSI', stats.contributions], ['RATING', avg ? avg.toFixed(2) : '—']];
    const missionMarkup = (st.missions || []).map(mission => {
      const pct = Math.min(100, Math.round((mission.progress / mission.target) * 100));
      const lane = mission.lane === 'POSITION' ? 'TARGET POSISI' : mission.lane === 'CAREER' ? 'PERJALANAN' : 'TANTANGAN';
      return `<article class="star-mission"><div class="star-mission-top"><span>${lane}</span><b>+${mission.reward.points} skill · €${mission.reward.cash}</b></div><strong>${esc(mission.title)}</strong><p>${esc(mission.detail)}</p><div class="star-progress"><i style="width:${pct}%"></i></div><small>${mission.progress} / ${mission.target}</small></article>`;
    }).join('');
    const skillMarkup = Object.entries(BeAStar.ATTRS).map(([key, label]) => `<div class="star-skill"><span>${label}</span><div class="star-skill-bar"><i style="width:${st.skills[key]}%"></i></div><b>${st.skills[key]}</b><button type="button" data-star-action="skill" data-star-value="${key}" ${st.skillPoints <= 0 || st.skills[key] >= 99 || st.retired || st.activeMatch || st.pendingEvent ? 'disabled' : ''}>+</button></div>`).join('');
    const lastMatch = st.matchHistory?.[0];
    const recentMatches = (st.matchHistory || []).slice(0, 5).map(match => `<div class="star-history-row"><span class="star-result ${match.result.toLowerCase()}">${match.result}</span><strong>${esc(match.opponent)}</strong><span>${match.score}</span><b>${match.rating.toFixed(1)}</b></div>`).join('') || '<div class="star-empty">Pertandingan pertamamu menunggu.</div>';
    const awardMarkup = (st.awardHistory || []).slice(-6).reverse().map(award => `<div class="star-award"><span>🏅</span><div><strong>${esc(award.name)}</strong><small>${esc(award.season)}</small></div></div>`).join('') || '<div class="star-empty">Penghargaan karier akan muncul setelah musim berakhir.</div>';
    const offerMarkup = st.sponsorOffer
      ? `<div class="star-sponsor-offer"><span>TAWARAN SPONSOR</span><strong>${esc(st.sponsorOffer.name)}</strong><small>Bonus tanda tangan €${st.sponsorOffer.signing} · €${st.sponsorOffer.bonus} per laga</small><button type="button" class="star-btn green" data-star-action="sponsor" ${st.activeMatch || st.pendingEvent ? 'disabled' : ''}>Tanda Tangani</button></div>`
      : st.sponsor ? `<div class="star-sponsor-current"><span>SPONSOR AKTIF</span><strong>${esc(st.sponsor.name)}</strong><small>Bonus €${st.sponsor.bonus} setiap laga</small></div>`
        : '<div class="star-empty">Ikuti media dan tampil bagus untuk membuka sponsor pertamamu.</div>';
    const matchScene = st.activeMatch?.scenes?.[st.activeMatch.sceneIndex];
    const matchMarkup = matchScene ? `<section class="star-story-card star-live-match"><div class="star-story-eyebrow">PERTANDINGAN ${st.activeMatch.week} · MOMEN ${st.activeMatch.sceneIndex + 1} DARI ${st.activeMatch.scenes.length}</div><h2>${esc(matchScene.title)}</h2><p>${esc(matchScene.prompt)}</p><div class="star-story-choices">${matchScene.choices.map((choice, index) => `<button type="button" data-star-action="match-choice" data-star-value="${index}"><strong>${esc(choice[1])}</strong><small>${choice[0] === 'safe' ? 'Lebih aman dan hemat stamina' : choice[0] === 'brave' ? 'Risiko tinggi, peluang besar' : 'Buka ruang untuk tim dan naikkan rating'}</small></button>`).join('')}</div></section>` : '';
    const eventMarkup = st.pendingEvent ? `<section class="star-story-card star-career-event"><div class="star-story-eyebrow">PILIHAN KARIER</div><h2>${esc(st.pendingEvent.title)}</h2><p>${esc(st.pendingEvent.story)}</p><div class="star-story-choices">${st.pendingEvent.choices.map((choice, index) => `<button type="button" data-star-action="event-choice" data-star-value="${index}"><strong>${esc(choice.title)}</strong><small>${esc(choice.detail)}</small></button>`).join('')}</div></section>` : '';
    const transferMarkup = st.transferOffers?.length ? `<section class="star-panel star-transfer-panel"><div class="star-panel-heading"><div><span>BURSA TRANSFER · MUSIM BARU</span><h2>Klub sungguhan mengirim tawaran</h2></div><b>${st.transferOffers.length} <small>TAWARAN</small></b></div><p class="star-panel-copy">OVR, rating musim, eksposur, dan penghargaan menentukan level klub yang tertarik. Tawaran dari Eropa terbuka seiring reputasimu naik.</p><div class="star-transfer-list">${st.transferOffers.map(offer => `<article class="star-transfer-card"><div><strong>${esc(offer.name)}</strong><span>${esc(offer.leagueName || offer.leagueId)} · ${offer.tier === 1 ? 'Divisi utama' : 'Divisi kedua'} · kekuatan ${offer.reputation} · minat ${offer.interest}% · gaji €${Number(offer.salary || 0).toLocaleString('id-ID')}/laga</span></div><button type="button" class="star-btn green" data-star-action="accept-transfer" data-star-value="${this.escapeHTML(offer.offerId)}" ${st.pendingEvent ? 'disabled' : ''}>Terima</button></article>`).join('')}</div><button type="button" class="star-btn star-decline-transfer" data-star-action="decline-transfer" ${st.pendingEvent ? 'disabled' : ''}>Tolak semua dan bertahan</button></section>` : '';
    const workAllowed = st.origin === 'ZERO' && st.tier === 2;
    const workButton = workAllowed ? `<button class="star-btn amber" data-star-action="work" ${st.retired || st.activeMatch || st.pendingEvent || st.lastWorkAt === st.playedThisSeason + 1 ? 'disabled' : ''}>💼 Kerja Sampingan</button>` : '';
    const mediaLocked = st.retired || st.activeMatch || st.pendingEvent || st.lastMediaAt === st.playedThisSeason + 1;
    const lifestyleMarkup = this.renderLifestyleMarkup(st, 'BE_A_STAR', 'star');
    const billItems = st.origin === 'ZERO' ? (st.pendingBill?.items || BeAStar.monthlyBillItems(st)) : [];
    const nextBillIn = 3 - (Number(st.careerMatches || 0) % 3);
    const billAmount = st.pendingBill?.amount || billItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const billMarkup = st.origin === 'ZERO' ? `<section class="star-panel star-bill-panel"><div class="star-panel-heading"><div><span>BIAYA HIDUP</span><h2>${st.pendingBill ? `Tagihan bulan ${st.pendingBill.cycle}` : 'Tagihan rutin karier'}</h2></div><b>€${Number(billAmount || 0).toLocaleString('id-ID')} <small>${st.pendingBill ? 'JATUH TEMPO' : 'TAGIHAN BULANAN'}</small></b></div><p class="star-panel-copy">Latar berjuang dari nol menanggung biaya hidup tiap tiga laga. Tagihan wajib dibayar atau ditunda dengan denda sebelum laga berikutnya.</p><div class="star-bill-list">${billItems.map(item => `<div><span>${this.escapeHTML(item.label)}</span><b>€${Number(item.amount).toLocaleString('id-ID')}</b></div>`).join('')}</div>${st.pendingBill ? `<div class="star-bill-actions"><button type="button" class="star-btn green" data-star-action="pay-bill" ${st.cash < st.pendingBill.amount ? 'disabled' : ''}>Bayar €${st.pendingBill.amount.toLocaleString('id-ID')}</button><button type="button" class="star-btn amber" data-star-action="extend-bill">Ajukan tenggang (+10% denda)</button></div>` : `<p class="star-bill-next">Tagihan berikutnya dalam ${nextBillIn} laga.</p>`}${st.billDebt ? `<div class="star-bill-debt"><span>Tunggakan termasuk denda: €${Number(st.billDebt).toLocaleString('id-ID')}</span><button type="button" class="star-btn" data-star-action="pay-bill-debt" ${st.cash <= 0 ? 'disabled' : ''}>Bayar tunggakan dari saldo</button></div>` : ''}</section>` : '';
    const summary = st.seasonSummary ? `<div class="star-season-note"><b>Musim ${esc(st.seasonSummary.season)} selesai</b><span>Rating ${st.seasonSummary.averageRating} · ${st.seasonSummary.wins} menang · ${st.seasonSummary.promotionQualified ? 'performa membuka jalan ke kasta utama' : 'musim baru dimulai'}</span>${st.seasonSummary.awards?.length ? `<small>Penghargaan: ${esc(st.seasonSummary.awards.join(', '))}</small>` : ''}</div>` : '';
    root.innerHTML = `
      <header class="star-topbar"><button type="button" class="star-back" data-star-action="exit">← Keluar</button><div class="star-brand"><span>🌟</span><div><small>PLAYER CAREER</small><strong>BE A STAR</strong></div></div><div class="star-top-meta">MUSIM <b>${esc(st.season)}</b></div></header>
      <main class="star-layout">
        <section class="star-hero"><div class="star-hero-copy"><span class="star-eyebrow"><img class="star-team-crest" data-club="${esc(st.clubName)}" alt="" /> KARIER PEMAIN · ${esc(originNames[st.origin])}</span><h1>${esc(st.playerName)}</h1><p>${esc(positionNames[st.position])} · ${st.age} tahun · ${esc(st.clubName)} · ${esc(st.leagueName || st.leagueId)}</p><div class="star-tags"><span>KASTA ${st.tier}</span><span>OVR ${overall}</span><span>${st.careerMatches} laga karier</span></div></div><div class="star-hero-rating"><b>${overall}</b><span>OVR</span></div><div class="star-energy-wrap"><div><span>ENERGI</span><b>${st.energy}%</b></div><div class="star-energy"><i style="width:${st.energy}%"></i></div><div class="star-pressure-line"><span>TEKANAN</span><i><b style="width:${st.pressure}%"></b></i><strong>${st.pressure}%</strong><span>MEDIA ${st.mediaExposure}%</span></div></div></section>
        <div class="star-economy"><div><span>UANG</span><b>€${st.cash.toLocaleString('id-ID')}</b></div><div><span>POIN SKILL</span><b>${st.skillPoints}</b></div><div><span>MENANG KARIER</span><b>${st.careerWins}</b></div><div><span>SPONSOR</span><b>${st.sponsor ? esc(st.sponsor.name) : 'Belum ada'}</b></div></div>
        ${matchMarkup}${eventMarkup}${transferMarkup}${billMarkup}
        ${summary}
        ${st.retired ? `<div class="star-season-note retired"><b>Karier telah berakhir</b><span>${esc(st.feedback)}</span></div>` : ''}
        <div class="star-main-grid"><div class="star-main-column">
          <section class="star-panel"><div class="star-panel-heading"><div><span>PERJALANAN MUSIM INI</span><h2>${stats.matches} / ${BeAStar.MATCHES_PER_SEASON} pertandingan</h2></div><b>${avg ? avg.toFixed(2) : '—'} <small>RATING</small></b></div><div class="star-stat-grid">${statCards.map(([label, value]) => `<div><span>${label}</span><b>${value}</b></div>`).join('')}</div><p class="star-role-note">Kontribusi ${esc(positionNames[st.position])}: ${contributionLabel}. Misi dan penghargaan mengikuti peran ini.</p><div class="star-action-grid"><button class="star-btn green" data-star-action="play" ${st.retired || st.activeMatch || st.pendingEvent || st.transferOffers?.length || st.pendingBill || st.energy < 20 ? 'disabled' : ''}>⚽ Persiapkan Laga</button>${workButton}</div><p class="star-feedback">${esc(st.feedback)}</p>${lastMatch ? `<div class="star-last-match"><span>PERTANDINGAN TERAKHIR</span><b>${esc(lastMatch.opponent)} · ${lastMatch.score}</b><small>Rating ${lastMatch.rating} · ${lastMatch.goals} gol · ${lastMatch.assists} assist · ${lastMatch.contributions} kontribusi</small>${lastMatch.decisions?.length ? `<small>Pilihanmu: ${esc(lastMatch.decisions.join(' · '))}</small>` : ''}</div>` : ''}</section>
          <section class="star-panel"><div class="star-panel-heading"><div><span>RENCANA PEKAN</span><h2>Latihan dan pemulihan punya konsekuensi</h2></div></div><div class="star-routine-columns"><div><strong>Program latihan</strong><button class="star-choice-mini" data-star-action="train" data-star-value="technical" ${st.retired || st.activeMatch || st.pendingEvent || st.lastTrainingAt === st.playedThisSeason + 1 ? 'disabled' : ''}><b>Teknik</b><small>-14 energi · +1 poin · sedikit eksposur</small></button><button class="star-choice-mini" data-star-action="train" data-star-value="physical" ${st.retired || st.activeMatch || st.pendingEvent || st.lastTrainingAt === st.playedThisSeason + 1 ? 'disabled' : ''}><b>Fisik intensif</b><small>-24 energi · +2 poin · tekanan naik</small></button><button class="star-choice-mini" data-star-action="train" data-star-value="tactical" ${st.retired || st.activeMatch || st.pendingEvent || st.lastTrainingAt === st.playedThisSeason + 1 ? 'disabled' : ''}><b>Analisis taktik</b><small>-8 energi · +1 poin · tekanan turun</small></button></div><div><strong>Pemulihan</strong><button class="star-choice-mini" data-star-action="rest" data-star-value="full" ${st.retired || st.activeMatch || st.pendingEvent || (st.lastRestAt === st.playedThisSeason + 1 && st.energy >= 20) ? 'disabled' : ''}><b>Istirahat penuh</b><small>+34 energi · tekanan turun</small></button><button class="star-choice-mini" data-star-action="rest" data-star-value="physio" ${st.retired || st.activeMatch || st.pendingEvent || (st.lastRestAt === st.playedThisSeason + 1 && st.energy >= 20) || st.cash < 150 ? 'disabled' : ''}><b>Fisioterapi</b><small>€150 · +55 energi</small></button><button class="star-choice-mini" data-star-action="rest" data-star-value="walk" ${st.retired || st.activeMatch || st.pendingEvent || (st.lastRestAt === st.playedThisSeason + 1 && st.energy >= 20) ? 'disabled' : ''}><b>Jalan santai</b><small>+22 energi · tekanan turun banyak</small></button></div></div></section>
          <section class="star-panel"><div class="star-panel-heading"><div><span>RUTINITAS & SOROTAN</span><h2>Bangun reputasimu</h2></div></div><p class="star-panel-copy">Pilihan media memengaruhi eksposur dan tekanan. Tidak ada pekan yang harus dijalani dengan cara sama.</p><div class="star-action-grid"><button class="star-btn" data-star-action="media" data-star-value="humble" ${mediaLocked ? 'disabled' : ''}>🎙️ Rendah hati <small>+media · tekanan turun</small></button><button class="star-btn" data-star-action="media" data-star-value="team" ${mediaLocked ? 'disabled' : ''}>🤝 Bicara soal tim <small>eksposur seimbang</small></button><button class="star-btn" data-star-action="media" data-star-value="bold" ${mediaLocked ? 'disabled' : ''}>🔥 Pasang target <small>lebih disorot · tekanan naik</small></button></div>${offerMarkup}</section>
          <section class="star-panel"><div class="star-panel-heading"><div><span>TANTANGAN DINAMIS</span><h2>Target berikutnya</h2></div><b>${st.challengeCount} <small>SELESAI</small></b></div><div class="star-mission-list">${missionMarkup}</div></section>
        </div><aside class="star-side-column">
          <section class="star-panel"><div class="star-panel-heading"><div><span>SKILL PEMAIN</span><h2>Tentukan perkembangan</h2></div><b>${st.skillPoints} <small>POIN</small></b></div><p class="star-panel-copy">Pilih sendiri atribut yang naik. Latihan memberi poin; keputusan laga dan cerita menentukan performa serta reputasimu.</p><div class="star-skill-list">${skillMarkup}</div></section>
          <section class="star-panel"><div class="star-panel-heading"><div><span>JEJAK MUSIM INI</span><h2>Hasil pertandingan</h2></div></div><div class="star-history">${recentMatches}</div></section>
          <section class="star-panel"><div class="star-panel-heading"><div><span>CATATAN SEPANJANG KARIER</span><h2>${career.matches} penampilan</h2></div><b>${career.contributions} <small>KONTRIBUSI</small></b></div><div class="star-career-records"><div><span>Gol</span><b>${career.goals}</b></div><div><span>Assist</span><b>${career.assists}</b></div><div><span>Penyelamatan</span><b>${career.saves}</b></div><div><span>Clean sheet</span><b>${career.cleanSheets}</b></div><div><span>Menang</span><b>${career.wins}</b></div><div><span>Tekel</span><b>${career.tackles}</b></div></div></section>
          <section class="star-panel"><div class="star-panel-heading"><div><span>LEMARI PENGHARGAAN</span><h2>Pengakuan karier</h2></div></div><div class="star-award-list">${awardMarkup}</div><div class="star-award-targets"><strong>TARGET POSISIMU</strong>${awardGoals.map(goal => `<span>${esc(goal)}</span>`).join('')}<span>Ballon d'Or terbuka di divisi utama Eropa.</span></div></section>
          ${lifestyleMarkup}
          ${st.age >= 34 && !st.retired ? '<button class="star-btn retire" data-star-action="retire">Akhiri karier / pensiun</button>' : ''}
        </aside></div>
      </main>`;
    const logoHydration = ImageService.hydrateAll(root);
    if (logoHydration && typeof logoHydration.catch === 'function') logoHydration.catch(() => {});
  }

  static async startCareerWithClub(leagueObj, club, mode, managerName = 'Manager') {
    let squad = [];
    let competitionClub = club;
    let clubs = this.currentClubs || [];
    let tier1Clubs = [...(this.currentTopClubs || [])];
    let tier2Clubs = [...(this.currentSecondClubs || [])];
    const tier = this.pickedTier === 2 ? 2 : 1;

    if (mode === 'TYCOON') {
      const normalized = String(club.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      competitionClub = {
        ...club, id: `TYCOON_${leagueObj.id}_T${tier}_${normalized}`,
        league: leagueObj.id, leagueId: leagueObj.id, tier,
        stadium: club.stadium || `Stadion ${club.name}`,
        logo: OnlineDataService.makeCrest(club.name),
        reputation: 45, budget: 50000000, custom: true, tycoon: true
      };
      clubs = [...(tier === 2 ? tier2Clubs : tier1Clubs), competitionClub];
      if (tier === 2) tier2Clubs.push(competitionClub);
      else tier1Clubs.push(competitionClub);
    } else {
      squad = await OnlineDataService.fetchClubSquad2026(club.id, club.name, club.reputation, leagueObj.id);
      this.prepareSquadImages(squad, club.name);
    }

    GameEngine.createNewCareer({
      mode, league: leagueObj, club: competitionClub, clubs, squad,
      tier1Clubs, tier2Clubs, tier
    });
    GameEngine.state.managerName = managerName;
    if (mode === 'TYCOON') this.lastSearch = OnlineDataService.getTycoonFreeAgents(leagueObj.id);
    else this.lastSearch = [];
    this.selectedSwapIndex = null;
    this.matchResult = null;
    await StorageManager.saveGame('ACTIVE_CAREER_V6', GameEngine.state);
    this.showGame();
    this.refreshAllScreens();
    if (mode === 'TYCOON') this.renderTransferResults();
    this.switchTab(mode === 'TYCOON' ? 'tab-club' : 'tab-home');
    this.startSquadSync();
  }

  /* ---------------- DATA UMUR (Wiki Data Engine) ---------------- */
  /** Prioritas 1: pemain klub pengguna + liga yang sedang dimainkan. Hanya yang belum punya tanggal lahir terverifikasi. */
  static queueAgeSync() {
    const st = GameEngine.state;
    if (!st) return;
    PlayerData.request(st.squad, 1, () => st.clubName);
    PlayerData.request(st.leaguePlayers, 1, (p) => p.clubName);
  }

  /** Skuad asli 2026/27 semua klub di kompetisi aktif (Wikidata). Klub pengguna lebih dulu; hasil dicache. */
  static startSquadSync() {
    const st = GameEngine.state;
    if (!st) return;
    const clubs = [...(st.clubs || [])].sort((a, b) => (b.id === st.clubId) - (a.id === st.clubId));
    const queued = SquadSync.syncClubs(clubs.map(c => ({ ...c, leagueId: c.leagueId || c.league || st.leagueId })), 1);
    if (!queued && !SquadSync.size) this.queueAgeSync();          // semua sudah ada di cache: langsung lengkapi umur
  }

  static onSquadSynced(club, mode) {
    if (mode === 'synced' && GameEngine.refreshClubFromSync(club.id)) {
      this.persist();
      if (document.getElementById('tab-competitions')?.classList.contains('active')) this.renderStandingsScreen();
    }
  }

  static onSquadSyncIdle() {
    this.queueAgeSync();                                          // sisa pemain yang belum punya tanggal lahir
  }

  static onAgeResolved(rec) {
    const st = GameEngine.state;
    let changed = false;
    const apply = (list) => (list || []).forEach(p => {
      if (PlayerData.nameKey(p.name) === rec.key && PlayerData.applyRecord(p, rec)) changed = true;
    });
    apply(st?.squad); apply(st?.leaguePlayers); apply(this.lastSearch);
    const reg = st?.registry?.players?.[rec.key];
    if (reg) PlayerData.applyRecord(reg, rec);
    if (!changed) return;
    clearTimeout(this._ageT);
    this._ageT = setTimeout(() => {
      this.persist();
      if (document.getElementById('tab-squad')?.classList.contains('active')) this.renderSquadScreen();
      if (document.getElementById('tab-club')?.classList.contains('active')) this.renderTransferResults();
    }, 500);
  }

  static ageText(p) { return `Age: ${PlayerData.ageLabel(p)}`; }

  static starsText(n) { return `${Number(n).toFixed(1)}`; }

  /* ---------------- FOKUS LATIHAN & SCOUTING ---------------- */
  static openFocusModal(id) {
    const st = GameEngine.state;
    const p = st?.squad.find(x => x.id === id);
    const modal = document.getElementById('focus-modal');
    if (!p || !modal) return;
    this.focusPlayerId = id;
    document.getElementById('focus-title').textContent = p.name;
    document.getElementById('focus-sub').textContent =
      `${p.position} · ${this.ageText(p)} · OVR ${p.overall}${p.academy ? ' · Akademi' : ''}`;
    const w = POS_WEIGHTS[p.position] || POS_WEIGHTS.M;
    document.getElementById('focus-attrs').innerHTML = ATTRS.map(a => `
      <div class="fa-row ${p.trainingFocus === a ? 'on' : ''}">
        <span>${ATTR_LABEL[a]}</span>
        <div class="fa-bar"><i style="width:${Math.round(p.attributes?.[a] || 0)}%"></i></div>
        <b>${Math.round(p.attributes?.[a] || 0)}</b>
      </div>`).join('');
    document.getElementById('focus-options').innerHTML = ATTRS.map(a => `
      <button type="button" class="focus-opt ${p.trainingFocus === a ? 'active' : ''}" data-focus="${a}">
        ${ATTR_LABEL[a]}${w[a] >= 0.2 ? ' <em>kunci</em>' : ''}
      </button>`).join('');
    document.getElementById('focus-all').textContent = `Terapkan ke semua ${p.position}`;
    const scoutBtn = document.getElementById('focus-scout');
    const scouted = p.scout && p.scout.season === st.season;
    scoutBtn.textContent = scouted
      ? `Potensi (perkiraan): ${this.starsText(p.scout.stars)} / 5`
      : `Scout potensi (${this.fmtM(PlayerLife.SCOUT_COST)})`;
    scoutBtn.disabled = !!scouted;
    const hist = (p.history || []).slice(-6).reverse();
    document.getElementById('focus-history').innerHTML = hist.length
      ? `<div class="fh-title">Riwayat musim</div>` + hist.map(h =>
        `<div class="fh-row"><span>${h.season}</span><span>OVR ${h.overall}</span><span>${h.apps} laga · ${h.goals}G ${h.assists}A</span></div>`).join('')
      : '<div class="fh-title">Belum ada riwayat musim.</div>';
    modal.classList.remove('hidden');
  }

  static handleFocusPick(focus) {
    const st = GameEngine.state;
    const p = st?.squad.find(x => x.id === this.focusPlayerId);
    if (!p || !PlayerLife.setFocus(p, focus)) return;
    SoundManager.click();
    this.persist();
    this.openFocusModal(p.id);
    this.renderSquadScreen();
  }

  /** Terapkan fokus pemain ini ke semua pemain dengan posisi yang sama. */
  static handleFocusAll() {
    const st = GameEngine.state;
    const p = st?.squad.find(x => x.id === this.focusPlayerId);
    if (!p) return;
    let n = 0;
    st.squad.forEach(q => { if (q.position === p.position && PlayerLife.setFocus(q, p.trainingFocus)) n++; });
    SoundManager.click();
    this.persist();
    this.renderSquadScreen();
    this.toast(`Fokus ${ATTR_LABEL[p.trainingFocus]} diterapkan ke ${n} pemain ${p.position}.`, 'ok');
  }

  static handleScout() {
    const st = GameEngine.state;
    const p = st?.squad.find(x => x.id === this.focusPlayerId);
    if (!p) return;
    const res = PlayerLife.scout(st, p);
    if (!res.ok) return this.toast(res.reason, 'error');
    SoundManager.coin();
    this.persist();
    this.renderTopAndHome();
    this.openFocusModal(p.id);
    this.renderSquadScreen();
  }

  /* ---------------- LAPORAN PERKEMBANGAN MUSIM ---------------- */
  static showLifeReport(report) {
    const modal = document.getElementById('life-modal');
    if (!modal || !report) return;
    this.lifeTab = 'growth';
    this._lifeReport = report;
    this.renderLifeReport();
    modal.classList.remove('hidden');
  }

  static renderLifeReport() {
    const r = this._lifeReport;
    const st = GameEngine.state;
    if (!r) return;
    const tabs = [
      { k: 'growth', l: `Naik (${r.growth.length})` }, { k: 'decline', l: `Turun (${r.decline.length})` },
      { k: 'retired', l: `Pensiun (${r.retired.length})` }, { k: 'academy', l: `Akademi (${r.academy.length})` }
    ];
    document.getElementById('life-title').textContent = `Laporan Pemain ${r.season}`;
    document.getElementById('life-tabs').innerHTML = tabs.map(t =>
      `<button type="button" class="season-tab ${this.lifeTab === t.k ? 'active' : ''}" data-life-tab="${t.k}">${t.l}</button>`).join('');
    const row = (a, b, c) => `<div class="life-row"><b>${this.escapeHTML(a)}</b><span>${b}</span><strong>${c}</strong></div>`;
    const reportAge = (age) => Number.isFinite(age) ? `${age} th` : 'Usia —';
    let html = '';
    if (this.lifeTab === 'growth') html = r.growth.map(x => row(x.name, `${x.position} · ${reportAge(x.age)}`, `${x.from} → ${x.to}`)).join('');
    if (this.lifeTab === 'decline') html = r.decline.map(x => row(x.name, `${x.position} · ${reportAge(x.age)}`, `${x.from} → ${x.to}`)).join('');
    if (this.lifeTab === 'retired') {
      html = r.retired.map(x => row(x.name, `${x.position} · ${reportAge(x.age)}`, `OVR ${x.overall}`)).join('');
      const old = (st?.retiredPlayers || []).filter(x => x.season !== r.season).slice(-8).reverse();
      if (old.length) html += `<div class="fh-title">Pensiunan sebelumnya</div>` + old.map(x => row(x.name, `${x.season}`, `${x.position}`)).join('');
    }
    if (this.lifeTab === 'academy') html = r.academy.map(x => row(x.name, `${x.position} · ${reportAge(x.age)}`, `OVR ${x.overall}`)).join('');
    const empty = { growth: 'Tidak ada pemain yang naik signifikan.', decline: 'Tidak ada penurunan signifikan.',
      retired: 'Tidak ada pemain yang pensiun musim ini.', academy: 'Skuad penuh, tidak ada lulusan akademi.' }[this.lifeTab];
    const inj = this.lifeTab === 'decline' && r.injuries.length
      ? `<div class="fh-title">Cedera berat</div>` + r.injuries.map(x => row(x.name, 'cedera panjang', `${x.weeks} pekan`)).join('') : '';
    document.getElementById('life-body').innerHTML = (html || `<div class="season-empty">${empty}</div>`) + inj;
  }

  static refreshAllScreens() {
    this.renderTopAndHome();
    this.renderLineupScreen();
    this.renderSquadScreen();
    this.prepareMatchScreen();
    this.renderStandingsScreen();
    this.renderClubFinanceScreen();
    this.renderProfileScreen();
  }

  /* ---------------- TOP BAR & HOME ---------------- */
  static renderTopAndHome() {
    const st = GameEngine.state;
    if (!st) return;
    const opp = GameEngine.getCurrentOpponent();

    document.getElementById('ui-budget-text').textContent = this.fmtM(st.budget);
    document.getElementById('ui-wage-text').textContent = `€${(GameEngine.getWeeklyWages() / 1e6).toFixed(2)}M`;
    document.getElementById('bar-club-name').textContent = st.clubName;
    document.getElementById('bar-manager').textContent = st.managerName || 'Manager';
    document.getElementById('bar-league-name').innerHTML = this.escapeHTML(st.leagueName).replace(' ', '<br>');
    ImageService.hydrateLeague(document.getElementById('bar-league-logo'), st.mode === 'ARCADE' ? 'UCL' : (st.leagueId || 'ENG'), st.mode === 'ARCADE' ? 1 : (st.tier === 2 ? 2 : 1));
    document.getElementById('bar-rank').textContent = GameEngine.getUserRank();
    ImageService.hydrateClub(document.getElementById('bar-club-logo'), st.clubName);
    document.getElementById('hero-sub').textContent =
      st.seasonFinished
        ? `Musim ${st.season} selesai · ${st.trophies || 0} trofi`
        : `Musim ${st.season} · ${GameEngine.getStageLabel()}`;

    const nmHome = document.getElementById('nm-home-logo');
    const nmAway = document.getElementById('nm-away-logo');
    ImageService.hydrateClub(nmHome, st.clubName);

    if (st.seasonFinished) {
      nmAway.removeAttribute('data-club');
      nmAway.src = OnlineDataService.makeCrest('Selesai');
      document.getElementById('nm-comp-text').textContent = 'Musim telah berakhir';
      document.getElementById('nm-names-text').textContent = 'Buka Kompetisi untuk memulai musim baru';
    } else if (opp) {
      ImageService.hydrateClub(nmAway, opp.name);
      document.getElementById('nm-comp-text').textContent = `${st.leagueName} • ${GameEngine.getStageLabel()}`;
      document.getElementById('nm-names-text').textContent = `${st.clubName} vs ${opp.name}`;
    }

    const miniBody = document.getElementById('mini-table-body');
    const top4 = st.standings.slice(0, 4);
    if (!top4.some(r => r.clubId === st.clubId)) {
      const userRow = st.standings.find(r => r.clubId === st.clubId);
      if (userRow) top4[3] = userRow;
    }
    miniBody.innerHTML = top4.map(r => {
      const rank = st.standings.findIndex(x => x.clubId === r.clubId) + 1;
      return `
        <div class="mini-row ${r.clubId === st.clubId ? 'highlight' : ''}">
          <div class="mini-row-left"><span class="mini-rank">${rank}</span><img class="mini-logo" data-club="${this.escapeHTML(r.clubName)}" alt="" /><span class="mini-name">${this.escapeHTML(r.clubName)}</span></div>
          <strong>${r.pts}</strong>
        </div>`;
    }).join('');
    ImageService.hydrateAll(miniBody);
  }

  /* ---------------- UTIL ---------------- */
  static ROLE_COLORS = { GK: '#f59e0b', CB: '#10b981', FB: '#10b981', M: '#eab308', F: '#38bdf8' };

  static escapeHTML(str = '') {
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  static fmtM(v) {
    return v >= 1e6 ? `€${(v / 1e6).toFixed(1)}M` : `€${Math.round(v / 1e3)}K`;
  }

  static ovrColor(o) {
    return o >= 88 ? '#d97706' : o >= 82 ? '#059669' : o >= 76 ? '#0284c7' : '#64748b';
  }

  static persist() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => {
      StorageManager.saveGame('ACTIVE_CAREER_V6', GameEngine.state).catch(() => {});
    }, 350);
  }

  static toast(msg, kind = 'info') {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `toast show ${kind}`;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), 2600);
  }

  static confirm({ title = 'Konfirmasi', text = '', okText = 'Ya', danger = false } = {}) {
    return new Promise(resolve => {
      const modal = document.getElementById('confirm-modal');
      const ok = document.getElementById('confirm-ok');
      const cancel = document.getElementById('confirm-cancel');
      document.getElementById('confirm-title').textContent = title;
      document.getElementById('confirm-text').innerHTML = text;
      ok.textContent = okText;
      ok.className = `ufm-btn ${danger ? 'ufm-btn-red' : 'ufm-btn-green'}`;
      modal.classList.remove('hidden');
      const done = (v) => {
        modal.classList.add('hidden');
        ok.onclick = cancel.onclick = modal.onclick = null;
        resolve(v);
      };
      ok.onclick = () => done(true);
      cancel.onclick = () => done(false);
      modal.onclick = (e) => { if (e.target === modal) done(false); };
    });
  }

  /* ---------------- LINE-UP ---------------- */
  static renderLineupScreen() {
    const st = GameEngine.state;
    if (!st) return;
    GameEngine.normalizeSquad();
    const coords = GameEngine.FORMATION_COORDS_HORIZONTAL[st.formation];

    const cap = GameEngine.getCaptain();
    document.getElementById('val-captain').textContent = cap ? this.shortName(cap.name) : '-';
    document.getElementById('val-presion').textContent = st.presion || 'Soft';
    const pressingCosts = { Soft: 10, Medium: 23, High: 40 };
    const pressButton = document.getElementById('box-presion');
    if (pressButton) {
      const mode = st.presion || 'Soft';
      pressButton.title = `${mode}: stamina pemain yang tampil turun sekitar ${pressingCosts[mode] || 10}% dalam 90 menit; tingkat pressing menaikkan peluang menang timmu.`;
      pressButton.setAttribute('aria-label', pressButton.title);
    }
    const xi = st.squad.slice(0, 11);
    const userOvr = GameEngine.getUserOvr();
    document.getElementById('val-rating').textContent = userOvr;
    document.getElementById('val-formation').textContent = st.formation;
    const fSel = document.getElementById('formation-select');
    fSel.innerHTML = GameEngine.FORMATION_LIST
      .map(f => `<option value="${f}" ${f === st.formation ? 'selected' : ''}>${f}</option>`).join('');
    fSel.value = st.formation;

    const pitchLayer = document.getElementById('pitch-nodes-layer');
    pitchLayer.innerHTML = '';
    xi.forEach((p, i) => {
      const spec = coords[i] || { role: p.position, x: 50, y: 50 };
      const pos = this.slotToPitch(spec);
      const node = document.createElement('div');
      node.className = 'lp-player-node pc'
        + (this.selectedSwapIndex === i ? ' selected' : '')
        + (this.flashIdx.includes(i) ? ' just-swapped' : '');
      node.style.left = `${pos.left.toFixed(2)}%`;
      node.style.top = `${pos.top.toFixed(2)}%`;
      node.dataset.playerIndex = i;
      node.dataset.slotRole = spec.role;
      node.innerHTML = this.buildPlayerCardHTML(p, spec.role, p.id === st.captainId);
      this.loadPortraitImage(node.querySelector('img'), p);
      pitchLayer.appendChild(node);
    });

    const bench = st.squad.slice(11).filter(p => !p.resting);
    const restCount = Math.max(0, st.squad.length - 11 - bench.length);
    const subsGrid = document.getElementById('subs-grid');
    subsGrid.innerHTML = '';
    for (let k = 0; k < GameEngine.BENCH_SIZE; k++) {
      const p = bench[k];
      const card = document.createElement('div');
      if (!p) {
        card.className = 'sub-card empty';
        card.innerHTML = '<span>+</span>';
      } else {
        const idx = 11 + k;
        card.className = 'sub-card pc'
          + (this.selectedSwapIndex === idx ? ' selected' : '')
          + (this.flashIdx.includes(idx) ? ' just-swapped' : '');
        card.dataset.playerIndex = idx;
        card.innerHTML = this.buildPlayerCardHTML(p, p.position, false);
        this.loadPortraitImage(card.querySelector('img'), p);
      }
      subsGrid.appendChild(card);
    }
    document.getElementById('subs-title').textContent = `Bangku (${bench.length}/${GameEngine.BENCH_SIZE})`;
    document.getElementById('rest-info').innerHTML =
      `<button class="link-btn" id="btn-rest-manage" title="Kelola skuad">Kelola${restCount > 0 ? ` (${restCount})` : ''} ›</button>`;
    this.flashIdx = [];

    const opp = GameEngine.getCurrentOpponent();
    document.getElementById('lp-round-title').textContent = GameEngine.getStageLabel();
    document.getElementById('lp-home-ovr').textContent = userOvr;
    document.getElementById('lp-away-ovr').textContent = opp ? opp.reputation : '—';
    document.getElementById('lp-odds').innerHTML = !GameEngine.isMatchReady() && st.mode === 'TYCOON'
      ? `<span class="tycoon-readiness">Rekrut ${Math.max(0, 11 - st.squad.length)} pemain lagi termasuk 1 kiper untuk membuka pertandingan.</span>`
      : opp ? this.oddsHTML(GameEngine.getOutcomeOdds(userOvr, opp.reputation || 82, false)) : '';
    ImageService.hydrateClub(document.getElementById('lp-home-logo'), st.clubName);
    const awayLogo = document.getElementById('lp-away-logo');
    if (opp) ImageService.hydrateClub(awayLogo, opp.name);
    else { awayLogo.removeAttribute('data-club'); awayLogo.src = OnlineDataService.makeCrest('Done'); }
    const playBtn = document.getElementById('btn-lineup-play');
    const ready = GameEngine.isMatchReady();
    playBtn.disabled = st.seasonFinished || !ready;
    playBtn.style.opacity = (st.seasonFinished || !ready) ? 0.5 : 1;
    playBtn.querySelector('span:last-child').textContent = st.seasonFinished ? 'Musim selesai' : !ready ? 'Rekrut pemain' : this.isMatchRunning ? 'Lanjut laga' : 'Play match';
  }

  /**
   * Koordinat formasi (x = panjang lapangan, y = lebar) -> posisi di lapangan vertikal:
   * kiper di bawah, penyerang di atas, dan bentuk trapesium (atas lebih sempit) ikut diperhitungkan.
   */
  static slotToPitch(spec) {
    const v = spec.role === 'GK' ? 0.915 : Math.max(0.1, Math.min(0.9, 0.9 - (spec.x - 8) * 0.0106));
    const w = 0.84 + 0.16 * v;                       // lebar relatif lapangan pada kedalaman v
    return { left: 50 + (spec.y / 100 - 0.5) * 100 * w, top: v * 100 };
  }

  static buildPlayerCardHTML(p, role, isCaptain = false) {
    const color = this.ROLE_COLORS[role] || '#38bdf8';
    const fit = GameEngine.positionFit(role, p.position);
    const off = fit > 0;
    const effective = GameEngine.getEffectivePlayerRating(p, role);
    const penalty = Math.max(0, p.overall - effective);
    const stamina = Math.round(Math.max(0, Math.min(100, Number(p.stamina ?? 100))));
    return `
      <div class="pc-face-wrap" style="--role:${color}">
        <img class="pc-face" alt="" draggable="false" />
        <span class="pc-ovr" title="OVR efektif ${effective}${penalty ? ` · penalti posisi -${penalty}` : ''}" style="background:${this.ovrColor(effective)}">${effective}</span>
        <span class="pc-pos${off ? ' off' : ''}">${role}</span>
        ${isCaptain ? '<span class="pc-cap">C</span>' : ''}
      </div>
      <div class="pc-name">${this.escapeHTML(this.shortName(p.name))}</div>
      <div class="pc-stamina" title="Stamina ${stamina}%"><i><b style="width:${stamina}%;background:${stamina < 30 ? '#ef4444' : stamina < 60 ? '#f59e0b' : '#22c55e'}"></b></i><span>${stamina}%</span></div>`;
  }

  static oddsHTML(odds) {
    return `<b class="w">${odds.win}% menang</b> · <b class="d">${odds.draw}% seri</b> · <b class="l">${odds.lose}% kalah</b>`;
  }

  static shortName(fullName = '') {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length === 1) return parts[0];
    const particles = new Set(['de', 'da', 'di', 'do', 'dos', 'del', 'der', 'den', 'van', 'von', 'ter', 'le', 'la', 'el', 'al', 'bin']);
    let i = parts.length - 1;
    while (i > 1 && particles.has(parts[i - 1].toLowerCase())) i--;
    return `${parts[0][0]}. ${parts.slice(i).join(' ')}`;
  }

  /** Foto pemain ASLI dari internet (divalidasi). Pemain rekaan / tidak ketemu -> siluet inisial. */
  static loadPortraitImage(imgEl, player, hint = '') {
    ImageService.hydratePlayer(imgEl, player, hint || GameEngine.state?.clubName || '');
  }

  /** Siapkan skuad baru: foto lama dibuang, foto API yang sudah pasti benar disimpan di cache. */
  static prepareSquadImages(squad, clubName) {
    squad.forEach(p => {
      if (p.photo && /^https?:/.test(p.photo)) ImageService.primePlayer(p.name, p.photo);
      p.photo = '';
      p.photoHint = clubName;
    });
  }

  /* ---------------- DRAG & DROP ---------------- */
  static getSwapFit(a, b) {
    const squad = GameEngine.state.squad;
    const roles = GameEngine.getSlotRoles();
    let worst = 0;
    if (b < 11 && squad[a]) worst = Math.max(worst, GameEngine.positionFit(roles[b], squad[a].position));
    if (a < 11 && squad[b]) worst = Math.max(worst, GameEngine.positionFit(roles[a], squad[b].position));
    return worst === 0 ? 'good' : worst === 1 ? 'ok' : 'bad';
  }

  static onPlayerTap(idx) {
    if (this.selectedSwapIndex === null) {
      SoundManager.click();
      this.selectedSwapIndex = idx;
    } else if (this.selectedSwapIndex === idx) {
      this.selectedSwapIndex = null;
    } else {
      const from = this.selectedSwapIndex;
      this.selectedSwapIndex = null;
      this.performSwap(from, idx);
      return;
    }
    this.renderLineupScreen();
  }

  static performSwap(a, b) {
    if (a === b) return;
    SoundManager.swap();
    GameEngine.swapPlayersByIndex(a, b);
    this.selectedSwapIndex = null;
    this.flashIdx = [a, b];
    this.persist();
    this.renderLineupScreen();
    this.renderSquadScreen();
  }

  static initDragDrop() {
    DragDrop.attach(document.getElementById('tab-tactics'), {
      itemSelector: '.lp-player-node[data-player-index], .sub-card[data-player-index]',
      getIndex: (el) => Number(el.dataset.playerIndex),
      getFit: (a, b) => this.getSwapFit(a, b),
      holdMs: 90,
      moveTolerance: 10,
      onStart: () => SoundManager.click(),
      onTap: (idx) => this.onPlayerTap(idx),
      onDrop: (a, b) => this.performSwap(a, b)
    });
  }

  /* ---------------- SQUAD ---------------- */
  static renderSquadScreen() {
    const st = GameEngine.state;
    if (!st) return;
    GameEngine.normalizeSquad();
    const squad = st.squad;
    const xi = squad.slice(0, 11);
    const bench = squad.slice(11).filter(p => !p.resting);
    const resting = squad.slice(11).filter(p => p.resting);
    const xiOvr = GameEngine.getUserOvr();

    document.getElementById('squad-summary').innerHTML = `
      <div class="sum-pill"><span>Pemain</span><strong>${squad.length}/${GameEngine.MAX_SQUAD}</strong></div>
      <div class="sum-pill"><span>Rating XI</span><strong>${xiOvr}</strong></div>
      <div class="sum-pill"><span>Bangku</span><strong>${bench.length}/${GameEngine.BENCH_SIZE}</strong></div>
      <div class="sum-pill"><span>Istirahat</span><strong>${resting.length}</strong></div>
      <div class="sum-pill wide"><span>Gaji / minggu</span><strong>${this.fmtM(GameEngine.getWeeklyWages())}</strong></div>`;

    const filters = ['ALL', 'GK', 'CB', 'FB', 'M', 'F'];
    const labels = { ALL: 'Semua', GK: 'GK', CB: 'CB', FB: 'FB', M: 'M', F: 'F' };
    document.getElementById('squad-filter').innerHTML = filters
      .map(f => `<button class="f-chip dark ${this.squadFilter === f ? 'active' : ''}" data-filter="${f}">${labels[f]}</button>`)
      .join('');

    const pass = (p) => this.squadFilter === 'ALL' || p.position === this.squadFilter;
    const section = (title, hint, list, zone) => {
      const rows = list.filter(pass);
      return `
        <div class="sq-section-title">${title} <em>${rows.length}</em></div>
        ${rows.length ? rows.map(p => this.buildSquadRow(p, zone)).join('') : `<div class="sq-empty">${hint}</div>`}`;
    };

    document.getElementById('squad-list').innerHTML =
      section('⭐ Starting XI', 'Tidak ada pemain di posisi ini.', xi, 'xi') +
      section(`${icon('bring','sm')} Dibawa (Bangku)`, 'Bangku kosong untuk posisi ini.', bench, 'bench') +
      section(`${icon('rest','sm')} Istirahat`, 'Tidak ada pemain yang istirahat.', resting, 'rest');

    document.querySelectorAll('#squad-list .sq-face').forEach(img => {
      const p = squad.find(x => x.id === img.dataset.id);
      if (p) this.loadPortraitImage(img, p);
    });
  }

  static buildSquadRow(p, zone) {
    const st = GameEngine.state;
    const id = this.escapeHTML(p.id);
    const price = GameEngine.getSellPrice(p);
    const isCap = st.captainId === p.id;
    const main = zone === 'xi'
      ? '<span class="sq-tag">XI</span>'
      : zone === 'bench'
        ? `<button class="sq-btn rest" data-act="rest" data-id="${id}">${icon('rest')}<span>Istirahat</span></button>`
        : `<button class="sq-btn bring" data-act="bring" data-id="${id}">${icon('bring')}<span>Bawa</span></button>`;
    return `
      <div class="sq-row ${zone}">
        <img class="sq-face" data-id="${id}" alt="" draggable="false" />
        <div class="sq-info">
          <div class="sq-name">${this.escapeHTML(p.name)}${isCap ? ' <span class="sq-cap">C</span>' : ''}</div>
          <div class="sq-meta">
            <span class="sq-pos pos-${p.position}">${p.position}</span>
            <span>${this.ageText(p)} · ${p.foot || 'RF'} · ${this.fmtM(p.marketValue || 0)}</span>
          </div>
          <div class="sq-life">
            <button type="button" class="focus-chip" data-act="focus" data-id="${id}">${icon('target')}<span>${ATTR_LABEL[p.trainingFocus] || 'Fokus'}</span></button>
            <span class="sq-stamina" title="Stamina: ${Math.round(p.stamina ?? 100)}%"><span>STM</span><i><b style="width:${Math.max(0, Math.min(100, Number(p.stamina ?? 100)))}%"></b></i><strong>${Math.round(p.stamina ?? 100)}</strong></span>
            ${p.academy ? '<span class="aca-tag">Akademi</span>' : ''}
            ${p.scout && p.scout.season === st.season ? `<span class="scout-tag">${icon('star')}${this.starsText(p.scout.stars)} <em>perkiraan</em></span>` : ''}
          </div>
        </div>
        <div class="sq-ovr" style="background:${this.ovrColor(p.overall)}">${p.overall}</div>
        <div class="sq-actions">
          ${main}
          ${p.ageVerified && Number.isFinite(p.age) && p.age >= 34 ? `<button class="sq-btn retire" data-act="retire" data-id="${id}">Pensiun</button>` : ''}
          <button class="sq-btn sell" data-act="sell" data-id="${id}">${icon('sell')}<span>Jual ${this.fmtM(price)}</span></button>
        </div>
      </div>`;
  }

  static async handleSquadAction(act, id) {
    const st = GameEngine.state;
    const p = st.squad.find(x => x.id === id);
    if (!p) return;

    if (act === 'focus') return this.openFocusModal(id);
    if (act === 'rest' || act === 'bring') {
      const res = GameEngine.setResting(id, act === 'rest');
      if (!res.ok) return this.toast(res.reason, 'error');
      SoundManager.click();
      this.toast(act === 'rest' ? `${p.name} diistirahatkan` : `${p.name} dibawa ke bangku`, 'ok');
    } else if (act === 'retire') {
      const yes = await this.confirm({
        title: 'Pensiunkan pemain?',
        text: `Pensiunkan <strong>${this.escapeHTML(p.name)}</strong> (${p.age} tahun) dari skuad? Aksi ini tidak bisa dibatalkan.`,
        okText: 'Pensiunkan', danger: true
      });
      if (!yes) return;
      const res = GameEngine.retirePlayer(id);
      if (!res.ok) return this.toast(res.reason, 'error');
      this.toast(`${p.name} pensiun.`, 'ok');
    } else if (act === 'sell') {
      const price = GameEngine.getSellPrice(p);
      const idx = st.squad.indexOf(p);
      const warn = idx < 11
        ? '<br><small>Dia pemain inti — posisinya digantikan pemain cadangan terbaik secara otomatis.</small>'
        : '';
      const yes = await this.confirm({
        title: 'Jual pemain?',
        text: `Jual <strong>${this.escapeHTML(p.name)}</strong> (${p.position} • OVR ${p.overall}) seharga <strong>${this.fmtM(price)}</strong>?${warn}`,
        okText: `Jual ${this.fmtM(price)}`,
        danger: true
      });
      if (!yes) return;
      const res = GameEngine.sellPlayer(id);
      if (!res.ok) return this.toast(res.reason, 'error');
      SoundManager.coin();
      this.toast(`${p.name} dijual ${this.fmtM(res.price)}`, 'ok');
      this.renderTopAndHome();
      this.renderClubFinanceScreen();
      this.renderTransferResults();
    }
    this.persist();
    this.renderLineupScreen();
    this.renderSquadScreen();
  }

  /* ---------------- TRANSFER ---------------- */
  static async runPlayerSearch() {
    const q = document.getElementById('input-search-player').value.trim();
    if (!q) return;
    const box = document.getElementById('transfer-results');
    box.innerHTML = '<div style="color:#94a3b8">Mencari pemain...</div>';
    this.lastSearch = await OnlineDataService.searchPlayersOnline(q);
    this.lastSearch.forEach(p => { if (p.photo) ImageService.primePlayer(p.name, p.photo); });
    if (!this.lastSearch.length) {
      box.innerHTML = '<div style="color:#94a3b8">Pemain tidak ditemukan. Coba nama lain.</div>';
      return;
    }
    this.renderTransferResults();
  }

  static renderTransferResults() {
    const box = document.getElementById('transfer-results');
    if (!box || !this.lastSearch.length) return;
    box.innerHTML = '';
    PlayerData.request(this.lastSearch, 2);       // hanya yang tampil; cache & antrean mencegah request berulang
    this.lastSearch.forEach((p, i) => {
      const owned = GameEngine.isOwned(p.name);
      const card = document.createElement('div');
      card.className = 'picker-card transfer-card';
      card.innerHTML = `
        <img class="bar-logo" style="border-radius:50%" alt="" draggable="false" />
        <div style="min-width:0">
          <strong class="tc-name">${this.escapeHTML(p.name)} (${p.position})</strong>
          <div style="font-size:11px;color:#38bdf8">OVR ${p.overall} • ${this.fmtM(p.marketValue)} • ${this.ageText(p)}${p.generated ? ' • Pemain bebas' : ''}</div>
          ${owned
            ? '<button class="ufm-btn ufm-btn-owned" disabled>✔ Sudah dimiliki</button>'
            : `<button class="ufm-btn ufm-btn-green" data-buy="${i}" style="margin-top:4px;padding:4px 9px">Beli ${this.fmtM(p.marketValue)}</button>`}
        </div>`;
      this.loadPortraitImage(card.querySelector('img'), p);
      box.appendChild(card);
    });
  }

  static handleBuy(i) {
    const p = this.lastSearch[i];
    if (!p) return;
    const res = GameEngine.buyPlayer(p);
    if (!res.ok) return this.toast(res.reason, 'error');
    SoundManager.coin();
    this.toast(`${p.name} resmi direkrut!`, 'ok');
    this.persist();
    this.renderTopAndHome();
    this.renderLineupScreen();
    this.renderSquadScreen();
    this.renderClubFinanceScreen();
    this.renderTransferResults();
    this.renderProfileScreen();
  }

  /* ---------------- MATCH ---------------- */
  static shortClub(name = '') {
    const stop = new Set(['fc', 'cf', 'afc', 'sc', 'as', 'sl', 'ac', 'ssc', 'rc', 'ogc']);
    const words = name.split(/\s+/).filter(w => !stop.has(w.toLowerCase().replace(/\./g, '')));
    const joined = words.join(' ');
    if (joined.length <= 11) return joined || name;
    return words[0].length >= 4 ? words[0] : words.slice(0, 2).join(' ');
  }

  static setPhase(phase) {
    const tab = document.getElementById('tab-match');
    if (tab) tab.dataset.phase = phase;
  }

  static updateClock(minFloat) {
    const mm = Math.min(90, Math.floor(minFloat));
    const ss = mm >= 90 ? 0 : Math.floor((minFloat - mm) * 60);
    document.getElementById('radar-clock').textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    document.getElementById('hud-progress-fill').style.width = `${Math.min(100, (minFloat / 90) * 100)}%`;
  }

  static setPauseBtn(paused) {
    const b = document.getElementById('btn-pause');
    if (b) b.innerHTML = paused ? ICO_PLAY : ICO_PAUSE;
  }

  static setSpeedUI(sp) {
    document.getElementById('hud-speed-txt').textContent = `×${sp}`;
    document.getElementById('speed-val').innerHTML = `×${sp} ${ICO_DOWN}`;
  }

  static setCommTab(tab) {
    const stats = tab === 'stats';
    document.getElementById('match-feed').classList.toggle('hidden', stats);
    document.getElementById('match-stats-wrap').classList.toggle('hidden', !stats);
    document.querySelectorAll('#comm-switch button').forEach(b => b.classList.toggle('active', b.dataset.comm === tab));
    document.getElementById('comm-title').textContent = stats ? 'Statistik Laga' : 'Komentar Langsung';
  }

  static renderHud(st, opp) {
    document.getElementById('match-header').innerHTML = `
      <div class="hud-team"><img class="hud-logo" data-club="${this.escapeHTML(st.clubName)}" alt="" /><span>${this.escapeHTML(this.shortClub(st.clubName))}</span></div>
      <div class="hud-score" id="match-score-board">VS</div>
      <div class="hud-team right"><span>${opp ? this.escapeHTML(this.shortClub(opp.name)) : '—'}</span><img class="hud-logo" ${opp ? `data-club="${this.escapeHTML(opp.name)}"` : `src="${OnlineDataService.makeCrest('Done')}"`} alt="" /></div>`;
    ImageService.hydrateAll(document.getElementById('match-header'));
  }

  static prepareMatchScreen() {
    const st = GameEngine.state;
    if (!st) return;
    const opp = GameEngine.getCurrentOpponent();
    this.setPhase('pre');
    document.getElementById('match-week-label').textContent = st.seasonFinished
      ? 'Musim selesai'
      : `${st.leagueName} · ${GameEngine.getStageLabel()}`;
    this.renderHud(st, opp);
    this.updateClock(0);
    document.getElementById('radar-badge').classList.add('hidden');
    document.getElementById('radar-ft').classList.add('hidden');
    document.getElementById('goal-flash').className = 'goal-flash hidden';
    this.setCommTab('feed');

    const ready = GameEngine.isMatchReady();
    const feed = document.getElementById('match-feed');
    if (st.seasonFinished) {
      feed.innerHTML = '<div class="feed-empty"><strong>Musim telah berakhir</strong>Buka tab Kompetisi untuk memulai musim baru.</div>';
    } else if (!ready && st.mode === 'TYCOON') {
      feed.innerHTML = `<div class="feed-empty"><strong>Skuad belum siap</strong>Rekrut minimal 11 pemain termasuk satu kiper di menu Club (${st.squad.length}/11).</div>`;
    } else {
      const rep = opp ? (opp.reputation || 82) : 0;
      feed.innerHTML = `<div class="feed-empty"><strong>Siap bertanding</strong>${opp
        ? `<div class="odds-line big">OVR ${GameEngine.getUserOvr()} vs ${rep}<br>${this.oddsHTML(GameEngine.getOutcomeOdds(GameEngine.getUserOvr(), rep, false))}</div>` : ''}Tekan Kick-Off untuk memulai pertandingan.</div>`;
    }
    document.getElementById('btn-play-live').disabled = st.seasonFinished || !ready;
    document.getElementById('match-stats').innerHTML = '<div style="color:#94a3b8;text-align:center">Statistik muncul setelah kick-off.</div>';
    this.setPossession(50, 50);
    this.setSpeedUI(1);
    this.setPauseBtn(false);

    if (this.view) {
      this.view.stop();
      this.view.resize();
      if (opp && st.squad.length) {
        this.view.setup(this.viewSetupData({ possession: 50, events: [] }, opp));
        this.view.minute = 0;
        this.view.draw();
      }
    }
  }

  static setPossession(home, away) {
    document.getElementById('pb-home').textContent = `${home}%`;
    document.getElementById('pb-away').textContent = `${away}%`;
    document.getElementById('pb-fill').style.width = `${home}%`;
  }

  static feedMeta(type) {
    return ({
      GOAL_USER: { icon: 'ball', hl: true, goal: true },
      GOAL_OPP: { icon: 'ball', hl: true, goal: true, opp: true },
      CHANCE: { icon: 'ball', hl: true },
      SAVE: { icon: 'glove' },
      CORNER: { icon: 'flag' },
      YELLOW: { icon: 'card', hl: true },
      PRESSURE: { icon: 'run' },
      RESPOND: { icon: 'whistle' },
      KICKOFF: { icon: 'whistle' },
      FT: { icon: 'whistle', hl: true },
      PENS: { icon: 'trophy', hl: true }
    })[type] || { icon: 'whistle' };
  }

  /** Tambah satu baris komentar (terbaru di atas, gaya timeline). */
  static pushFeed(ev) {
    const feed = document.getElementById('match-feed');
    if (feed.querySelector('.feed-empty')) feed.innerHTML = '';
    if (typeof ev === 'string') ev = { type: 'INFO', title: ev };
    const meta = this.feedMeta(ev.type);
    const min = ev.min == null ? Math.floor(this.view?.minute || 0) : ev.min;
    const label = ev.type === 'PENS' ? 'PEN' : `${Math.min(90, min)}'`;
    const title = ev.title || ev.text || '';
    const row = document.createElement('div');
    row.className = `cm-row${meta.hl ? ' hl' : ''}${meta.goal ? ' goal' : ''}${meta.opp ? ' opp' : ''}`;
    row.innerHTML = `
      <span class="cm-dot"></span>
      <span class="cm-min">${label}</span>
      <span class="cm-ico">${MI[meta.icon]}</span>
      <div class="cm-txt"><strong>${this.escapeHTML(title)}</strong>${ev.sub ? `<small>${this.escapeHTML(ev.sub)}</small>` : ''}</div>`;
    feed.prepend(row);
    feed.scrollTop = 0;
  }

  static onLiveGoal(team, score, goalEvent) {
    const board = document.getElementById('match-score-board');
    if (board) board.textContent = `${score.h} - ${score.a}`;
    if (goalEvent) this.pushFeed(goalEvent);
    const flash = document.getElementById('goal-flash');
    const who = goalEvent?.scorer
      ? `<small>${this.escapeHTML(goalEvent.scorer)}${goalEvent.assister ? ` · Assist ${this.escapeHTML(goalEvent.assister)}` : ''}</small>` : '';
    flash.innerHTML = `<span class="gf-main">${MI.ball} ${team === 'home' ? 'GOAL!' : 'GOL LAWAN'}</span>${who}`;
    flash.className = `goal-flash show ${team === 'home' ? 'home' : 'away'}`;
    setTimeout(() => { flash.className = 'goal-flash hidden'; }, 1500);
    if (team === 'home') SoundManager.goal(); else SoundManager.card();
    if (navigator.vibrate) navigator.vibrate(team === 'home' ? [30, 40, 60] : 60);
  }

  static buildLiveStats(res) {
    const st = GameEngine.state;
    const shotsHome = Math.max(res.homeGoals, res.homeGoals + Math.floor(Math.random() * 5) + 3);
    const shotsAway = Math.max(res.awayGoals, res.awayGoals + Math.floor(Math.random() * 4) + 2);
    const onTargetH = Math.min(shotsHome, res.homeGoals + Math.floor(Math.random() * 3));
    const onTargetA = Math.min(shotsAway, res.awayGoals + Math.floor(Math.random() * 2));
    const cnt = (type, side) => res.events.filter(e => e.type === type && e.side === side).length;
    const poss = res.possession;
    const row = (label, a, b) => `
      <div class="ms-row">
        <strong>${a}</strong>
        <span>${label}</span>
        <strong>${b}</strong>
      </div>`;
    document.getElementById('match-stats').innerHTML = `
      ${row('Tembakan', shotsHome, shotsAway)}
      ${row('Tepat sasaran', onTargetH, onTargetA)}
      ${row('Tendangan sudut', cnt('CORNER', 'home'), cnt('CORNER', 'away'))}
      ${row('Kartu kuning', cnt('YELLOW', 'home'), cnt('YELLOW', 'away'))}
      <div class="ms-teams"><span>${this.escapeHTML(st.clubName)}</span><span>${this.escapeHTML(this.matchResult?.opponentName || 'Lawan')}</span></div>`;
    this.setPossession(poss, 100 - poss);
  }

  static async runMatch(isInstant) {
    const st = GameEngine.state;
    if (this.isMatchRunning || st.seasonFinished) return;
    if (!GameEngine.isMatchReady()) {
      this.toast('Rekrut minimal 11 pemain termasuk satu kiper sebelum bertanding.', 'error');
      this.switchTab('tab-club');
      return;
    }
    const opp = GameEngine.getCurrentOpponent();
    if (!opp) return;

    this.isMatchRunning = true;
    document.getElementById('btn-play-live').disabled = true;
    SoundManager.whistle();

    const plan = GameEngine.planMatch(opp);
    this.livePlan = plan;
    this.liveSig = this.lineupSignature();
    // Instan: langsung commit. Live: hasil baru di-commit saat peluit akhir (supaya perubahan susunan berpengaruh).
    const res = isInstant ? GameEngine.commitMatch(plan) : plan;
    this.matchResult = { ...res, opponentName: opp.name, opponentId: opp.id, opponent: opp };
    this.setCommTab('feed');
    document.getElementById('match-feed').innerHTML = '';
    document.getElementById('radar-ft').classList.add('hidden');
    this.buildLiveStats(res);
    this.pushFeed({ min: 0, type: 'KICKOFF', title: 'Kick-off!', sub: `${st.clubName} vs ${opp.name}` });

    if (isInstant) {
      this.updateClock(90);
      document.getElementById('match-score-board').textContent = `${res.homeGoals} - ${res.awayGoals}`;
      res.events.forEach(e => this.pushFeed(e));
      this.pushFeed({ min: 90, type: 'FT', title: 'Peluit akhir!', sub: `${st.clubName} ${res.homeGoals} - ${res.awayGoals} ${opp.name}` });
      this.view.setup(this.viewSetupData(res, opp));
      this.view.minute = 90;
      this.view.draw();
      document.getElementById('radar-ft').classList.remove('hidden');
      document.getElementById('ft-score').textContent = `${res.homeGoals} - ${res.awayGoals}`;
      await this.finishMatch(this.matchResult);
      return;
    }

    this.view.resize();
    this.view.setup(this.viewSetupData(res, opp));
    this.setLiveOdds();
    this.view.score = { h: 0, a: 0 };
    this.view.speed = 1;
    this.view.paused = false;
    this.setPhase('live');
    this.setPauseBtn(false);
    this.setSpeedUI(1);
    document.getElementById('radar-badge').classList.remove('hidden');
    document.getElementById('match-score-board').textContent = '0 - 0';
    this.view.start();
  }

  static lineupSignature() {
    const st = GameEngine.state;
    return `${st.formation}|${st.squad.slice(0, 11).map(p => p.id).join(',')}`;
  }

  /** Tampilkan OVR efektif XI & peluang menang saat laga berjalan. */
  static setLiveOdds() {
    const el = document.getElementById('match-odds');
    const plan = this.livePlan;
    if (!el || !plan) return;
    el.innerHTML = `OVR ${plan.userOvr} vs ${plan.oppOvr} — ${this.oddsHTML(GameEngine.getOutcomeOdds(plan.userOvr, plan.oppOvr, false))}`;
  }

  /** Dipanggil saat kembali ke layar laga: bila XI/formasi berubah, sisa laga dihitung ulang dari OVR baru. */
  static reviseLiveMatchIfChanged() {
    if (!this.isMatchRunning || !this.livePlan || !this.view) return;
    const sig = this.lineupSignature();
    if (sig === this.liveSig) return;
    this.liveSig = sig;
    const old = this.livePlan;
    const minute = Math.min(89, Math.floor(this.view.minute));
    const past = old.events.filter(e => e.min <= minute);
    const plan = GameEngine.planMatch(old.opponent, { minute, awayXI: old.awayXI, pastEvents: past, prev: old });
    this.livePlan = plan;
    this.matchResult = { ...this.matchResult, ...plan, opponentName: old.opponent.name, opponentId: old.opponent.id, opponent: old.opponent };
    const st = GameEngine.state;
    const coords = GameEngine.FORMATION_COORDS_HORIZONTAL[st.formation];
    this.view.revise({
      possessionHome: plan.possession,
      events: plan.events,
      homeXI: st.squad.slice(0, 11).map((p, i) => ({
        x: coords[i]?.x ?? 50, y: coords[i]?.y ?? 50, role: coords[i]?.role ?? p.position, name: this.shortName(p.name)
      }))
    });
    this.buildLiveStats(plan);
    this.setLiveOdds();
    const diff = plan.userOvr - old.userOvr;
    this.pushFeed({
      min: minute, type: 'TACTIC', title: 'Perubahan taktik & pergantian pemain',
      sub: `OVR XI ${old.userOvr} → ${plan.userOvr}${diff > 0 ? ' (naik)' : diff < 0 ? ' (turun)' : ''} · peluang menang ${GameEngine.getOutcomeOdds(plan.userOvr, plan.oppOvr, false).win}%`
    });
    this.toast(`OVR XI ${old.userOvr} → ${plan.userOvr}. Sisa laga dihitung ulang.`, 'ok');
  }

  static viewSetupData(res, opp) {
    const st = GameEngine.state;
    const coords = GameEngine.FORMATION_COORDS_HORIZONTAL[st.formation];
    return {
      homeXI: st.squad.slice(0, 11).map((p, i) => ({
        x: coords[i]?.x ?? 50, y: coords[i]?.y ?? 50, role: coords[i]?.role ?? p.position, name: this.shortName(p.name)
      })),
      awayXI: GameEngine.FORMATION_COORDS_HORIZONTAL['4-3-3'].map((c, i) => ({ x: c.x, y: c.y, role: c.role, name: `#${i + 1}` })),
      possessionHome: res.possession,
      events: res.events,
      homeName: st.clubName,
      awayName: opp.name
    };
  }

  static onLiveEnd() {
    if (this.livePlan) {
      const done = GameEngine.commitMatch(this.livePlan);
      this.matchResult = { ...this.matchResult, ...done };
      this.livePlan = null;
    }
    const res = this.matchResult;
    document.getElementById('radar-badge').classList.add('hidden');
    this.updateClock(90);
    document.getElementById('radar-ft').classList.remove('hidden');
    if (res) {
      document.getElementById('ft-score').textContent = `${res.homeGoals} - ${res.awayGoals}`;
      document.getElementById('match-score-board').textContent = `${res.homeGoals} - ${res.awayGoals}`;
      this.pushFeed({ min: 90, type: 'FT', title: 'Peluit akhir!', sub: `${GameEngine.state.clubName} ${res.homeGoals} - ${res.awayGoals} ${res.opponentName}` });
      if (res.penalty) this.pushFeed({ type: 'PENS', title: 'Adu penalti', sub: `${res.penalty.home}-${res.penalty.away}` });
    }
    this.finishMatch(res);
  }

  static async finishMatch(res) {
    if (!res) return;
    this.isMatchRunning = false;
    this.livePlan = null;
    const st = GameEngine.state;

    this.setPhase('post');
    document.getElementById('radar-badge').classList.add('hidden');
    document.getElementById('btn-play-live').disabled = false;

    const nextBtn = document.getElementById('btn-next-week');
    nextBtn.innerHTML = st.seasonFinished
      ? `${ICO_FLAG}<span>Lihat Ringkasan Musim</span>`
      : `<span>Lanjut ke ${this.escapeHTML(GameEngine.getStageLabel())}</span>${ICO_ARROW}`;

    const userWon = res.homeGoals > res.awayGoals || (res.penalty && res.penalty.home > res.penalty.away);
    const userDrew = res.homeGoals === res.awayGoals && !res.penalty;
    Lifestyle.ensure(st);
    const personalIncome = 350 + (userWon ? 200 : userDrew ? 100 : 0) + Math.max(0, Math.round(st.charisma * 5));
    st.personalCash += personalIncome;
    st.lastPersonalIncome = personalIncome;
    if (st.mode === 'ARCADE' && userWon && res.opponent && !st.takenFromClubs.includes(res.opponentId)) {
      try {
        await this.openTakeoverModal(res.opponent, res.opponentId);
      } catch (err) {
        console.error('Takeover gagal dibuka:', err);
        document.getElementById('takeover-modal').classList.add('hidden');
      }
    }

    await StorageManager.saveGame('ACTIVE_CAREER_V6', st);
    this.renderTopAndHome();
    this.renderLineupScreen();
    this.renderSquadScreen();
    this.renderStandingsScreen();
    this.renderClubFinanceScreen();
    this.renderProfileScreen();

    if (res.phaseNote) this.toast(res.phaseNote.text, 'ok');
    if (res.seasonEnd) this.pendingSeasonEnd = res.seasonEnd;
  }

  static async openTakeoverModal(opp, oppId) {
    if (!opp) return;
    const modal = document.getElementById('takeover-modal');
    const grid = document.getElementById('takeover-choices');
    grid.innerHTML = '<div style="color:#94a3b8;padding:8px">Menyiapkan daftar pemain...</div>';
    modal.classList.remove('hidden');
    document.getElementById('takeover-subtitle').textContent =
      `Kamu mengalahkan ${opp.name}! Pilih 1 dari 3 pemain ${opp.name} untuk dibajak gratis.`;

    let squad = [];
    try {
      squad = await OnlineDataService.fetchClubSquad2026(opp.id, opp.name, opp.reputation, opp.league || 'ENG');
    } catch (_) {}
    if (!squad || !squad.length) {
      squad = OnlineDataService.generateSquad(opp.id, opp.name, opp.reputation || 85, opp.league || 'ENG');
    }

    this.prepareSquadImages(squad, opp.name);
    const choices = GameEngine.pickThreeRandomTakeoverCandidates(squad);
    if (!choices.length) {
      grid.innerHTML = '<div style="color:#f87171;padding:8px">Tidak ada pemain yang bisa dibajak (skuadmu sudah penuh?).</div>';
      return;
    }

    SoundManager.takeoverFanfare();
    PlayerData.request(choices, 2, () => opp.name);
    grid.innerHTML = '';
    choices.forEach(p => {
      const div = document.createElement('div');
      div.className = 'takeover-card';
      div.innerHTML = `
        <img class="tk-face" alt="" draggable="false" />
        <div class="tk-name">${this.escapeHTML(p.name)}</div>
        <div class="tk-meta"><span class="sq-pos pos-${p.position}">${p.position}</span> OVR <strong>${p.overall}</strong> · ${this.ageText(p)}</div>
        <div class="tk-value">${this.fmtM(p.marketValue)}</div>
        <button class="ufm-btn ufm-btn-green tk-btn">Bajak Gratis</button>`;
      this.loadPortraitImage(div.querySelector('img'), p);
      div.querySelector('button').onclick = async () => {
        if (GameEngine.state.squad.length >= GameEngine.MAX_SQUAD) {
          return this.toast(`Skuad penuh (maks ${GameEngine.MAX_SQUAD}). Jual pemain dulu.`, 'error');
        }
        SoundManager.coin();
        const owned = PlayerData.ensureFields({ ...p, id: `TK_${GameEngine.nameKey(p.name)}`, clubId: GameEngine.state.clubId, resting: false, isStarter: false });
        GameEngine.state.squad.push(owned);
        GameEngine.normalizeSquad();
        if (!GameEngine.state.takenFromClubs.includes(oppId)) GameEngine.state.takenFromClubs.push(oppId);
        modal.classList.add('hidden');
        await StorageManager.saveGame('ACTIVE_CAREER_V6', GameEngine.state);
        this.renderLineupScreen();
        this.renderSquadScreen();
        this.toast(`${p.name} berhasil dibajak! ⭐`, 'ok');
      };
      grid.appendChild(div);
    });
  }

  static showSeasonModal(end) {
    if (!end) return;
    const st = GameEngine.state;
    const modal = document.getElementById('season-modal');
    document.getElementById('season-icon').textContent = end.type === 'CHAMPION' ? '🏆' : '📊';
    document.getElementById('season-title').textContent = end.title;
    const movementText = end.movement?.message ? ` ${end.movement.message}` : '';
    document.getElementById('season-text').textContent = `${end.text}${movementText}`;
    this.seasonSummaryTab = 'table';
    this.renderSeasonSummaryTab();
    modal.classList.remove('hidden');
  }

  static renderSeasonSummaryTab() {
    const st = GameEngine.state;
    const tabs = document.getElementById('season-summary-tabs');
    const body = document.getElementById('season-table');
    if (!st || !tabs || !body) return;
    const items = [
      { key: 'table', label: 'Klasemen' },
      { key: 'goals', label: 'Top Skor' },
      { key: 'assists', label: 'Top Assist' }
    ];
    tabs.innerHTML = items.map(t =>
      `<button type="button" class="season-tab ${this.seasonSummaryTab === t.key ? 'active' : ''}" data-season-tab="${t.key}">${t.label}</button>`
    ).join('');

    if (this.seasonSummaryTab === 'table') {
      body.innerHTML = `
        <div class="season-table-head"><span>#</span><span>Klub</span><span>M</span><span>SG</span><span>Pts</span></div>
        ${(st.standings || []).map((r, i) => `
          <div class="season-table-row ${r.clubId === st.clubId ? 'user-row' : ''}">
            <strong>${i + 1}</strong><span>${this.escapeHTML(r.clubName)}</span>
            <span>${r.played}</span><span>${r.gf - r.ga}</span><strong>${r.pts}</strong>
          </div>`).join('')}`;
      return;
    }

    const field = this.seasonSummaryTab;
    const players = GameEngine.getPlayerLeaderboard(field);
    body.innerHTML = `<div class="season-stat-note">Peringkat seluruh pemain di ${this.escapeHTML(st.leagueName)} yang sedang kamu jalankan.</div>` + (players.length ? `
      <div class="season-player-head season-player-league-head"><span>#</span><span>Pemain · Klub</span><span>${field === 'goals' ? 'Gol' : 'Assist'}</span></div>
      ${players.map((p, i) => `
        <div class="season-player-row season-player-league-row">
          <strong>${i + 1}</strong><span><b>${this.escapeHTML(p.name)}</b><small>${this.escapeHTML(p.clubName || '')}${p.generated ? ' · roster simulasi' : ''}</small></span><strong>${p[field] || 0}</strong>
        </div>`).join('')}` :
      `<div class="season-empty">Belum ada ${field === 'goals' ? 'gol' : 'assist'} tercatat di liga ini.</div>`);
  }

  /* ---------------- PROFIL & KOTAK PESAN ---------------- */
  static renderProfileScreen() {
    const st = GameEngine.state;
    if (!st) return;
    const manager = document.getElementById('profile-manager-name');
    const meta = document.getElementById('profile-meta');
    const total = document.getElementById('profile-trophy-total');
    if (manager) manager.textContent = st.managerName || 'Manager';
    if (meta) meta.textContent = `${st.clubName} · ${st.leagueName} · Musim ${st.season}`;
    const history = st.trophyHistory || [];
    const trophyCount = Math.max(history.length, (st.trophies || 0) + (st.cupTrophies || 0));
    if (total) total.textContent = trophyCount;
    const unread = GameEngine.getUnreadMessageCount();
    const badge = document.getElementById('profile-nav-badge');
    const inline = document.getElementById('profile-unread-inline');
    if (badge) {
      badge.textContent = unread > 9 ? '9+' : String(unread);
      badge.classList.toggle('hidden', unread === 0);
    }
    if (inline) inline.textContent = unread ? `(${unread} baru)` : '';
    if (st.mode !== 'TYCOON' && this.profileView === 'tycoon') this.profileView = 'trophies';
    this.renderProfileView();
  }

  static renderLifestyleMarkup(st, mode = st?.mode, surface = 'manager') {
    if (!st) return '';
    Lifestyle.ensure(st, mode);
    const star = surface === 'star';
    const esc = value => this.escapeHTML(value ?? '');
    const balance = Lifestyle.balance(st, mode);
    const locked = star && (st.activeMatch || st.pendingEvent);
    const actionAttr = star ? 'data-star-action' : 'data-lifestyle-action';
    const valueAttr = star ? 'data-star-value' : 'data-lifestyle-value';
    const walletLabel = star ? 'Uang pemain' : 'Uang pribadi';
    const walletNote = star
      ? 'Pemasukan pemain berasal dari gaji laga, sponsor, dan kerja sampingan yang tersedia untuk latar berjuang dari nol.'
      : 'Uang pribadi bertambah setelah laga dan tetap terpisah dari kas klub. Kharisma juga menambah pemasukan laga.';
    const history = (st.lifestyleHistory || []).slice(0, 3).map(item => item.type === 'charity'
      ? `Amal €${Number(item.amount || 0).toLocaleString('id-ID')}` : item.name).join(' · ');
    return `<section class="star-panel lifestyle-panel">
      <div class="star-panel-heading"><div><span>KEHIDUPAN DI LUAR LAPANGAN</span><h2>Aset, amal & kharisma</h2></div><b>${st.charisma} <small>KHARISMA</small></b></div>
      <div class="lifestyle-balance"><div><span>${walletLabel}</span><strong>€${balance.toLocaleString('id-ID')}</strong></div><div><span>Total amal</span><strong>€${Number(st.charityTotal || 0).toLocaleString('id-ID')}</strong></div></div>
      <p class="lifestyle-copy">${walletNote} Aset menaikkan kharisma; di Be a Star kharisma ikut membantu eksposur, sponsor, dan daya tarik klub.</p>
      <div class="lifestyle-assets">${Lifestyle.ASSETS.map(asset => {
        const owned = st.ownedAssets.includes(asset.id);
        const disabled = owned || balance < asset.price || locked;
        return `<article class="lifestyle-card"><span class="lifestyle-icon">${asset.icon}</span><div class="lifestyle-card-copy"><strong>${esc(asset.name)}</strong><span>${esc(asset.description)}</span><small>€${asset.price.toLocaleString('id-ID')} · +${asset.charisma} kharisma</small></div><button type="button" class="ufm-btn ${owned ? 'ufm-btn-slate' : 'ufm-btn-green'}" ${actionAttr}="${star ? (owned ? '' : 'buy-asset') : 'buy'}" ${valueAttr}="${asset.id}" ${disabled ? 'disabled' : ''}>${owned ? 'Dimiliki' : 'Beli'}</button></article>`;
      }).join('')}</div>
      <div class="lifestyle-charity"><h4>Berbagi untuk komunitas</h4><p>Donasi menambah kharisma dan tercatat di perjalanan karier.</p><div class="lifestyle-charity-actions">${Lifestyle.DONATIONS.map(item => `<button type="button" class="ufm-btn ufm-btn-slate" ${actionAttr}="${star ? 'donate' : 'donate'}" ${valueAttr}="${item.amount}" ${balance < item.amount || locked ? 'disabled' : ''}>€${item.amount.toLocaleString('id-ID')} · +${item.charisma}</button>`).join('')}</div></div>
      ${history ? `<div class="lifestyle-history">Aktivitas terakhir: ${esc(history)}</div>` : ''}
    </section>`;
  }

  static renderProfileView() {
    const st = GameEngine.state;
    if (!st) return;
    const trophyPanel = document.getElementById('profile-trophies-panel');
    const messagePanel = document.getElementById('profile-messages-panel');
    const redeemPanel = document.getElementById('profile-redeem-panel');
    const tycoonPanel = document.getElementById('profile-tycoon-panel');
    const lifestylePanel = document.getElementById('profile-lifestyle-panel');
    const switcher = document.getElementById('profile-switcher');
    if (!trophyPanel || !messagePanel || !redeemPanel || !tycoonPanel || !lifestylePanel || !switcher) return;
    const isTycoon = st.mode === 'TYCOON';
    const tycoonTab = document.getElementById('profile-tycoon-tab');
    if (tycoonTab) tycoonTab.classList.toggle('hidden', !isTycoon);
    if (!isTycoon && this.profileView === 'tycoon') this.profileView = 'trophies';
    switcher.style.gridTemplateColumns = 'repeat(2,minmax(0,1fr))';
    switcher.querySelectorAll('[data-profile-view]').forEach(btn =>
      btn.classList.toggle('active', btn.dataset.profileView === this.profileView));
    trophyPanel.classList.toggle('hidden', this.profileView !== 'trophies');
    messagePanel.classList.toggle('hidden', this.profileView !== 'messages');
    redeemPanel.classList.toggle('hidden', this.profileView !== 'redeem');
    tycoonPanel.classList.toggle('hidden', this.profileView !== 'tycoon');
    lifestylePanel.classList.toggle('hidden', this.profileView !== 'lifestyle');

    if (this.profileView === 'lifestyle') {
      lifestylePanel.innerHTML = this.renderLifestyleMarkup(st, st.mode, 'manager');
      return;
    }

    if (this.profileView === 'redeem') {
      const already = (st.redeemedCodes || []).includes('UFM9999');
      redeemPanel.innerHTML = `
        <div class="profile-redeem-card">
          <span class="profile-eyebrow">REWARD CODE</span>
          <h4>Redeem Kode</h4>
          <p>Masukkan kode hadiah untuk menerima €9.999.000.000 kas dan anggaran gaji.</p>
          <div class="profile-redeem-row">
            <input id="profile-redeem-code" class="ufm-input" maxlength="24" placeholder="Masukkan kode redeem" ${already ? 'disabled' : ''}/>
            <button id="btn-profile-redeem" class="ufm-btn ufm-btn-green" ${already ? 'disabled' : ''}>${already ? 'Sudah diklaim' : 'Klaim'}</button>
          </div>
          <small id="profile-redeem-feedback">${already ? 'Kode UFM9999 sudah digunakan pada save ini.' : 'Kode tersedia: UFM9999 · Klaim satu kali per save.'}</small>
        </div>`;
      return;
    }

    if (this.profileView === 'tycoon' && isTycoon) {
      const missions = GameEngine.getTycoonMissionProgress();
      const income = st.lastTycoonIncome || {};
      tycoonPanel.innerHTML = `
        <div class="tycoon-economy-grid">
          <div><span>Kas klub</span><strong>€${(st.budget / 1e6).toFixed(1)}M</strong></div>
          <div><span>Anggaran gaji/minggu</span><strong>€${((st.wageBudget || 0) / 1e6).toFixed(2)}M</strong></div>
          <div><span>Popularitas</span><strong>${st.popularity || 0}/100</strong></div>
          <div><span>Pemasukan terakhir</span><strong>€${((income.net || 0) / 1e6).toFixed(2)}M</strong></div>
        </div>
        <div class="profile-section-heading">Misi Klub</div>
        <div class="tycoon-mission-list">
          ${missions.map(m => `<article class="tycoon-mission ${m.claimed ? 'claimed' : m.complete ? 'complete' : ''}">
            <div class="tycoon-mission-copy"><strong>${this.escapeHTML(m.title)}</strong><span>${this.escapeHTML(m.description)}</span><small>${m.progress}/${m.target} ${this.escapeHTML(m.unit)} · Hadiah €${(m.reward / 1e6).toFixed(1)}M</small></div>
            <b>${m.claimed ? '✓ DIBAYAR' : m.complete ? 'SELESAI' : 'BERJALAN'}</b>
          </article>`).join('')}
        </div>
        <div class="tycoon-income-note">Pemasukan berasal dari tiket, sponsor berdasarkan popularitas, hadiah misi, dan bonus posisi akhir musim. Juara liga mendapat bonus €15M.</div>`;
      return;
    }

    if (this.profileView === 'trophies') {
      const trophies = [...(st.trophyHistory || [])].reverse();
      const legacyCount = Math.max(0, (st.trophies || 0) + (st.cupTrophies || 0) - trophies.length);
      trophyPanel.innerHTML = trophies.length || legacyCount ? `
        <div class="profile-trophy-grid">
          ${trophies.map(t => `
            <article class="profile-trophy-card">
              <div class="profile-trophy-icon">${t.type === 'CONTINENTAL' ? '🌍' : t.type === 'CUP' ? '🏆' : '🥇'}</div>
              <div class="profile-trophy-copy"><strong>${this.escapeHTML(t.name)}</strong><span>${this.escapeHTML(t.season || '')}</span><small>${this.escapeHTML(t.clubName || st.clubName)}</small></div>
              <span class="profile-trophy-tag">${t.type === 'CUP' ? 'CUP' : t.type === 'CONTINENTAL' ? 'CONTINENTAL' : 'LIGA'}</span>
            </article>`).join('')}
          ${legacyCount ? `<div class="profile-empty-note">${legacyCount} trofi dari save lama belum memiliki rincian kompetisi.</div>` : ''}
        </div>` : '<div class="profile-empty-note">Belum ada trofi. Kejar gelar liga atau piala pertamamu musim ini.</div>';
      return;
    }

    const messages = st.messages || [];
    messagePanel.innerHTML = messages.length ? `
      <div class="profile-message-list">
        ${messages.map(m => {
          const pending = m.status === 'PENDING';
          const offer = m.type === 'OFFER';
          const statusText = ({ PENDING: 'Menunggu keputusan', ACCEPTED: 'Diterima', REJECTED: 'Ditolak', PROMISED: 'Janji bermain', IGNORED: 'Diabaikan', EXPIRED: 'Kedaluwarsa' })[m.status] || m.status;
          return `<article class="profile-message-card ${!m.read ? 'unread' : ''}">
            <div class="profile-message-top"><span class="profile-message-kind">${offer ? 'TRANSFER' : 'RUANG GANTI'}</span><span class="profile-message-status">${this.escapeHTML(statusText)}</span></div>
            <h4>${this.escapeHTML(m.title || 'Pesan klub')}</h4>
            <p>${this.escapeHTML(m.body || '')}</p>
            <div class="profile-message-from">${this.escapeHTML(m.from || '')} · ${this.escapeHTML(m.season || st.season)} · Pekan ${m.week || '-'}</div>
            ${pending && offer ? `<div class="profile-message-actions"><button class="ufm-btn ufm-btn-green" data-message-action="accept" data-message-id="${this.escapeHTML(m.id)}">Terima tawaran</button><button class="ufm-btn ufm-btn-slate" data-message-action="reject" data-message-id="${this.escapeHTML(m.id)}">Tolak</button></div>` : ''}
            ${pending && !offer ? `<div class="profile-message-actions"><button class="ufm-btn ufm-btn-green" data-message-action="promise" data-message-id="${this.escapeHTML(m.id)}">Masukkan ke XI</button><button class="ufm-btn ufm-btn-slate" data-message-action="ignore" data-message-id="${this.escapeHTML(m.id)}">Abaikan</button></div>` : ''}
            ${!pending && !m.read ? `<div class="profile-message-actions"><button class="ufm-btn ufm-btn-slate" data-message-action="read" data-message-id="${this.escapeHTML(m.id)}">Tandai dibaca</button></div>` : ''}
          </article>`;
        }).join('')}
      </div>` : '<div class="profile-empty-note">Kotak pesan masih kosong. Tawaran transfer dan keluhan pemain akan muncul seiring berjalannya musim.</div>';
  }

  static handleProfileRedeem() {
    const input = document.getElementById('profile-redeem-code');
    const result = GameEngine.redeemCode(input?.value || '');
    const feedback = document.getElementById('profile-redeem-feedback');
    if (feedback) {
      feedback.textContent = result.ok ? result.text : result.reason;
      feedback.classList.toggle('success', !!result.ok);
    }
    if (result.ok) {
      SoundManager.coin();
      this.toast(result.text, 'ok');
      this.persist();
      this.renderTopAndHome();
      this.renderClubFinanceScreen();
      this.profileView = 'redeem';
      this.renderProfileScreen();
    } else {
      this.toast(result.reason, 'error');
    }
  }

  static handleProfileMessageAction(messageId, action) {
    const result = GameEngine.respondToInboxMessage(messageId, action);
    if (!result.ok) this.toast(result.reason || 'Aksi tidak dapat dilakukan.', 'error');
    else this.toast(result.text || 'Pesan diperbarui.', 'ok');
    this.persist();
    this.renderProfileScreen();
    this.renderSquadScreen();
    this.renderLineupScreen();
    this.renderTopAndHome();
  }

  /* ---------------- STANDINGS & FINANCE ---------------- */
  static renderStandingsScreen() {
    const st = GameEngine.state;
    if (!st) return;
    const tournaments = st.mode === 'ARCADE' ? [] : (st.tournaments || []);
    const competitions = [{ id: 'LEAGUE', name: st.mode === 'ARCADE' ? 'UCL Takeover' : st.leagueName }, ...tournaments.map(t => ({ id: t.id, name: t.name }))];
    if (!competitions.some(c => c.id === this.selectedCompetitionId)) this.selectedCompetitionId = 'LEAGUE';
    const tabs = document.getElementById('competition-tabs');
    if (tabs) tabs.innerHTML = competitions.map(c => `
      <button class="competition-tab ${this.selectedCompetitionId === c.id ? 'active' : ''}" data-competition-id="${this.escapeHTML(c.id)}">${this.escapeHTML(c.name)}</button>
    `).join('');
    const tournament = tournaments.find(t => t.id === this.selectedCompetitionId) || null;
    const isLeague = !tournament;
    const tableRows = tournament ? (tournament.standings || []) : st.standings;
    const tableWrap = document.getElementById('standings-wrap');
    const bracket = document.getElementById('tournament-bracket');
    const cupInfo = document.getElementById('cup-info');
    const tierLabel = st.mode === 'ARCADE' ? 'Mode Arcade' : st.tier === 2 ? 'Kasta 2' : 'Kasta 1';
    const phaseNames = { LEAGUE: 'Fase Liga', GROUP: tournament?.groupLabel ? `${tournament.groupLabel} · Fase Grup` : 'Fase Grup', KNOCKOUT: 'Fase Gugur' };
    const phaseLabel = tournament?.champion ? 'Juara' : tournament?.eliminated ? 'Tersingkir' : tournament
      ? `${phaseNames[tournament.phase] || 'Kompetisi'} · Laga ${Math.min((tournament.roundIndex || 0) + 1, tournament.phaseFixtureCount || 1)}/${tournament.phaseFixtureCount || 1}`
      : `${tierLabel} · Musim ${st.season}`;
    document.getElementById('table-title').textContent = tournament
      ? `${tournament.name}${tournament.groupLabel && tournament.phase === 'GROUP' ? ` · ${tournament.groupLabel}` : ''}`
      : st.mode === 'ARCADE' ? `Klasemen ${st.leagueName} · ${GameEngine.QUALIFY_SPOTS} besar lolos ke Perempat Final` : `Klasemen ${st.leagueName}`;
    if (cupInfo) cupInfo.textContent = tournament ? `${tierLabel} · ${phaseLabel}` : phaseLabel;
    if (tableWrap) tableWrap.hidden = !!tournament && !(tournament.standings?.length);
    if (bracket) bracket.hidden = !tournament;
    const tbody = document.querySelector('#standings-table tbody');
    const qualLine = isLeague && st.mode === 'ARCADE' && tableRows.length > GameEngine.QUALIFY_SPOTS
      ? GameEngine.QUALIFY_SPOTS : tournament?.kind === 'ucl' && tournament.phase === 'LEAGUE' ? 8
        : tournament?.kind === 'group-knockout' && tournament.phase === 'GROUP' ? 1 : 0;
    tbody.innerHTML = tableRows.map((r, i) => `
      <tr class="${r.clubId === st.clubId ? 'user-row' : ''}${qualLine && i < qualLine ? ' qual' : ''}${qualLine && i === qualLine - 1 ? ' qual-cut' : ''}">
        <td>${i + 1}</td><td>${this.escapeHTML(r.clubName)}</td><td>${r.played}</td>
        <td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td>
        <td>${r.gf}</td><td>${r.ga}</td><td>${r.gf - r.ga}</td><td>${r.pts}</td>
      </tr>`).join('');

    if (bracket && tournament) {
      const fixtureRows = (tournament.fixtures || []).map((fixture, index) => {
        const result = tournament.results?.[index];
        const label = fixture.cupRoundLabel || `Laga ${index + 1}`;
        const score = result ? `${result.gf}-${result.ga}${result.aggregate ? ` (Ag. ${result.aggregate.home}-${result.aggregate.away})` : ''}${result.penalty ? ` (${result.penalty.home}-${result.penalty.away} pen)` : ''}` : 'Belum dimainkan';
        return `<div class="bracket-row ${result ? 'played' : index === (tournament.results?.length || 0) ? 'next' : ''}">
          <span class="bracket-stage">${this.escapeHTML(label)}</span>
          <span class="bracket-opponent">${this.escapeHTML(fixture.name || 'Lawan belum ditentukan')}</span>
          <strong class="bracket-score">${this.escapeHTML(score)}</strong>
        </div>`;
      }).join('');
      const note = tournament.kind === 'ucl' && tournament.phase === 'LEAGUE'
        ? '36 klub berada dalam satu klasemen. Peringkat 1–8 langsung ke 16 besar; peringkat 9–24 masuk play-off.'
        : tournament.directQuarterfinal && tournament.phase === 'KNOCKOUT'
          ? 'Klub ini lolos langsung ke perempat final berdasarkan posisi di liga musim sebelumnya.'
        : tournament.kind === 'group-knockout' && tournament.phase === 'GROUP'
          ? 'Pemenang grup lolos ke fase gugur. Klasemen grup ini terpisah dari liga dan turnamen lain.'
          : tournament.champion ? `Juara ${tournament.name}.` : tournament.eliminated ? `Perjalanan ${tournament.name} selesai.` : 'Bagan kompetisi ini berdiri sendiri dan tidak mengubah klasemen liga.';
      bracket.innerHTML = `<p class="tournament-note">${this.escapeHTML(note)}</p>${fixtureRows || '<p class="tournament-note">Belum ada jadwal pertandingan.</p>'}`;
    }

    const list = document.getElementById('results-list');
    const selectedId = isLeague ? (st.mode === 'ARCADE' ? 'ARCADE' : 'LEAGUE') : tournament.id;
    const results = (st.results || []).filter(r => r.competitionId === selectedId ||
      (!r.competitionId && (selectedId === 'LEAGUE' ? r.competition === 'LEAGUE' : selectedId === 'ARCADE' ? r.competition === 'ARCADE' : r.competition === 'CUP' && st.cup?.id === selectedId)))
      .slice().reverse();
    list.innerHTML = results.length ? results.map(r => `
      <div class="st-row ${r.result === 'W' ? 'win' : r.result === 'D' ? 'draw' : 'loss'}">
        <span>${r.result}</span>
        <span class="st-opp">${this.escapeHTML(r.opponent)}</span>
        <strong>${r.gf}-${r.ga}</strong>
      </div>`).join('') : '<div style="color:#94a3b8;font-size:12.5px">Belum ada pertandingan dimainkan.</div>';
  }

  static renderClubFinanceScreen() {
    const st = GameEngine.state;
    if (!st) return;
    const tycoonFinance = st.mode === 'TYCOON';
    const incomeLine = tycoonFinance
      ? `Popularitas ${st.popularity || 0}/100 · Anggaran gaji/minggu €${((st.wageBudget || 0) / 1e6).toFixed(2)}M · Pemasukan mengikuti tiket dan sponsor.`
      : `Pendapatan tiket / pekan: €${((st.stadiumLevel * 20000 * st.ticketPrice) / 1e6).toFixed(2)}M · Gaji / pekan: ${this.fmtM(GameEngine.getWeeklyWages())}`;
    document.getElementById('finance-content').innerHTML = `
      <h3>${icon('wallet','sm')} Finansial &amp; Stadion</h3>
      <p style="margin:6px 0;font-size:13px">Kas: <strong style="color:#facc15">€${(st.budget / 1e6).toFixed(2)} Juta</strong> · Stadion: <strong>${this.escapeHTML(st.stadium)}</strong> (Lv.${st.stadiumLevel})</p>
      <p style="margin:0 0 10px;font-size:12px;color:#94a3b8">${incomeLine} · Gaji berjalan: ${this.fmtM(GameEngine.getWeeklyWages())}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="btn-up-stadium" class="ufm-btn ufm-btn-gold">Upgrade Stadion (€5.0M)</button>
        <button id="btn-up-train" class="ufm-btn ufm-btn-blue">Training Camp +1 OVR (€2.5M)</button>
      </div>`;
    document.getElementById('btn-up-stadium').onclick = () => {
      if (st.budget < 5000000) return this.toast('Kas tidak cukup!', 'error');
      SoundManager.coin(); st.budget -= 5000000; st.stadiumLevel++;
      this.persist(); this.renderTopAndHome(); this.renderClubFinanceScreen();
    };
    document.getElementById('btn-up-train').onclick = () => {
      if (st.budget < 2500000) return this.toast('Kas tidak cukup!', 'error');
      SoundManager.coin(); st.budget -= 2500000;
      st.squad.forEach(p => { if (p.overall < 94) p.overall++; });
      this.persist(); this.renderTopAndHome(); this.renderLineupScreen(); this.renderSquadScreen(); this.renderClubFinanceScreen();
    };
  }

  static switchTab(tabId) {
    SoundManager.click();
    document.querySelectorAll('.tab-screen').forEach(s => s.classList.toggle('active', s.id === tabId));
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
    if (tabId !== 'tab-match' && this.view && this.view.running && !this.view.paused) {
      // pindah tab saat live: jeda otomatis & tombol menunjukkan status yang benar
      this.view.paused = true;
      this.setPauseBtn(true);
    }
    if (tabId === 'tab-match' && this.view) setTimeout(() => this.view.resize(), 30);
    if (tabId === 'tab-match') this.reviseLiveMatchIfChanged();
    if (tabId === 'tab-profile') this.renderProfileScreen();
    if (tabId === 'tab-club' && GameEngine.state?.mode === 'TYCOON' && (!this.lastSearch || !this.lastSearch.length)) {
      this.lastSearch = OnlineDataService.getTycoonFreeAgents(GameEngine.state.leagueId);
      this.renderTransferResults();
    }

    // Line-up: pas satu layar (tanpa scroll)
    const onTactics = tabId === 'tab-tactics';
    const onMatch = tabId === 'tab-match';
    document.getElementById('app').classList.toggle('tactics-on', onTactics);
    document.getElementById('app').classList.toggle('match-on', onMatch);      // layar penuh: header & nav disembunyikan
    document.body.classList.toggle('tactics-lock', onTactics || onMatch);
    if (onTactics || onMatch) this.fitLineupToScreen();
    window.scrollTo({ top: 0, behavior: (onTactics || onMatch) ? 'auto' : 'smooth' });
  }

  /** Tinggi tab Line-up = tinggi layar - header - nav bawah, supaya formasi + bangku + tombol Play muat tanpa scroll. */
  static fitLineupToScreen() {
    const tabs = ['tab-tactics', 'tab-match'].map(id => document.getElementById(id)).filter(Boolean);
    if (!tabs.length) return;
    const header = document.querySelector('.ufm-topbar')?.offsetHeight || 0;
    const bar = document.querySelector('.ufm-club-bar');
    const barH = bar && getComputedStyle(bar).display !== 'none' ? bar.offsetHeight : 0;
    const nav = document.querySelector('.ufm-bottom-nav')?.offsetHeight || 0;
    const vh = window.visualViewport?.height || window.innerHeight;
    tabs.forEach(t => t.style.setProperty('--lineup-h', `${Math.max(300, Math.floor(vh - header - barH - nav))}px`));
  }

  /* ---------------- EVENTS ---------------- */
  static bindEvents() {
    document.getElementById('star-career').addEventListener('click', (event) => {
      const button = event.target.closest('[data-star-action]');
      if (!button || button.disabled) return;
      SoundManager.click();
      this.handleBeAStarAction(button.dataset.starAction, button.dataset.starValue || '');
    });
    window.addEventListener('resize', () => this.fitLineupToScreen());
    window.addEventListener('orientationchange', () => setTimeout(() => this.fitLineupToScreen(), 250));
    document.querySelectorAll('.nav-item[data-tab]').forEach(btn => {
      btn.onclick = () => this.switchTab(btn.dataset.tab);
    });
    const profileSwitcher = document.getElementById('profile-switcher');
    if (profileSwitcher) profileSwitcher.addEventListener('click', (e) => {
      const button = e.target.closest('[data-profile-view]');
      if (!button) return;
      this.profileView = button.dataset.profileView;
      this.renderProfileView();
    });
    const profileMessages = document.getElementById('profile-messages-panel');
    if (profileMessages) profileMessages.addEventListener('click', (e) => {
      const button = e.target.closest('[data-message-action]');
      if (!button) return;
      this.handleProfileMessageAction(button.dataset.messageId, button.dataset.messageAction);
    });
    const profileLifestyle = document.getElementById('profile-lifestyle-panel');
    if (profileLifestyle) profileLifestyle.addEventListener('click', (event) => {
      const button = event.target.closest('[data-lifestyle-action]');
      if (!button || button.disabled || !GameEngine.state) return;
      const result = button.dataset.lifestyleAction === 'buy'
        ? Lifestyle.buy(GameEngine.state, button.dataset.lifestyleValue)
        : Lifestyle.donate(GameEngine.state, Number(button.dataset.lifestyleValue));
      if (!result.ok) return this.toast(result.text, 'error');
      this.persist();
      this.renderProfileView();
      this.toast(result.text, 'ok');
    });
    const profileRedeem = document.getElementById('profile-redeem-panel');
    if (profileRedeem) {
      profileRedeem.addEventListener('click', (e) => {
        if (e.target.closest('#btn-profile-redeem')) this.handleProfileRedeem();
      });
      profileRedeem.addEventListener('keydown', (e) => {
        if (e.target.id === 'profile-redeem-code' && e.key === 'Enter') this.handleProfileRedeem();
      });
    }
    document.getElementById('btn-logo-home').onclick = () => this.switchTab('tab-home');
    document.getElementById('btn-lineup-back').onclick = () => this.switchTab('tab-home');
    document.getElementById('btn-change-club').onclick = () => this.openNewGame();

    const bindBtn = (id, fn) => {
      const el = document.getElementById(id);
      el.onclick = () => { SoundManager.click(); fn(); };
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.onclick(); } };
    };
    bindBtn('btn-new-game', () => this.openNewGame());
    bindBtn('btn-play-game', () => this.playGame());

    document.getElementById('widget-next-match').onclick = () => this.switchTab('tab-tactics');
    document.getElementById('widget-standings-mini').onclick = () => this.switchTab('tab-competitions');
    document.getElementById('competition-tabs')?.addEventListener('click', (e) => {
      const button = e.target.closest('[data-competition-id]');
      if (!button) return;
      SoundManager.click();
      this.selectedCompetitionId = button.dataset.competitionId;
      this.renderStandingsScreen();
    });

    document.getElementById('btn-sfx-toggle').onclick = (e) => {
      const muted = SoundManager.toggleMute();
      e.currentTarget.textContent = muted ? '🔇' : '🔊';
    };

    document.getElementById('box-captain').onclick = () => {
      SoundManager.click();
      const st = GameEngine.state;
      const xi = st.squad.slice(0, 11);
      if (!xi.length) return this.toast('Rekrut pemain terlebih dahulu.', 'error');
      const cur = xi.findIndex(p => p.id === st.captainId);
      st.captainId = xi[(cur + 1) % xi.length].id;
      this.persist();
      this.renderLineupScreen();
      this.renderSquadScreen();
    };
    document.getElementById('box-presion').onclick = () => {
      SoundManager.click();
      const modes = ['Soft', 'Medium', 'High'];
      const cur = modes.indexOf(GameEngine.state.presion || 'Soft');
      GameEngine.state.presion = modes[(cur + 1) % modes.length];
      this.persist();
      this.renderLineupScreen();
    };
    document.getElementById('formation-select').addEventListener('change', (e) => {
      const f = e.target.value;
      if (!GameEngine.state || !f || f === GameEngine.state.formation) return;
      SoundManager.swap();
      this.selectedSwapIndex = null;
      GameEngine.applyFormation(f);
      this.persist();
      this.renderLineupScreen();
      this.renderSquadScreen();
    });
    document.getElementById('btn-auto-pick').onclick = () => {
      SoundManager.swap();
      this.selectedSwapIndex = null;
      GameEngine.autoPickXI();
      this.persist();
      this.renderLineupScreen();
      this.renderSquadScreen();
      this.toast(`Susunan terbaik dipilih (${GameEngine.state.formation})`, 'ok');
    };
    document.getElementById('tab-tactics').addEventListener('click', (e) => {
      if (e.target.closest('#btn-rest-manage')) this.switchTab('tab-squad');
    });

    document.getElementById('btn-squad-to-lineup').onclick = () => this.switchTab('tab-tactics');
    document.getElementById('squad-filter').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-filter]');
      if (!chip) return;
      SoundManager.click();
      this.squadFilter = chip.dataset.filter;
      this.renderSquadScreen();
    });
    document.getElementById('squad-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (btn) this.handleSquadAction(btn.dataset.act, btn.dataset.id);
    });

    document.getElementById('btn-lineup-play').onclick = () => {
      if (GameEngine.state.seasonFinished) {
        this.toast('Musim sudah selesai. Mulai musim baru di tab Kompetisi.', 'error');
        return;
      }
      if (this.isMatchRunning) {            // kembali ke laga yang sedang dijeda
        this.switchTab('tab-match');
        if (this.view) this.view.paused = false;
        this.setPauseBtn(false);
        return;
      }
      this.switchTab('tab-match');
      this.prepareMatchScreen();
    };

    document.getElementById('btn-play-live').onclick = () => this.runMatch(false);
    document.getElementById('btn-match-back').onclick = () => { SoundManager.click(); this.switchTab('tab-tactics'); };

    document.getElementById('btn-pause').onclick = () => {
      if (!this.view) return;
      SoundManager.click();
      this.view.paused = !this.view.paused;
      this.setPauseBtn(this.view.paused);
    };
    const cycleSpeed = () => {
      if (!this.view) return;
      SoundManager.click();
      const order = [1, 2, 4];
      const i = order.indexOf(this.view.speed);
      this.view.speed = order[(i + 1) % order.length];
      this.setSpeedUI(this.view.speed);
    };
    document.getElementById('btn-speed').onclick = cycleSpeed;
    document.getElementById('btn-speed-top').onclick = cycleSpeed;
    document.getElementById('btn-m-tactics').onclick = () => {
      SoundManager.click();
      this.renderLineupScreen();
      this.switchTab('tab-tactics');             // laga otomatis dijeda saat keluar dari tab pertandingan
      const panel = document.querySelector('.subs-panel');
      if (panel) { panel.classList.remove('pulse'); void panel.offsetWidth; panel.classList.add('pulse'); setTimeout(() => panel.classList.remove('pulse'), 1500); }
      this.toast('Ubah formasi atau tukar pemain, lalu tekan Lanjut laga. Sisa laga ikut berubah.', 'ok');
    };
    document.getElementById('comm-switch').addEventListener('click', (e) => {
      const b = e.target.closest('[data-comm]');
      if (!b) return;
      SoundManager.click();
      this.setCommTab(b.dataset.comm);
    });

    document.getElementById('btn-next-week').onclick = () => {
      SoundManager.click();
      if (this.pendingSeasonEnd) {
        const end = this.pendingSeasonEnd;
        this.pendingSeasonEnd = null;
        this.showSeasonModal(end);
        this.prepareMatchScreen();
        return;
      }
      this.prepareMatchScreen();
      this.switchTab('tab-tactics');
    };

    const seasonTabs = document.getElementById('season-summary-tabs');
    if (seasonTabs) seasonTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-season-tab]');
      if (!tab) return;
      this.seasonSummaryTab = tab.dataset.seasonTab;
      this.renderSeasonSummaryTab();
    });

    document.getElementById('season-new').onclick = async () => {
      SoundManager.click();
      GameEngine.startNewSeason();
      this.pendingSeasonEnd = null;
      document.getElementById('season-modal').classList.add('hidden');
      await StorageManager.saveGame('ACTIVE_CAREER_V6', GameEngine.state);
      this.refreshAllScreens();
      this.switchTab('tab-home');
      this.toast(`Musim ${GameEngine.state.season} dimulai!`, 'ok');
      this.showLifeReport(GameEngine.state.lifeReport);
      this.startSquadSync();
    };
    document.getElementById('season-change').onclick = () => {
      document.getElementById('season-modal').classList.add('hidden');
      this.openNewGame();
    };

    document.getElementById('focus-options').addEventListener('click', (e) => {
      const b = e.target.closest('[data-focus]');
      if (b) this.handleFocusPick(b.dataset.focus);
    });
    document.getElementById('focus-scout').onclick = () => this.handleScout();
    document.getElementById('focus-all').onclick = () => this.handleFocusAll();
    document.getElementById('focus-close').onclick = () => document.getElementById('focus-modal').classList.add('hidden');
    document.getElementById('life-close').onclick = () => document.getElementById('life-modal').classList.add('hidden');
    document.getElementById('life-tabs').addEventListener('click', (e) => {
      const t = e.target.closest('[data-life-tab]');
      if (!t) return;
      this.lifeTab = t.dataset.lifeTab;
      this.renderLifeReport();
    });

    document.getElementById('takeover-skip').onclick = () => {
      SoundManager.click();
      document.getElementById('takeover-modal').classList.add('hidden');
    };

    document.getElementById('btn-search-online').onclick = () => this.runPlayerSearch();
    document.getElementById('input-search-player').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.runPlayerSearch();
    });
    document.getElementById('transfer-results').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-buy]');
      if (btn) this.handleBuy(Number(btn.dataset.buy));
    });

    // tab kompetisi: tombol musim baru saat selesai
    document.getElementById('tab-competitions').addEventListener('click', (e) => {
      if (e.target.closest('#btn-season-summary')) {
        this.showSeasonModal({ type: 'FINISHED', title: `Musim ${GameEngine.state.season}`, text: 'Ringkasan hasil terakhir.' });
      }
    });
  }
}

window.addEventListener('DOMContentLoaded', () => AppV5.init());
