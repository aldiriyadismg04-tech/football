import { OnlineDataService } from '../database/OnlineDataService.js';
import { PlayerData } from '../systems/PlayerData.js';
import { PlayerLife } from '../systems/PlayerLife.js';

export class GameEngine {
  static state = null;

  /** Tanggal kalender career: 1 Agu (awal musim) -> 31 Mei, mengikuti pekan yang sudah dimainkan. */
  static getGameDate(st = this.state) {
    const y = parseInt(String(st?.season || '2026/2027').split('/')[0], 10) || 2026;
    const start = Date.UTC(y, 7, 1), end = Date.UTC(y + 1, 4, 31);
    const total = Math.max(1, st?.totalWeeks || 1);
    const frac = Math.min(1, Math.max(0, ((st?.week || 1) - 1) / total));
    return new Date(start + (end - start) * frac);
  }

  /** Hubungkan state ke sistem data pemain (registry, kalender, cache). */
  static bindLife(st = this.state) {
    PlayerData.bindState(st || null);
    PlayerData.getGameDate = () => this.getGameDate(this.state);
  }

  static FORMATION_COORDS_HORIZONTAL = {
    '3-5-2': [
      { role: 'GK', x: 8, y: 50 },
      { role: 'CB', x: 23, y: 26 }, { role: 'CB', x: 23, y: 52 }, { role: 'CB', x: 23, y: 78 },
      { role: 'FB', x: 47, y: 14 }, { role: 'M', x: 43, y: 52 }, { role: 'FB', x: 47, y: 86 },
      { role: 'M', x: 60, y: 36 }, { role: 'M', x: 60, y: 68 },
      { role: 'F', x: 80, y: 32 }, { role: 'F', x: 80, y: 70 }
    ],
    '4-3-3': [
      { role: 'GK', x: 8, y: 50 },
      { role: 'FB', x: 25, y: 16 }, { role: 'CB', x: 23, y: 38 }, { role: 'CB', x: 23, y: 62 }, { role: 'FB', x: 25, y: 84 },
      { role: 'M', x: 52, y: 28 }, { role: 'M', x: 48, y: 50 }, { role: 'M', x: 52, y: 72 },
      { role: 'F', x: 78, y: 20 }, { role: 'F', x: 82, y: 50 }, { role: 'F', x: 78, y: 80 }
    ],
    '4-2-3-1': [
      { role: 'GK', x: 8, y: 50 },
      { role: 'FB', x: 24, y: 16 }, { role: 'CB', x: 22, y: 38 }, { role: 'CB', x: 22, y: 62 }, { role: 'FB', x: 24, y: 84 },
      { role: 'M', x: 44, y: 36 }, { role: 'M', x: 44, y: 64 },
      { role: 'M', x: 64, y: 20 }, { role: 'M', x: 64, y: 50 }, { role: 'M', x: 64, y: 80 },
      { role: 'F', x: 84, y: 50 }
    ],
    '4-4-2': [
      { role: 'GK', x: 8, y: 50 },
      { role: 'FB', x: 25, y: 16 }, { role: 'CB', x: 23, y: 38 }, { role: 'CB', x: 23, y: 62 }, { role: 'FB', x: 25, y: 84 },
      { role: 'M', x: 52, y: 16 }, { role: 'M', x: 50, y: 38 }, { role: 'M', x: 50, y: 62 }, { role: 'M', x: 52, y: 84 },
      { role: 'F', x: 80, y: 35 }, { role: 'F', x: 80, y: 65 }
    ],
    '3-4-3': [
      { role: 'GK', x: 8, y: 50 },
      { role: 'CB', x: 24, y: 24 }, { role: 'CB', x: 22, y: 50 }, { role: 'CB', x: 24, y: 76 },
      { role: 'FB', x: 50, y: 16 }, { role: 'M', x: 48, y: 38 }, { role: 'M', x: 48, y: 62 }, { role: 'FB', x: 50, y: 84 },
      { role: 'F', x: 78, y: 22 }, { role: 'F', x: 82, y: 50 }, { role: 'F', x: 78, y: 78 }
    ],
    '5-3-2': [
      { role: 'GK', x: 8, y: 50 },
      { role: 'FB', x: 26, y: 12 }, { role: 'CB', x: 22, y: 31 }, { role: 'CB', x: 20, y: 50 }, { role: 'CB', x: 22, y: 69 }, { role: 'FB', x: 26, y: 88 },
      { role: 'M', x: 52, y: 28 }, { role: 'M', x: 48, y: 50 }, { role: 'M', x: 52, y: 72 },
      { role: 'F', x: 80, y: 35 }, { role: 'F', x: 80, y: 65 }
    ]
  };

  static BENCH_SIZE = 12;
  static MIN_SQUAD = 16;
  static MAX_SQUAD = 30;
  static POS_ORDER = { GK: 0, CB: 1, FB: 2, M: 3, F: 4 };

  /** Fase UCL Takeover: QF -> SF -> Final (3 laga gugur, tidak ada unlimited match). */
  static LEAGUE_MATCHES = 4;      // jumlah laga fase liga UCL
  static QUALIFY_SPOTS = 8;       // 8 besar klasemen lolos ke perempat final
  static ARCADE_TEAMS = 16;       // total tim di klasemen UCL (kamu + 15 klub elite)

  static ARCADE_STAGES = [
    { key: 'LEAGUE', label: 'Fase Liga', matches: 4 },
    { key: 'QF', label: 'Perempat Final', matches: 2 },
    { key: 'SF', label: 'Semifinal', matches: 1 },
    { key: 'FINAL', label: 'Final', matches: 1 }
  ];

  /** Peserta UCL Takeover: klub pilihanmu + klub elite terkuat (total ARCADE_TEAMS). */
  static buildArcadeClubs(club) {
    const elites = OnlineDataService.UCL_ELITE_CLUBS
      .filter(e => e.name.toLowerCase() !== club.name.toLowerCase())
      .sort((a, b) => b.reputation - a.reputation)
      .slice(0, this.ARCADE_TEAMS - 1);
    return [club, ...elites];
  }

  /** Fase liga: lawan acak sebanyak LEAGUE_MATCHES. */
  static buildArcadeLeagueFixtures(clubs, userId) {
    return clubs
      .filter(c => c.id !== userId)
      .sort(() => Math.random() - 0.5)
      .slice(0, this.LEAGUE_MATCHES)
      .map(o => ({ ...o, stage: 'LEAGUE' }));
  }

  /** Fase gugur: lawan diundi dari klub yang ikut lolos 8 besar. */
  static buildKnockoutFixtures(standings, clubs, userId) {
    const qualified = new Set(standings.slice(0, this.QUALIFY_SPOTS).map(r => r.clubId));
    const pool = clubs.filter(c => c.id !== userId && qualified.has(c.id)).sort(() => Math.random() - 0.5);
    while (pool.length < 4) pool.push(...clubs.filter(c => c.id !== userId && !pool.includes(c)).slice(0, 4 - pool.length));
    return [
      { ...pool[0], stage: 'QF' }, { ...pool[1], stage: 'QF' },
      { ...pool[2], stage: 'SF' }, { ...pool[3], stage: 'FINAL' }
    ];
  }

  static buildDomesticCup(leagueId, allClubs, userId) {
    const profile = OnlineDataService.LEAGUE_PROFILES[leagueId] || OnlineDataService.LEAGUE_PROFILES.ENG;
    let entrants = [...new Map((allClubs || []).map(c => [c.id, c])).values()];
    if (leagueId === 'IDN') {
      const top = entrants.filter(c => c.tier === 1);
      const second = entrants.filter(c => c.tier === 2);
      const selectedSecond = second.slice(0, 18);
      const user = second.find(c => c.id === userId);
      if (user && !selectedSecond.some(c => c.id === userId)) selectedSecond[selectedSecond.length - 1] = user;
      entrants = [...top, ...selectedSecond];
    }
    const pool = entrants.filter(c => c.id !== userId).sort(() => Math.random() - 0.5);
    const roundLabels = profile.cupRounds || ['Babak 32 Besar', '16 Besar', 'Perempat Final', 'Semifinal', 'Final'];
    const fixtures = roundLabels.map((label, i) => {
      const opponent = pool[i % Math.max(1, pool.length)] || entrants.find(c => c.id !== userId);
      return opponent ? { ...opponent, type: 'CUP', cupRound: i, cupRoundLabel: label } : null;
    }).filter(Boolean);
    return {
      name: profile.cup,
      fixtures,
      results: [],
      roundIndex: 0,
      groupPoints: 0,
      eliminated: false,
      champion: false
    };
  }

  static makeTournamentTable(clubs) {
    return [...new Map((clubs || []).map(c => [c.id, c])).values()].map(c => ({
      clubId: c.id, clubName: c.name, logo: c.logo || '', overall: c.reputation || c.overall || 70, played: 0,
      won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0
    }));
  }

  static uclClubKey(name = '') {
    const key = this.nameKey(name);
    const aliases = {
      barcelona: 'fcbarcelona', bayernmunchen: 'bayernmunich', inter: 'intermilan',
      mancity: 'manchestercity', manunited: 'manchesterunited', paris: 'parissaintgermain',
      porto: 'fcporto', psv: 'psveindhoven', roma: 'asroma', leipzig: 'rbleipzig',
      stuttgart: 'vfbstuttgart', lille: 'losclille', lens: 'rclens', villarreal: 'villarrealcf'
    };
    return aliases[key] || key;
  }

  static isUclParticipant(clubName) {
    const key = this.uclClubKey(clubName);
    return OnlineDataService.UCL_2026_CLUB_NAMES.some(name => this.uclClubKey(name) === key);
  }

  static buildUclParticipants(userClub, seasonContext = {}) {
    const pool = [...OnlineDataService.UCL_ELITE_CLUBS];
    OnlineDataService.LEAGUES.forEach(league => pool.push(...OnlineDataService.buildClubList(league, 1)));
    const byName = new Map();
    pool.forEach(club => {
      const key = this.uclClubKey(club.name);
      if (key && !byName.has(key)) byName.set(key, club);
    });
    let participants = OnlineDataService.UCL_2026_CLUB_NAMES.map(name => {
      if (this.uclClubKey(name) === this.uclClubKey(userClub.name)) return { ...userClub };
      const known = byName.get(this.uclClubKey(name));
      return known ? { ...known, name } : {
        id: `UCL_2026_${this.uclClubKey(name)}`, name, league: 'UEFA', tier: 1,
        stadium: `${name} Stadium`, logo: OnlineDataService.makeCrest(name), reputation: 76,
        budget: 45000000
      };
    });
    const slotsByLeague = { ENG: 5, ESP: 5, ITA: 4, GER: 4, FRA: 3, POR: 2, NED: 2 };
    const slots = slotsByLeague[seasonContext.leagueId] || 0;
    const previousTop = seasonContext.lastSeasonTables?.top || [];
    if (slots && previousTop.length) {
      const localPool = seasonContext.allClubs || [];
      const qualified = previousTop.slice(0, slots).map((row, index) => {
        const club = localPool.find(c => c.id === row.clubId);
        return club || {
          id: row.clubId || `UCL_${seasonContext.leagueId}_${index}`,
          name: row.clubName, league: seasonContext.leagueId, tier: 1,
          logo: row.logo || OnlineDataService.makeCrest(row.clubName), reputation: 76
        };
      }).filter(c => c.name);
      participants = participants.filter(c => c.league !== seasonContext.leagueId).concat(qualified);
    }
    if (!participants.some(c => c.id === userClub.id) && this.isUclParticipant(userClub.name)) {
      const replaceIndex = participants.findIndex(c => c.league === userClub.league);
      if (replaceIndex >= 0) participants[replaceIndex] = { ...userClub };
    }
    return participants;
  }

  static buildTournament(definition, entrants, userClub) {
    const tournament = {
      id: definition.id, name: definition.name, kind: definition.kind,
      fixtures: [], results: [], roundIndex: 0, eliminated: false, champion: false,
      doubleLegRounds: [...(definition.doubleLegRounds || [])],
      phase: definition.kind === 'ucl' ? 'LEAGUE' : definition.kind === 'group-knockout' ? 'GROUP' : 'KNOCKOUT'
    };
    if (definition.kind === 'ucl') {
      tournament.participants = this.buildUclParticipants(userClub, definition.seasonContext || {});
      tournament.standings = this.makeTournamentTable(tournament.participants);
      const pool = tournament.participants.filter(c => c.id !== userClub.id);
      for (let i = 0; i < 8; i++) {
        const opponent = pool[i % pool.length];
        tournament.fixtures.push({ ...opponent, type: 'TOURNAMENT', tournamentId: tournament.id,
          tournamentStage: 'LEAGUE', tournamentRoundIndex: i, cupRoundLabel: `Fase Liga · MD ${i + 1}` });
      }
      tournament.phaseFixtureCount = tournament.fixtures.length;
      return tournament;
    }
    if (definition.kind === 'group-knockout') {
      const known = [...new Map((entrants || []).map(c => [c.id, c])).values()];
      const key = value => this.nameKey(value).replace(/(footballclub|club|fc)$/g, '');
      const groups = definition.groups || [];
      let groupIndex = groups.findIndex(names => names.some(name => {
        const a = key(name), b = key(userClub.name);
        return a === b || a.includes(b) || b.includes(a);
      }));
      if (groupIndex < 0) groupIndex = 0;
      const resolveClub = (name, i) => {
        const wanted = key(name);
        return known.find(c => {
          const actual = key(c.name);
          return actual === wanted || actual.includes(wanted) || wanted.includes(actual);
        }) || { id: `ILEAGUE_${wanted}`, name, league: 'IDN', tier: 1,
          logo: OnlineDataService.makeCrest(name), reputation: 70 - i };
      };
      const mappedGroups = groups.map(names => names.map(resolveClub));
      if (!mappedGroups.length) mappedGroups.push([userClub]);
      const directNames = definition.directQuarterfinalQualifiers || [];
      const directName = directNames.find(name => {
        const a = key(name), b = key(userClub.name);
        return a === b || a.includes(b) || b.includes(a);
      });
      const directClubs = directNames.map(resolveClub);
      tournament.participants = [...new Map([...mappedGroups.flat(), ...directClubs].map(c => [c.id, c])).values()];
      tournament.directQuarterfinal = !!directName;
      if (directName) {
        tournament.phase = 'KNOCKOUT';
        tournament.groupLabel = 'Babak 8 Besar';
        tournament.groupClubs = [];
        tournament.standings = [];
        const pool = tournament.participants.filter(c => c.id !== userClub.id).sort(() => Math.random() - 0.5);
        tournament.fixtures = ['Perempat Final','Semifinal','Final'].map((label, i) => ({
          ...(pool[i % Math.max(1, pool.length)] || userClub), type: 'TOURNAMENT', tournamentId: tournament.id,
          tournamentStage: 'KNOCKOUT', tournamentRoundIndex: i, tournamentLeg: 0, cupRoundLabel: label
        }));
        tournament.phaseFixtureCount = tournament.fixtures.length;
        return tournament;
      }
      const groupNames = groups[groupIndex] || [];
      let userIndex = groupNames.findIndex(name => {
        const a = key(name), b = key(userClub.name);
        return a === b || a.includes(b) || b.includes(a);
      });
      if (userIndex < 0) userIndex = 0;
      mappedGroups[groupIndex][userIndex] = userClub;
      tournament.participants = [...new Map([...mappedGroups.flat(), ...directClubs].map(c => [c.id, c])).values()];
      const group = mappedGroups[groupIndex];
      tournament.groupClubs = group;
      tournament.groupLabel = `Grup ${String.fromCharCode(65 + groupIndex)}`;
      tournament.standings = this.makeTournamentTable(group);
      group.filter(c => c.id !== userClub.id).forEach((opponent, i) => {
        tournament.fixtures.push({ ...opponent, type: 'TOURNAMENT', tournamentId: tournament.id,
          tournamentStage: 'GROUP', tournamentRoundIndex: i, cupRoundLabel: `Fase Grup · MD ${i + 1}` });
      });
      tournament.phaseFixtureCount = tournament.fixtures.length;
      return tournament;
    }
    const rounds = definition.rounds || ['Babak 32 Besar','16 Besar','Perempat Final','Semifinal','Final'];
    const pool = entrants.filter(c => c.id !== userClub.id).sort(() => Math.random() - 0.5);
    tournament.fixtures = rounds.flatMap((label, i) => {
      const opponent = pool[i % Math.max(1, pool.length)] || userClub;
      const legs = tournament.doubleLegRounds.includes(label) ? [1, 2] : [0];
      return legs.map(leg => ({
        ...opponent, type: 'TOURNAMENT', tournamentId: tournament.id, tournamentStage: 'KNOCKOUT',
        tournamentRoundIndex: i, tournamentLeg: leg, cupRoundLabel: leg ? `${label} · Leg ${leg}` : label
      }));
    });
    tournament.phaseFixtureCount = tournament.fixtures.length;
    return tournament;
  }

  static buildSeasonTournaments(leagueId, allClubs, userClub, tier = 1, seasonContext = {}) {
    const profile = OnlineDataService.LEAGUE_PROFILES[leagueId] || OnlineDataService.LEAGUE_PROFILES.ENG;
    const context = { ...seasonContext, leagueId, allClubs };
    const definitions = profile.tournaments || [{ id: 'DOMESTIC_CUP', name: profile.cup, kind: 'knockout', rounds: profile.cupRounds }];
    return definitions.filter(def => {
      if (def.kind !== 'ucl') return true;
      const slots = { ENG: 5, ESP: 5, ITA: 4, GER: 4, FRA: 3, POR: 2, NED: 2 }[leagueId] || 0;
      const previousRank = (context.lastSeasonTables?.top || []).findIndex(r =>
        r.clubId === userClub.id || this.uclClubKey(r.clubName || '') === this.uclClubKey(userClub.name));
      const qualifiedLastSeason = previousRank >= 0 && previousRank < slots;
      const official2026Season = String(context.season || '2026/2027').startsWith('2026/');
      return tier === 1 && leagueId !== 'IDN' && (qualifiedLastSeason || (official2026Season && this.isUclParticipant(userClub.name)));
    }).map(def => {
      let seasonDefinition = def;
      if (leagueId === 'IDN' && def.kind === 'group-knockout' && context.lastSeasonTables?.top?.length) {
        const directRows = context.lastSeasonTables.top.slice(0, 2);
        const directClubs = directRows.map(row => allClubs.find(c => c.id === row.clubId) || {
          id: row.clubId, name: row.clubName, league: leagueId, tier: 1,
          logo: row.logo || OnlineDataService.makeCrest(row.clubName), reputation: 70
        }).filter(c => c.name);
        const directIds = new Set(directClubs.map(c => c.id));
        const groupPool = [...allClubs].filter(c => !directIds.has(c.id)).sort(() => Math.random() - 0.5).slice(0, 36);
        const groups = Array.from({ length: 12 }, (_, index) => groupPool.slice(index * 3, index * 3 + 3).map(c => c.name));
        seasonDefinition = { ...def, groups, directQuarterfinalQualifiers: directClubs.map(c => c.name) };
      }
      if (def.kind === 'ucl') seasonDefinition = { ...seasonDefinition, seasonContext: context };
      return this.buildTournament(seasonDefinition, allClubs, userClub);
    });
  }

  static buildMultiCompetitionCalendar(leagueFixtures, tournaments) {
    const calendar = [];
    let leagueIndex = 0;
    const cursors = new Map((tournaments || []).map(t => [t.id, 0]));
    while (leagueIndex < leagueFixtures.length || [...cursors.values()].some((i, n) => i < tournaments[n].fixtures.length)) {
      for (let i = 0; i < 2 && leagueIndex < leagueFixtures.length; i++, leagueIndex++) {
        calendar.push({ ...leagueFixtures[leagueIndex], type: 'LEAGUE', stage: 'LEAGUE', leagueMatchday: leagueIndex + 1 });
      }
      for (const tournament of tournaments || []) {
        const cursor = cursors.get(tournament.id) || 0;
        if (cursor < tournament.fixtures.length) {
          calendar.push({ ...tournament.fixtures[cursor] });
          cursors.set(tournament.id, cursor + 1);
        }
      }
      if (leagueIndex >= leagueFixtures.length && [...cursors.values()].every((i, n) => i >= tournaments[n].fixtures.length)) break;
    }
    return calendar;
  }

  static buildClassicCalendar(leagueFixtures, cupFixtures) {
    const calendar = [];
    let leagueIndex = 0;
    let cupIndex = 0;
    const interval = Math.max(3, Math.floor(leagueFixtures.length / (cupFixtures.length + 1)));
    while (leagueIndex < leagueFixtures.length || cupIndex < cupFixtures.length) {
      for (let i = 0; i < interval && leagueIndex < leagueFixtures.length; i++) {
        calendar.push({ ...leagueFixtures[leagueIndex], type: 'LEAGUE', leagueMatchday: leagueIndex + 1 });
        leagueIndex++;
      }
      if (cupIndex < cupFixtures.length) calendar.push({ ...cupFixtures[cupIndex++] });
    }
    return calendar;
  }

  static simulateDivisionTable(clubs) {
    const rows = (clubs || []).map(c => ({
      clubId: c.id, clubName: c.name, logo: c.logo || '', played: 0,
      won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0
    }));
    const record = (id, gf, ga) => {
      const r = rows.find(x => x.clubId === id);
      if (!r) return;
      r.played++; r.gf += gf; r.ga += ga;
      if (gf > ga) { r.won++; r.pts += 3; }
      else if (gf === ga) { r.drawn++; r.pts++; }
      else r.lost++;
    };
    for (let i = 0; i < (clubs || []).length; i++) {
      for (let j = i + 1; j < (clubs || []).length; j++) {
        for (let leg = 0; leg < 2; leg++) {
          const a = clubs[i], b = clubs[j];
          const outcome = this.rollOutcome(this.getOutcomeOdds(a.reputation || 70, b.reputation || 70));
          const [ga, gb] = this.scoreFor(outcome, a.reputation || 70, b.reputation || 70);
          record(a.id, ga, gb); record(b.id, gb, ga);
        }
      }
    }
    return rows.sort((a, b) => (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf));
  }

  static applyPromotionRelegation() {
    const st = this.state;
    if (!st || st.mode === 'ARCADE' || !st.tier1Clubs?.length || !st.tier2Clubs?.length) return null;
    const profile = OnlineDataService.LEAGUE_PROFILES[st.leagueId] || OnlineDataService.LEAGUE_PROFILES.ENG;
    const slots = Math.min(profile.relegation || 3, 3, st.tier1Clubs.length, st.tier2Clubs.length);
    const topTable = st.tier === 1 ? st.standings : this.simulateDivisionTable(st.tier1Clubs);
    const secondTable = st.tier === 2 ? st.standings : this.simulateDivisionTable(st.tier2Clubs);
    st.lastSeasonTables = {
      top: topTable.map(row => ({ ...row })),
      second: secondTable.map(row => ({ ...row }))
    };
    const promotedIds = new Set(secondTable.slice(0, slots).map(r => r.clubId));
    const relegatedIds = new Set(topTable.slice(-slots).map(r => r.clubId));
    const promoted = st.tier2Clubs.filter(c => promotedIds.has(c.id));
    const relegated = st.tier1Clubs.filter(c => relegatedIds.has(c.id));

    st.tier1Clubs = [
      ...st.tier1Clubs.filter(c => !relegatedIds.has(c.id)),
      ...promoted.map(c => ({ ...c, tier: 1 }))
    ];
    st.tier2Clubs = [
      ...st.tier2Clubs.filter(c => !promotedIds.has(c.id)),
      ...relegated.map(c => ({ ...c, tier: 2 }))
    ];

    const userWasRelegated = relegatedIds.has(st.clubId);
    const userWasPromoted = promotedIds.has(st.clubId);
    st.nextTier = userWasRelegated ? 2 : userWasPromoted ? 1 : st.tier;
    st.nextLeagueName = st.nextTier === 2 ? profile.secondName : (OnlineDataService.LEAGUES.find(l => l.id === st.leagueId)?.name || st.leagueName);
    st.tier1Clubs.forEach(c => { c.tier = 1; });
    st.tier2Clubs.forEach(c => { c.tier = 2; });
    st.nextClubs = st.nextTier === 2 ? st.tier2Clubs : st.tier1Clubs;

    const promotedNames = promoted.map(c => c.name).join(', ');
    const relegatedNames = relegated.map(c => c.name).join(', ');
    const userMovement = userWasRelegated ? 'Klubmu terdegradasi ke kasta kedua.' :
      userWasPromoted ? 'Selamat! Klubmu promosi ke kasta tertinggi.' : 'Klubmu bertahan di kasta yang sama.';
    return {
      promoted: promotedNames,
      relegated: relegatedNames,
      userMovement,
      message: `Promosi: ${promotedNames || '—'}. Degradasi: ${relegatedNames || '—'}. ${userMovement}`
    };
  }

  static buildLeaguePlayerPool(clubs = this.state?.clubs, currentSquad = this.state?.squad, leagueId = this.state?.leagueId) {
    const pool = [];
    (clubs || []).forEach(club => {
      if (club.id === this.state?.clubId && this.state?.mode === 'TYCOON' && (!currentSquad || !currentSquad.length)) return;
      const roster = club.id === this.state?.clubId && Array.isArray(currentSquad) && currentSquad.length
        ? currentSquad
        : OnlineDataService.getOfflineSquad(club.id, club.name, club.reputation || 70, leagueId || club.league || 'ENG');
      (roster || []).forEach((p, index) => {
        pool.push({
          id: p.id || `LEAGUE_${club.id}_${index}`, name: p.name,
          clubId: club.id, clubName: club.name, position: p.position || 'M',
          overall: Number(p.overall) || Number(club.reputation) || 65,
          generated: !!p.generated,
          age: p.age, dateOfBirth: p.dateOfBirth || null, ageSource: p.ageSource || null,
          ageVerified: !!p.ageVerified, externalPlayerId: p.externalPlayerId || null
        });
      });
    });
    return pool;
  }

  static ensureLeaguePlayerDatabase(reset = false) {
    const st = this.state;
    if (!st) return;
    const clubs = Array.isArray(st.clubs) ? st.clubs : [];
    const activeIds = new Set(clubs.map(c => c.id));
    const clubKey = [...activeIds].sort().join('|');
    if (reset || !Array.isArray(st.leaguePlayers) || !st.leaguePlayers.length || st.leaguePlayerClubKey !== clubKey) {
      st.leaguePlayers = this.buildLeaguePlayerPool(clubs, st.squad, st.leagueId);
      st.leaguePlayerClubKey = clubKey;
      if (reset) st.playerStats = [];
    }
    if (!Array.isArray(st.playerStats)) st.playerStats = [];
    st.playerStats = st.playerStats.filter(row => activeIds.has(row.clubId) || row.clubId === st.clubId);
    st.playerStats.forEach(row => {
      if (!row.clubId) row.clubId = st.clubId;
      const club = clubs.find(c => c.id === row.clubId);
      if (club && !row.clubName) row.clubName = club.name;
    });
    const byId = new Map(st.playerStats.map(row => [row.playerId, row]));
    st.leaguePlayers.forEach(player => {
      let row = byId.get(player.id);
      if (!row) {
        row = {
          playerId: player.id, name: player.name, clubId: player.clubId,
          clubName: player.clubName, position: player.position, overall: player.overall,
          generated: !!player.generated, goals: 0, assists: 0, appearances: 0
        };
        st.playerStats.push(row);
        byId.set(player.id, row);
      } else {
        row.name = player.name; row.clubId = player.clubId; row.clubName = player.clubName;
        row.position = player.position; row.overall = player.overall; row.generated = !!player.generated;
      }
    });
  }

  /** Skuad asli klub (hasil SquadSync) tiba setelah career berjalan: ganti pemain simulasi klub itu. */
  static refreshClubFromSync(clubId) {
    const st = this.state;
    if (!st) return false;
    const club = (st.clubs || []).find(c => c.id === clubId);
    if (!club) return false;
    const roster = OnlineDataService.getOfflineSquad(club.id, club.name, club.reputation || 70, st.leagueId || club.league || 'ENG');
    if (!roster.length || roster.every(p => p.generated)) return false;
    if (clubId === st.clubId) {
      if (st.mode === 'TYCOON' || st.week > 1 || (st.results || []).length) return false;
      const old = new Map((st.squad || []).map(p => [PlayerData.nameKey(p.name), p]));
      const latest = roster.map(p => {
        const previous = old.get(PlayerData.nameKey(p.name));
        if (!previous) return p;
        return {
          ...p,
          id: previous.id,
          stamina: previous.stamina,
          morale: previous.morale,
          fitness: previous.fitness,
          injuredWeeks: previous.injuredWeeks,
          trainingFocus: previous.trainingFocus || p.trainingFocus,
          attributes: previous.attributes || p.attributes,
          potential: previous.potential || p.potential
        };
      });
      const currentNames = new Set(latest.map(p => PlayerData.nameKey(p.name)));
      (st.squad || []).filter(p => p.academy || /^(BUY_|TK_)/.test(p.id || '')).forEach(p => {
        if (!currentNames.has(PlayerData.nameKey(p.name))) latest.push(p);
      });
      st.squad = latest;
      st.playerStats = latest.map(p => {
        const previous = (st.playerStats || []).find(row => row.playerId === p.id || PlayerData.nameKey(row.name) === PlayerData.nameKey(p.name));
        return previous || { playerId: p.id, name: p.name, clubId, goals: 0, assists: 0, appearances: 0 };
      });
      if (!latest.some(p => p.id === st.captainId)) st.captainId = null;
      this.normalizeSquad();
      if (st.squad.length >= 11) this.applyFormation(st.formation);
      return true;
    }
    const oldIds = new Set((st.leaguePlayers || []).filter(p => p.clubId === clubId).map(p => p.id));
    st.leaguePlayers = (st.leaguePlayers || []).filter(p => p.clubId !== clubId);
    roster.forEach((p, index) => {
      st.leaguePlayers.push({
        id: p.id || `LEAGUE_${club.id}_${index}`, name: p.name, clubId: club.id, clubName: club.name,
        position: p.position || 'M', overall: Number(p.overall) || Number(club.reputation) || 65, generated: !!p.generated,
        age: p.age, dateOfBirth: p.dateOfBirth || null, ageSource: p.ageSource || null,
        ageVerified: !!p.ageVerified, externalPlayerId: p.externalPlayerId || null
      });
    });
    st.playerStats = (st.playerStats || []).filter(r => !oldIds.has(r.playerId));
    this.ensureLeaguePlayerDatabase();
    return true;
  }

  static getLeaguePlayersForClub(clubId) {
    this.ensureLeaguePlayerDatabase();
    return (this.state?.leaguePlayers || []).filter(p => p.clubId === clubId);
  }

  static getSimulatedStartingXI(clubId) {
    const pool = this.getLeaguePlayersForClub(clubId).slice().sort((a, b) => b.overall - a.overall);
    if (!pool.length) return [];
    const desired = ['GK', 'CB', 'CB', 'FB', 'FB', 'M', 'M', 'M', 'F', 'F', 'F'];
    const picked = [];
    desired.forEach(role => {
      const candidates = pool.filter(p => !picked.includes(p))
        .sort((a, b) => this.positionFit(role, a.position) - this.positionFit(role, b.position) || b.overall - a.overall);
      if (candidates[0]) picked.push(candidates[0]);
    });
    return picked;
  }

  static recordSimulatedLeagueStats(clubId, goals = 0) {
    const xi = this.getSimulatedStartingXI(clubId);
    xi.forEach(player => this.updatePlayerStat(player, 'appearances'));
    const attackers = xi.filter(p => p.position !== 'GK');
    for (let i = 0; i < Math.max(0, goals); i++) {
      if (!attackers.length) break;
      const scorer = attackers[Math.floor(Math.random() * attackers.length)];
      this.updatePlayerStat(scorer, 'goals');
      const assistPool = attackers.filter(p => p.id !== scorer.id);
      if (assistPool.length && Math.random() < 0.72) {
        this.updatePlayerStat(assistPool[Math.floor(Math.random() * assistPool.length)], 'assists');
      }
    }
  }

  static addTrophy(name, type = 'LEAGUE') {
    const st = this.state;
    if (!st) return;
    if (!Array.isArray(st.trophyHistory)) st.trophyHistory = [];
    const key = `${st.season}|${type}|${name}|${st.clubId}`;
    if (st.trophyHistory.some(t => t.key === key)) return;
    st.trophyHistory.push({ key, name, type, season: st.season, clubName: st.clubName, leagueName: st.leagueName, clubId: st.clubId });
  }

  static pushInboxMessage(message) {
    const st = this.state;
    if (!st) return null;
    if (!Array.isArray(st.messages)) st.messages = [];
    const entry = {
      id: message.id || `MSG_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      read: false, status: 'PENDING', season: st.season, week: st.week,
      createdAt: new Date().toISOString(), ...message
    };
    st.messages.unshift(entry);
    if (st.messages.length > 100) st.messages.length = 100;
    return entry;
  }

  static generateManagementMessages(completedWeek, isLeagueMatch) {
    const st = this.state;
    if (!st) return;
    if (!Array.isArray(st.messages)) st.messages = [];
    const complaint = st.squad
      .filter(p => (p.unplayedStreak || 0) >= 3 && (!p.lastComplaintWeek || p.lastComplaintWeek <= completedWeek - 5))
      .filter(p => !st.messages.some(m => m.type === 'COMPLAINT' && m.playerId === p.id && m.status === 'PENDING'))
      .sort((a, b) => b.overall - a.overall)[0];
    if (complaint) {
      this.pushInboxMessage({
        id: `MSG_COMPLAINT_${st.season}_${completedWeek}_${complaint.id}`,
        type: 'COMPLAINT', playerId: complaint.id, playerName: complaint.name,
        title: 'Pemain meminta kesempatan bermain', from: complaint.name, week: completedWeek,
        body: `${complaint.name} belum mendapat kesempatan bermain dalam ${complaint.unplayedStreak} pertandingan. Ia meminta kejelasan mengenai menit bermainnya.`,
        clubName: st.clubName
      });
      complaint.lastComplaintWeek = completedWeek;
    }
    const hasPendingOffer = st.messages.some(m => m.type === 'OFFER' && m.status === 'PENDING');
    if (isLeagueMatch && completedWeek > 0 && completedWeek % 4 === 0 && !hasPendingOffer && st.clubs.length > 1) {
      const candidates = st.squad.filter(p => p.position !== 'GK' && p.overall >= 70)
        .sort((a, b) => b.overall - a.overall).slice(0, 8);
      const player = candidates.length ? candidates[Math.floor(Math.random() * Math.min(4, candidates.length))] : null;
      const destinations = st.clubs.filter(c => c.id !== st.clubId);
      const destination = destinations[Math.floor(Math.random() * destinations.length)];
      if (player && destination) {
        const fee = Math.round((player.marketValue || 500000) * (1.12 + Math.random() * 0.38));
        this.pushInboxMessage({
          id: `MSG_OFFER_${st.season}_${completedWeek}_${player.id}`,
          type: 'OFFER', playerId: player.id, playerName: player.name,
          fromClubId: destination.id, fromClubName: destination.name,
          offerFee: fee, title: `Tawaran transfer dari ${destination.name}`,
          from: destination.name, week: completedWeek,
          body: `${destination.name} mengajukan tawaran untuk ${player.name}. Nilai penawaran: €${(fee / 1e6).toFixed(2)}M.`,
          clubName: st.clubName
        });
      }
    }
  }

  static getUnreadMessageCount() {
    return (this.state?.messages || []).filter(m => !m.read).length;
  }

  static respondToInboxMessage(messageId, action) {
    const st = this.state;
    const message = st?.messages?.find(m => m.id === messageId);
    if (!message) return { ok: false, reason: 'Pesan tidak ditemukan.' };
    if (message.type === 'OFFER') {
      if (action === 'reject') {
        message.status = 'REJECTED'; message.read = true;
        return { ok: true, text: `Tawaran untuk ${message.playerName} ditolak.` };
      }
      if (action === 'accept') {
        const index = st.squad.findIndex(p => p.id === message.playerId);
        if (index < 0) {
          message.status = 'EXPIRED'; message.read = true;
          return { ok: false, reason: 'Pemain sudah tidak ada di skuad.' };
        }
        const player = st.squad[index];
        if (st.mode !== 'TYCOON' && st.squad.length <= this.MIN_SQUAD) return { ok: false, reason: `Skuad harus memiliki minimal ${this.MIN_SQUAD} pemain.` };
        if (player.position === 'GK' && st.squad.filter(p => p.position === 'GK' && p.id !== player.id).length < 1) {
          return { ok: false, reason: 'Tidak bisa menjual kiper terakhir.' };
        }
        st.squad.splice(index, 1);
        st.budget += Number(message.offerFee) || 0;
        const destination = st.clubs.find(c => c.id === message.fromClubId);
        const leaguePlayer = (st.leaguePlayers || []).find(p => p.id === player.id);
        if (leaguePlayer && destination) { leaguePlayer.clubId = destination.id; leaguePlayer.clubName = destination.name; }
        const stat = (st.playerStats || []).find(p => p.playerId === player.id);
        if (stat && destination) { stat.clubId = destination.id; stat.clubName = destination.name; }
        message.status = 'ACCEPTED'; message.read = true;
        this.normalizeSquad();
        return { ok: true, text: `${player.name} dijual ke ${destination?.name || message.fromClubName}.` };
      }
    }
    if (message.type === 'COMPLAINT') {
      const player = st.squad.find(p => p.id === message.playerId);
      if (player && action === 'promise') {
        const index = st.squad.indexOf(player);
        if (index >= 11) {
          const roles = this.getSlotRoles();
          let target = 0, worst = -Infinity;
          st.squad.slice(0, 11).forEach((starter, i) => {
            const fit = this.positionFit(roles[i], starter.position);
            const score = fit * 20 + (100 - this.getEffectivePlayerRating(starter, roles[i]));
            if (score > worst) { worst = score; target = i; }
          });
          [st.squad[target], st.squad[index]] = [st.squad[index], st.squad[target]];
        }
        player.morale = Math.min(100, (player.morale ?? 75) + 6);
        player.unplayedStreak = 0;
        this.normalizeSquad();
        message.status = 'PROMISED'; message.read = true;
        return { ok: true, text: `${player.name} dimasukkan ke Starting XI untuk laga berikutnya.` };
      }
      if (player && action === 'ignore') player.morale = Math.max(30, (player.morale ?? 75) - 5);
      message.status = 'IGNORED'; message.read = true;
      return { ok: true, text: `Pesan ${message.playerName} ditanggapi.` };
    }
    message.read = true;
    return { ok: true, text: 'Pesan ditandai sudah dibaca.' };
  }

  static updatePlayerStat(player, field, amount = 1) {
    if (!player || !this.state) return;
    if (!Array.isArray(this.state.playerStats)) this.state.playerStats = [];
    const clubId = player.clubId || this.state.clubId;
    const club = (this.state.clubs || []).find(c => c.id === clubId);
    let row = this.state.playerStats.find(x => x.playerId === player.id);
    if (!row) {
      row = {
        playerId: player.id, name: player.name, clubId,
        clubName: player.clubName || club?.name || this.state.clubName,
        position: player.position || '', overall: player.overall || 0,
        generated: !!player.generated, goals: 0, assists: 0, appearances: 0
      };
      this.state.playerStats.push(row);
    }
    row.clubId = clubId;
    row.clubName = player.clubName || club?.name || row.clubName || this.state.clubName;
    row[field] = (row[field] || 0) + amount;
  }

  static getPlayerLeaderboard(field = 'goals') {
    const activeClubIds = new Set((this.state?.clubs || []).map(c => c.id));
    return [...(this.state?.playerStats || [])]
      .filter(p => activeClubIds.has(p.clubId) && (p[field] || 0) > 0)
      .sort((a, b) => (b[field] - a[field]) || a.name.localeCompare(b.name))
      .slice(0, 10);
  }

  static getTycoonMissions() {
    return [
      { id: 'first_signing', title: 'Rekrut pemain pertama', description: 'Datangkan satu pemain ke klub baru.', reward: 2000000, target: 1, progress: st => st.squad.length, unit: 'pemain' },
      { id: 'build_xi', title: 'Bangun Starting XI', description: 'Kumpulkan minimal 11 pemain agar bisa bertanding.', reward: 8000000, target: 11, progress: st => st.squad.length, unit: 'pemain' },
      { id: 'first_win', title: 'Kemenangan pertama', description: 'Menangkan pertandingan liga pertamamu.', reward: 2500000, target: 1, progress: st => st.tycoonStats?.wins || 0, unit: 'menang' },
      { id: 'three_wins', title: 'Mulai diperhitungkan', description: 'Raih tiga kemenangan liga.', reward: 7000000, target: 3, progress: st => st.tycoonStats?.wins || 0, unit: 'menang' },
      { id: 'popular_50', title: 'Klub populer', description: 'Naikkan popularitas klub hingga 50.', reward: 10000000, target: 50, progress: st => st.popularity || 0, unit: 'popularitas' },
      { id: 'champion', title: 'Raja kompetisi', description: 'Menangkan gelar liga.', reward: 20000000, target: 1, progress: st => st.trophies || 0, unit: 'trofi' }
    ];
  }

  static getTycoonMissionProgress() {
    const st = this.state;
    if (!st || st.mode !== 'TYCOON') return [];
    const claimed = new Set(st.claimedTycoonMissions || []);
    return this.getTycoonMissions().map(m => {
      const progress = Math.min(m.target, Math.max(0, Number(m.progress(st)) || 0));
      return { ...m, progress, complete: progress >= m.target, claimed: claimed.has(m.id) };
    });
  }

  static checkTycoonMissions() {
    const st = this.state;
    if (!st || st.mode !== 'TYCOON') return [];
    if (!Array.isArray(st.claimedTycoonMissions)) st.claimedTycoonMissions = [];
    const newlyClaimed = [];
    this.getTycoonMissions().forEach(m => {
      if (st.claimedTycoonMissions.includes(m.id)) return;
      if ((Number(m.progress(st)) || 0) < m.target) return;
      st.claimedTycoonMissions.push(m.id);
      st.budget += m.reward;
      st.tycoonStats = st.tycoonStats || { played: 0, wins: 0, draws: 0, losses: 0, earned: 0 };
      st.tycoonStats.earned = (st.tycoonStats.earned || 0) + m.reward;
      newlyClaimed.push(m);
      if (Array.isArray(st.messages)) {
        st.messages.unshift({
          id: `TYCOON_MISSION_${m.id}_${st.season}`,
          type: 'MISSION', title: `Misi selesai: ${m.title}`,
          body: `Hadiah €${(m.reward / 1e6).toFixed(1)}M telah ditambahkan ke kas klub.`,
          from: 'Board Klub', status: 'CLAIMED', read: false, season: st.season, week: st.week
        });
      }
    });
    return newlyClaimed;
  }

  static applyTycoonMatchEconomy(matchWin, matchDraw) {
    const st = this.state;
    if (!st || st.mode !== 'TYCOON') return 0;
    st.tycoonStats = st.tycoonStats || { played: 0, wins: 0, draws: 0, losses: 0, earned: 0 };
    st.popularity = Math.max(0, Math.min(100, Number(st.popularity) || 8));
    st.tycoonStats.played++;
    if (matchWin) {
      st.tycoonStats.wins++;
      st.popularity = Math.min(100, st.popularity + 3);
    } else if (matchDraw) {
      st.tycoonStats.draws++;
      st.popularity = Math.min(100, st.popularity + 1);
    } else {
      st.tycoonStats.losses++;
      st.popularity = Math.max(0, st.popularity - 1);
    }
    const attendance = Math.round(1600 + st.popularity * 230);
    const gateIncome = Math.round(attendance * (Number(st.ticketPrice) || 45));
    const sponsorIncome = Math.round(st.popularity * 18000);
    const wages = this.getWeeklyWages();
    const net = gateIncome + sponsorIncome - wages;
    st.budget += net;
    st.tycoonStats.earned = (st.tycoonStats.earned || 0) + gateIncome + sponsorIncome;
    st.lastTycoonIncome = { attendance, gateIncome, sponsorIncome, wages, net };
    this.checkTycoonMissions();
    return net;
  }

  static redeemCode(rawCode) {
    const st = this.state;
    if (!st) return { ok: false, reason: 'Belum ada karier aktif.' };
    const code = String(rawCode || '').trim().toUpperCase().replace(/\s+/g, '');
    if (code !== 'UFM9999') return { ok: false, reason: 'Kode redeem tidak valid.' };
    if (!Array.isArray(st.redeemedCodes)) st.redeemedCodes = [];
    if (st.redeemedCodes.includes(code)) return { ok: false, reason: 'Kode ini sudah pernah digunakan pada save ini.' };
    st.redeemedCodes.push(code);
    st.budget = (Number(st.budget) || 0) + 9999000000;
    st.wageBudget = 9999000000;
    st.lastRedeem = { code, amount: 9999000000, season: st.season };
    return { ok: true, amount: 9999000000, text: 'Kode berhasil! Kas +€9.999.000.000 dan anggaran gaji menjadi €9.999.000.000.' };
  }

  static createNewCareer({ mode, league, club, clubs, squad, tier1Clubs, tier2Clubs, tier = 1 }) {
    let competitionClubs = clubs;
    let competitionName = league.name;
    const profile = OnlineDataService.LEAGUE_PROFILES[league.id] || OnlineDataService.LEAGUE_PROFILES.ENG;
    const firstTier = tier1Clubs?.length ? tier1Clubs : (tier === 1 ? clubs : []);
    const secondTier = tier2Clubs?.length ? tier2Clubs : (tier === 2 ? clubs : []);
    let cup = null;
    let tournaments = [];
    let fixtures = [];
    let leagueFixtures = [];

    if (mode === 'ARCADE') {
      competitionName = 'UCL Takeover';
      competitionClubs = this.buildArcadeClubs(club);
      fixtures = this.buildArcadeLeagueFixtures(competitionClubs, club.id);
    } else {
      competitionName = tier === 2 ? profile.secondName : league.name;
      const opponents = competitionClubs.filter(c => c.id !== club.id);
      leagueFixtures = [...opponents.map(o => ({ ...o })), ...opponents.map(o => ({ ...o }))];
      const competitionClub = competitionClubs.find(c => c.id === club.id) || club;
      const entrants = [...new Map([...firstTier, ...secondTier, competitionClub].map(c => [c.id, c])).values()];
      tournaments = this.buildSeasonTournaments(league.id, entrants, competitionClub, tier, { season: '2026/2027' });
      cup = tournaments.find(t => t.kind !== 'ucl') || null;
      fixtures = this.buildMultiCompetitionCalendar(leagueFixtures, tournaments);
    }

    const standings = competitionClubs.map(c => ({
      clubId: c.id, clubName: c.name, logo: c.logo || '',
      played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0
    }));

    this.state = {
      slotId: 'ACTIVE_CAREER_V6',
      mode,
      managerName: 'Manager',
      personalCash: 2000,
      charisma: 10,
      charityTotal: 0,
      ownedAssets: [],
      lifestyleHistory: [],
      season: '2026/2027',
      week: 1,
      totalWeeks: fixtures.length,
      leagueFixturesCount: mode === 'ARCADE' ? fixtures.length : leagueFixtures.length,
      leagueId: league.id,
      tier,
      leagueName: competitionName,
      clubId: club.id,
      clubName: club.name,
      clubLogo: club.logo,
      stadium: club.stadium,
      stadiumLevel: 1,
      ticketPrice: 55,
      budget: club.budget || 85000000,
      wageBudget: mode === 'TYCOON' ? 1500000 : null,
      popularity: mode === 'TYCOON' ? 8 : 0,
      tycoonStats: mode === 'TYCOON' ? { played: 0, wins: 0, draws: 0, losses: 0, earned: 0 } : null,
      claimedTycoonMissions: [],
      redeemedCodes: [],
      formation: '3-5-2',
      presion: 'Soft',
      captainId: null,
      takenFromClubs: [],
      fixtures,
      results: [],
      squad,
      clubs: competitionClubs,
      tier1Clubs: firstTier,
      tier2Clubs: secondTier,
      cup,
      tournaments,
      cupCalendarAdded: mode !== 'ARCADE',
      playerStats: squad.map(p => ({
        playerId: p.id, name: p.name, clubId: club.id, goals: 0, assists: 0, appearances: 0
      })),
      standings,
      seasonFinished: false,
      eliminated: false,
      trophies: 0,
      cupTrophies: 0,
      trophyHistory: [],
      messages: [],
      leaguePlayers: [],
      playerStats: []
    };
    this.state.registry = { players: {}, retired: {}, regens: {} };
    this.state.retiredPlayers = [];
    this.bindLife(this.state);
    this.state.squad.forEach(p => { PlayerData.ensureFields(p); PlayerData.hydrate(p); });
    this.ensureLeaguePlayerDatabase(true);
    this.normalizeSquad();
    if (this.state.squad.length >= 11) this.applyFormation(this.state.formation);
    return this.state;
  }

  static getCurrentOpponent() {
    const st = this.state;
    if (!st || st.seasonFinished) return null;
    const list = st.fixtures || [];
    if (!list.length) return null;
    return list[Math.min(st.week - 1, list.length - 1)] || null;
  }

  static getStageLabel(week = this.state.week) {
    const st = this.state;
    const f = st.fixtures?.[week - 1];
    if (st.mode !== 'ARCADE') {
      if (!f) return 'Selesai';
      if (f.type === 'TOURNAMENT') {
        const tournament = (st.tournaments || []).find(t => t.id === f.tournamentId);
        return `${f.cupRoundLabel || 'Babak'} · ${tournament?.name || 'Turnamen'}`;
      }
      if (f.type === 'CUP') return `${f.cupRoundLabel || 'Babak Cup'} · ${st.cup?.name || 'Cup'}`;
      return `Matchday ${f.leagueMatchday || week}/${st.leagueFixturesCount || st.totalWeeks}`;
    }
    if (!f) return 'Selesai';
    if (f.stage === 'LEAGUE') return `Fase Liga ${week}/${this.LEAGUE_MATCHES}`;
    const s = this.ARCADE_STAGES.find(x => x.key === f.stage);
    return s ? s.label : 'Fase Gugur';
  }

  /** Migrasi save lama agar tidak error (totalWeeks, results, seasonFinished). */
  static migrate() {
    const st = this.state;
    if (!st) return;
    if (!Array.isArray(st.squad)) return;
    if (!st.squad.length && st.mode !== 'TYCOON') return;
    if (!Array.isArray(st.fixtures) || !st.fixtures.length) {
      const opponents = (st.clubs || []).filter(c => c.id !== st.clubId);
      st.fixtures = [...opponents.map(o => ({ ...o })), ...opponents.map(o => ({ ...o }))];
    }
    if (!st.totalWeeks) st.totalWeeks = st.fixtures.length;
    if (!Array.isArray(st.results)) st.results = [];
    if (st.seasonFinished === undefined) st.seasonFinished = st.week > st.totalWeeks;
    if (st.eliminated === undefined) st.eliminated = false;
    if (!st.trophies) st.trophies = 0;
    if (!st.mode) st.mode = 'CLASSIC';
    if (!Number.isFinite(Number(st.personalCash))) st.personalCash = 1500;
    if (!Number.isFinite(Number(st.charisma))) st.charisma = 10;
    if (!Number.isFinite(Number(st.charityTotal))) st.charityTotal = 0;
    if (!Array.isArray(st.ownedAssets)) st.ownedAssets = [];
    if (!Array.isArray(st.lifestyleHistory)) st.lifestyleHistory = [];
    if (!Array.isArray(st.takenFromClubs)) st.takenFromClubs = [];
    const legacyLeagueName = String(st.leagueName || '').toLowerCase();
    const leagueObj = OnlineDataService.LEAGUES.find(l => l.id === st.leagueId) ||
      OnlineDataService.LEAGUES.find(l => legacyLeagueName.includes(l.name.toLowerCase().split(' ')[0])) ||
      (/(liga 1|super league|indonesia)/i.test(legacyLeagueName) ? OnlineDataService.LEAGUES.find(l => l.id === 'IDN') : null);
    if (leagueObj) st.leagueId = leagueObj.id;
    if (!st.tier) st.tier = 1;
    if (st.mode !== 'ARCADE' && leagueObj) {
      const profile = OnlineDataService.LEAGUE_PROFILES[leagueObj.id] || OnlineDataService.LEAGUE_PROFILES.ENG;
      st.leagueName = st.tier === 2 ? profile.secondName : leagueObj.name;
      const makeTier = (tier) => {
        const normalizeClub = name => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().replace(/\b(fc|cf|afc|sc|ac|as|sl|rc|ogc|losc)\b/g, '').replace(/[^a-z0-9]/g, '');
        const alreadyTop = new Set([...(st.clubs || []), ...(st.tier1Clubs || [])].map(c => normalizeClub(c.name)));
        const names = tier === 2
          ? (OnlineDataService.SECOND_DIVISIONS[leagueObj.id] || []).filter(name => !alreadyTop.has(normalizeClub(name)))
          : leagueObj.roster;
        const band = tier === 2 ? profile.second : profile.first;
        return names.map((name, i) => ({
          id: `CLUB_${leagueObj.id}_T${tier}_${i}`, name, league: leagueObj.id, tier,
          stadium: `${name} Stadium`, logo: OnlineDataService.makeCrest(name),
          reputation: Math.round(band[0] - ((band[0] - band[1]) * i / Math.max(1, names.length - 1))),
          budget: Math.max(3500000, Math.round((band[0] - i) * 850000))
        }));
      };
      if (!Array.isArray(st.tier1Clubs) || !st.tier1Clubs.length) st.tier1Clubs = st.tier === 1 ? st.clubs : makeTier(1);
      if (!Array.isArray(st.tier2Clubs) || !st.tier2Clubs.length) st.tier2Clubs = st.tier === 2 ? st.clubs : makeTier(2);
      st.tier1Clubs.forEach((c, i) => {
        c.tier = 1; c.league = leagueObj.id;
        if (leagueObj.id === 'IDN') c.reputation = Math.min(79, c.reputation || 70);
      });
      st.tier2Clubs.forEach((c, i) => {
        c.tier = 2; c.league = leagueObj.id;
        if (leagueObj.id === 'IDN') c.reputation = Math.min(73, c.reputation || 65);
      });
      if (st.mode !== 'ARCADE') st.clubs = st.tier === 2 ? st.tier2Clubs : st.tier1Clubs;
      if (!st.cup && st.mode !== 'ARCADE' && !st.seasonFinished) {
        st.cup = this.buildDomesticCup(leagueObj.id, [...st.tier1Clubs, ...st.tier2Clubs], st.clubId);
      }
      if (!st.leagueFixturesCount) st.leagueFixturesCount = Math.max(1, (st.clubs.length - 1) * 2);
      if (!st.cupCalendarAdded && !st.seasonFinished && st.mode !== 'ARCADE' && st.cup && Array.isArray(st.fixtures)) {
        const playedFixtures = st.fixtures.slice(0, Math.max(0, st.week - 1));
        const remainingLeague = st.fixtures.slice(Math.max(0, st.week - 1)).filter(f => f.type !== 'CUP');
        const playedLeague = playedFixtures.filter(f => f.type !== 'CUP').length;
        const remainingCalendar = this.buildClassicCalendar(remainingLeague, st.cup.fixtures || []);
        let nextMatchday = playedLeague + 1;
        remainingCalendar.forEach(f => {
          if (f.type === 'LEAGUE') f.leagueMatchday = nextMatchday++;
        });
        st.fixtures = [...playedFixtures, ...remainingCalendar];
        st.totalWeeks = st.fixtures.length;
        st.cupCalendarAdded = true;
      }
      if (!Array.isArray(st.tournaments)) {
        const userClub = st.clubs.find(c => c.id === st.clubId) || { id: st.clubId, name: st.clubName, logo: st.clubLogo };
        const entrants = [...new Map([...(st.tier1Clubs || []), ...(st.tier2Clubs || []), userClub].map(c => [c.id, c])).values()];
        const tournaments = this.buildSeasonTournaments(leagueObj.id, entrants, userClub, st.tier, {
          season: st.season, lastSeasonTables: st.lastSeasonTables
        });
        const domestic = tournaments.find(t => t.kind !== 'ucl');
        if (domestic && st.cup) {
          const legacyRoundIndex = Number(st.cup.roundIndex) || 0;
          domestic.roundIndex = legacyRoundIndex;
          domestic.results = Array.isArray(st.cup.results) ? st.cup.results : [];
          domestic.eliminated = !!st.cup.eliminated;
          domestic.champion = !!st.cup.champion;
          if (Array.isArray(st.cup.fixtures) && st.cup.fixtures.length) {
            domestic.fixtures = st.cup.fixtures.map((fixture, index) => ({
              ...fixture, type: 'TOURNAMENT', tournamentId: domestic.id,
              tournamentStage: String(fixture.cupRoundLabel || '').startsWith('Fase Grup') ? 'GROUP' : 'KNOCKOUT',
              tournamentRoundIndex: index
            }));
          }
          if (domestic.kind === 'group-knockout' && legacyRoundIndex >= 2) {
            domestic.phase = domestic.eliminated ? 'DONE' : 'KNOCKOUT';
            domestic.roundIndex = legacyRoundIndex - 2;
            domestic.phaseFixtureCount = Math.max(1, domestic.fixtures.length - 2);
          } else {
            domestic.phase = domestic.kind === 'group-knockout' ? 'GROUP' : 'KNOCKOUT';
            domestic.phaseFixtureCount = domestic.kind === 'group-knockout' ? Math.min(2, domestic.fixtures.length) : domestic.fixtures.length;
          }
          st.cup = domestic;
        }
        st.tournaments = tournaments;
        st.fixtures = (st.fixtures || []).map(fixture => fixture.type === 'CUP' && domestic ? ({
          ...fixture, type: 'TOURNAMENT', tournamentId: domestic.id,
          tournamentStage: String(fixture.cupRoundLabel || '').startsWith('Fase Grup') ? 'GROUP' : 'KNOCKOUT'
        }) : fixture);
        if (!st.seasonFinished) {
          const extra = tournaments.filter(t => t.id !== domestic?.id).flatMap(t => t.fixtures);
          st.fixtures.push(...extra.map(f => ({ ...f })));
        }
        st.cupCalendarAdded = true;
        st.totalWeeks = st.fixtures.length;
      } else if (!st.cup) {
        st.cup = st.tournaments.find(t => t.kind !== 'ucl') || null;
      }
    }
    if (!Array.isArray(st.playerStats)) st.playerStats = [];
    if (!st.registry) st.registry = { players: {}, retired: {}, regens: {} };
    if (!Array.isArray(st.retiredPlayers)) st.retiredPlayers = [];
    this.bindLife(st);
    st.squad.forEach(p => {
      p.photo = '';
      const known = OnlineDataService.getKnownPlayerRating(p.name);
      // Setelah Player Life aktif (lifeV), OVR hasil perkembangan TIDAK boleh ditimpa rating bawaan.
      if (!p.lifeV) {
        if (known) p.overall = known;
        else if (st.leagueId === 'IDN') p.overall = Math.min(79, p.overall || 60);
      }
      PlayerData.ensureFields(p);
      PlayerData.hydrate(p);
      p.potential = Math.max(p.potential || p.overall, p.overall);
      const valueScale = st.leagueId === 'IDN' ? 65000 : 550000;
      const marketValue = Math.round(Math.pow((p.overall || 60) / 52, 7) * valueScale);
      p.marketValue = marketValue;
      p.wage = Math.max(5000, Math.round(marketValue / 240));
      if (!st.playerStats.some(x => x.playerId === p.id)) {
        st.playerStats.push({ playerId: p.id, name: p.name, clubId: st.clubId, goals: 0, assists: 0, appearances: 0 });
      }
    });
    if (!st.cupTrophies) st.cupTrophies = 0;
    if (!Array.isArray(st.trophyHistory)) st.trophyHistory = [];
    if (!Array.isArray(st.messages)) st.messages = [];
    if (!Array.isArray(st.leaguePlayers)) st.leaguePlayers = [];
    if (!Array.isArray(st.redeemedCodes)) st.redeemedCodes = [];
    if (st.mode === 'TYCOON') {
      if (!Number.isFinite(st.popularity)) st.popularity = 8;
      if (!Number.isFinite(st.wageBudget)) st.wageBudget = 1500000;
      if (!st.tycoonStats) st.tycoonStats = { played: 0, wins: 0, draws: 0, losses: 0, earned: 0 };
      if (!Array.isArray(st.claimedTycoonMissions)) st.claimedTycoonMissions = [];
    }
    st.squad.forEach(player => { if (player.unplayedStreak === undefined) player.unplayedStreak = 0; });
    this.ensureLeaguePlayerDatabase();
    st.leaguePlayers.forEach(player => { PlayerData.ensureFields(player); PlayerData.hydrate(player); });
    st.clubLogo = '';
    this.normalizeSquad();
  }

  /** Setelah pensiun/akademi: pastikan 11 starter punya kiper & urut sesuai formasi. */
  static autoFixLineupAfterLife() {
    const st = this.state;
    if (!st.squad.some(p => p.position === 'GK')) return;
    try { this.applyFormation(st.formation); } catch (_) {}
  }

  static getUserRank() {
    const idx = this.state.standings.findIndex(s => s.clubId === this.state.clubId);
    const r = idx >= 0 ? idx + 1 : 1;
    const suffix = r === 1 ? 'st' : r === 2 ? 'nd' : r === 3 ? 'rd' : 'th';
    return `${r}${suffix}`;
  }

  static fmtMoney(value) {
    const amount = Number(value) || 0;
    return amount >= 1000000 ? `€${(amount / 1000000).toFixed(2)}M` : `€${Math.round(amount / 1000)}K`;
  }

  static getWeeklyWages() {
    return this.state.squad.reduce((sum, p) => sum + (p.wage || 8000), 0);
  }

  static get FORMATION_LIST() { return Object.keys(this.FORMATION_COORDS_HORIZONTAL); }

  static nameKey(name = '') {
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  static isOwned(name) {
    const k = this.nameKey(name);
    return !!this.state?.squad.some(p => this.nameKey(p.name) === k);
  }

  static getSlotRoles(formation = this.state.formation) {
    return (this.FORMATION_COORDS_HORIZONTAL[formation] || this.FORMATION_COORDS_HORIZONTAL['3-5-2']).map(s => s.role);
  }

  static positionFit(role, pos) {
    if (role === pos) return 0;
    if (role === 'GK' || pos === 'GK') return 3;
    const adj = { CB: ['FB'], FB: ['CB', 'M'], M: ['FB', 'F'], F: ['M'] };
    return adj[role]?.includes(pos) ? 1 : 2;
  }

  static getCaptain() {
    const st = this.state;
    return st.squad.slice(0, 11).find(p => p.id === st.captainId) || st.squad[0];
  }

  static normalizeSquad() {
    const st = this.state;
    if (!st || !Array.isArray(st.squad)) return;
    if (!this.FORMATION_COORDS_HORIZONTAL[st.formation]) st.formation = '3-5-2';

    const seen = new Set();
    st.squad.forEach(p => {
      if (!p.id || seen.has(p.id)) p.id = `${p.id || 'PL'}_${Math.random().toString(36).slice(2, 7)}`;
      seen.add(p.id);
    });

    if (!st.captainId && st.captainIndex > 0) st.captainId = st.squad[st.captainIndex]?.id || null;
    delete st.captainIndex;

    const xi = st.squad.slice(0, 11);
    xi.forEach(p => { p.resting = false; });
    const bench = [], resting = [];
    st.squad.slice(11).forEach(p => {
      if (p.resting) resting.push(p);
      else if (bench.length < this.BENCH_SIZE) bench.push(p);
      else { p.resting = true; resting.push(p); }
    });
    st.squad = [...xi, ...bench, ...resting];
    st.squad.forEach((p, i) => { p.isStarter = i < 11; if (p.resting === undefined) p.resting = false; });

    if (!xi.some(p => p.id === st.captainId)) {
      st.captainId = [...xi].sort((a, b) => b.overall - a.overall)[0]?.id ?? null;
    }
  }

  static swapPlayersByIndex(idxA, idxB) {
    if (idxA === idxB || idxA < 0 || idxB < 0) return;
    const s = this.state.squad;
    if (!s[idxA] || !s[idxB]) return;
    [s[idxA], s[idxB]] = [s[idxB], s[idxA]];
    this.normalizeSquad();
  }

  static applyFormation(formation) {
    const st = this.state;
    st.formation = formation;
    if (!Array.isArray(st.squad) || st.squad.length < 11) return;
    const roles = this.getSlotRoles(formation);
    const pool = st.squad.slice(0, 11).sort((a, b) => b.overall - a.overall);
    const xi = new Array(11).fill(null);

    roles.forEach((role, i) => {
      const j = pool.findIndex(p => p.position === role);
      if (j >= 0) xi[i] = pool.splice(j, 1)[0];
    });
    xi.forEach((p, i) => {
      if (p) return;
      let best = 0, bestFit = 9;
      pool.forEach((c, j) => {
        const f = this.positionFit(roles[i], c.position);
        if (f < bestFit) { bestFit = f; best = j; }
      });
      xi[i] = pool.splice(best, 1)[0];
    });
    st.squad = [...xi, ...st.squad.slice(11)];
    this.normalizeSquad();
  }

  static autoPickXI() {
    const st = this.state;
    if (!Array.isArray(st.squad) || st.squad.length < 11) return;
    const roles = this.getSlotRoles();
    const all = [...st.squad];
    let pool = all.filter(p => !p.resting).sort((a, b) => b.overall - a.overall);
    if (pool.length < 11) pool = [...pool, ...all.filter(p => p.resting).sort((a, b) => b.overall - a.overall)];

    const xi = new Array(11).fill(null);
    roles.forEach((role, i) => {
      const j = pool.findIndex(p => p.position === role);
      if (j >= 0) xi[i] = pool.splice(j, 1)[0];
    });
    xi.forEach((p, i) => {
      if (p) return;
      let best = 0, bestFit = 9;
      pool.forEach((c, j) => {
        const f = this.positionFit(roles[i], c.position);
        if (f < bestFit) { bestFit = f; best = j; }
      });
      xi[i] = pool.splice(best, 1)[0];
    });

    const others = all.filter(p => !xi.includes(p));
    const restingOnes = others.filter(p => p.resting);
    const cand = others.filter(p => !p.resting).sort((a, b) => b.overall - a.overall);
    let picked = cand.slice(0, this.BENCH_SIZE);
    if (!picked.some(p => p.position === 'GK')) {
      const gk = cand.find(p => p.position === 'GK');
      if (gk) picked = [gk, ...picked.slice(0, this.BENCH_SIZE - 1)];
    }
    picked.sort((a, b) => (this.POS_ORDER[a.position] - this.POS_ORDER[b.position]) || (b.overall - a.overall));
    const overflow = cand.filter(p => !picked.includes(p));
    overflow.forEach(p => { p.resting = true; });

    st.squad = [...xi, ...picked, ...overflow, ...restingOnes];
    this.normalizeSquad();
  }

  static getSellPrice(p) {
    return Math.round((p.marketValue || 0) * 0.9);
  }

  static sellPlayer(id) {
    const st = this.state;
    const idx = st.squad.findIndex(p => p.id === id);
    if (idx < 0) return { ok: false, reason: 'Pemain tidak ditemukan.' };
    const p = st.squad[idx];

    if (st.mode !== 'TYCOON' && st.squad.length <= this.MIN_SQUAD) return { ok: false, reason: `Skuad minimal ${this.MIN_SQUAD} pemain.` };
    if (p.position === 'GK' && st.squad.filter(x => x.position === 'GK' && x.id !== id).length < 1) {
      return { ok: false, reason: 'Harus punya minimal 1 kiper.' };
    }

    let replacedBy = null;
    if (idx < 11) {
      const role = this.getSlotRoles()[idx];
      const cands = st.squad.slice(11)
        .map(x => ({ x, f: this.positionFit(role, x.position) }))
        .sort((a, b) => (a.f - b.f) || ((a.x.resting ? 1 : 0) - (b.x.resting ? 1 : 0)) || (b.x.overall - a.x.overall));
      replacedBy = cands[0]?.x || null;
      if (replacedBy) {
        const ri = st.squad.indexOf(replacedBy);
        st.squad[idx] = replacedBy;
        st.squad.splice(ri, 1);
      } else {
        st.squad.splice(idx, 1);
      }
    } else {
      st.squad.splice(idx, 1);
    }

    const price = this.getSellPrice(p);
    st.budget += price;
    if (!p.generated && st.registry) st.registry.players[PlayerData.nameKey(p.name)] = PlayerLife.snapshot(p);
    this.normalizeSquad();
    return { ok: true, player: p, price, replacedBy };
  }

  static retirePlayer(id) {
    const st = this.state;
    const idx = st?.squad?.findIndex(p => p.id === id) ?? -1;
    if (idx < 0) return { ok: false, reason: 'Pemain tidak ditemukan.' };
    const player = st.squad[idx];
    if (!player.ageVerified || !Number.isFinite(player.age) || player.age < 34) {
      return { ok: false, reason: 'Pensiun tersedia untuk pemain berusia 34 tahun ke atas dengan usia terverifikasi.' };
    }
    if (st.squad.length <= 11) return { ok: false, reason: 'Skuad harus tetap memiliki 11 pemain.' };
    if (player.position === 'GK' && st.squad.filter(p => p.position === 'GK' && p.id !== id).length < 1) {
      return { ok: false, reason: 'Harus menyisakan minimal satu kiper.' };
    }
    st.retiredPlayers ||= [];
    st.retiredPlayers.push({
      id: player.id, name: player.name, position: player.position, age: player.age,
      overall: player.overall, season: st.season, club: st.clubName,
      dateOfBirth: player.dateOfBirth || null, ageVerified: true, manual: true
    });
    st.registry ||= { players: {}, retired: {}, regens: {} };
    st.registry.retired ||= {};
    st.registry.players ||= {};
    st.registry.retired[PlayerData.nameKey(player.name)] = { season: st.season, club: st.clubName, manual: true };
    delete st.registry.players[PlayerData.nameKey(player.name)];
    st.squad.splice(idx, 1);
    st.playerStats = (st.playerStats || []).filter(row => row.playerId !== player.id);
    if (st.captainId === player.id) st.captainId = null;
    this.normalizeSquad();
    return { ok: true, player };
  }

  static setResting(id, resting) {
    const st = this.state;
    const idx = st.squad.findIndex(p => p.id === id);
    if (idx < 0) return { ok: false, reason: 'Pemain tidak ditemukan.' };
    if (idx < 11) return { ok: false, reason: 'Pemain inti tidak bisa diistirahatkan. Pindahkan ke bangku dulu.' };
    const p = st.squad[idx];
    if (!resting) {
      const benchCount = st.squad.slice(11).filter(x => !x.resting).length;
      if (benchCount >= this.BENCH_SIZE) return { ok: false, reason: `Bangku penuh (${this.BENCH_SIZE}). Istirahatkan pemain lain dulu.` };
    }
    p.resting = !!resting;
    this.normalizeSquad();
    return { ok: true, player: p };
  }

  static buyPlayer(p) {
    const st = this.state;
    if (this.isOwned(p.name)) return { ok: false, reason: `${p.name} sudah ada di skuadmu.` };
    if (st.squad.length >= this.MAX_SQUAD) return { ok: false, reason: `Skuad penuh (maks ${this.MAX_SQUAD}). Jual pemain dulu.` };
    const price = Number(p.marketValue) || 0;
    if (st.budget < price) return { ok: false, reason: 'Kas tidak cukup!' };
    if (st.mode === 'TYCOON' && Number.isFinite(st.wageBudget)) {
      const weeklyAfterSigning = this.getWeeklyWages() + (Number(p.wage) || 0);
      if (weeklyAfterSigning > st.wageBudget) {
        return { ok: false, reason: `Anggaran gaji terlampaui. Gaji mingguan maksimal ${this.fmtMoney(st.wageBudget)}.` };
      }
    }

    st.budget -= price;
    const owned = PlayerData.ensureFields({ ...p, id: `BUY_${this.nameKey(p.name)}`, clubId: st.clubId, resting: false, isStarter: false });
    owned.photoHint = p.currentClubName || '';
    delete owned.currentClubName;
    st.squad.push(owned);
    if (!Array.isArray(st.leaguePlayers)) st.leaguePlayers = [];
    st.leaguePlayers.push({ id: owned.id, name: owned.name, clubId: st.clubId, clubName: st.clubName, position: owned.position, overall: owned.overall, age: owned.age, dateOfBirth: owned.dateOfBirth, ageSource: owned.ageSource, ageVerified: owned.ageVerified, externalPlayerId: owned.externalPlayerId });
    if (!Array.isArray(st.playerStats)) st.playerStats = [];
    st.playerStats.push({ playerId: owned.id, name: owned.name, clubId: st.clubId, clubName: st.clubName, position: owned.position, overall: owned.overall, goals: 0, assists: 0, appearances: 0 });
    this.normalizeSquad();
    if (st.mode === 'TYCOON') {
      if (st.squad.length >= 11) this.autoPickXI();
      this.checkTycoonMissions();
    }
    return { ok: true, player: owned, price, resting: owned.resting };
  }


  /* =========================================================
     PELUANG MENANG / SERI / KALAH BERDASARKAN OVR
     ---------------------------------------------------------
     share = u^K / (u^K + o^K)  -> kekuatan relatif kedua tim
     peluang seri mengecil seiring selisih OVR membesar.
     ========================================================= */
  static OVR_EXPONENT = 12;

  static getEffectivePlayerRating(player, role) {
    if (!player) return 0;
    const fit = this.positionFit(role, player.position);
    const penalty = fit === 0 ? 0 : fit === 1 ? 4 : fit === 2 ? 10 : 22;
    return Math.max(1, Math.round((Number(player.overall) || 1) - penalty));
  }

  static isMatchReady() {
    const squad = this.state?.squad || [];
    return squad.length >= 11 && squad.slice(0, 11).some(p => p?.position === 'GK');
  }

  static getUserOvr() {
    const xi = this.state.squad.slice(0, 11);
    const roles = this.getSlotRoles();
    const total = xi.reduce((sum, player, index) => {
      const rating = this.getEffectivePlayerRating(player, roles[index] || player.position);
      const stamina = Math.max(0, Math.min(100, Number(player.stamina ?? 100)));
      return sum + rating * (0.72 + stamina * 0.0028);
    }, 0);
    const pressureBonus = { Soft: 0, Medium: 2, High: 4 }[this.state.presion] || 0;
    return Math.round(total / Math.max(1, xi.length) + pressureBonus);
  }

  static applyMatchStamina(minutesByPlayer = {}) {
    const pressingCost = { Soft: 10, Medium: 23, High: 40 }[this.state?.presion] || 10;
    this.state.squad.forEach(player => {
      const minutes = Math.max(0, Math.min(120, Number(minutesByPlayer[player.id]) || 0));
      const current = Math.max(0, Math.min(100, Number(player.stamina ?? 100)));
      if (minutes > 0) {
        player.stamina = Math.max(8, Math.round(current - pressingCost * minutes / 90));
      } else {
        const recovery = player.resting ? 24 : 14;
        player.stamina = Math.min(100, current + recovery);
      }
    });
  }

  /** @returns {{win:number, draw:number, lose:number}} dalam persen (total 100). */
  static getOutcomeOdds(ovrA, ovrB, noDraw = false) {
    const K = this.OVR_EXPONENT;
    const a = Math.max(1, ovrA), b = Math.max(1, ovrB);
    const share = Math.pow(a, K) / (Math.pow(a, K) + Math.pow(b, K));
    const pDraw = noDraw ? 0 : Math.max(0.07, 0.27 - 0.012 * Math.abs(a - b));
    let win = Math.round(share * (1 - pDraw) * 100);
    let draw = Math.round(pDraw * 100);
    let lose = 100 - win - draw;
    if (lose < 0) { win += lose; lose = 0; }
    return { win, draw, lose };
  }

  static rollOutcome(odds) {
    const r = Math.random() * 100;
    return r < odds.win ? 'W' : r < odds.win + odds.draw ? 'D' : 'L';
  }

  /** Skor realistis yang konsisten dengan hasil yang sudah diundi. */
  static scoreFor(outcome, ovrA, ovrB) {
    const gap = Math.abs(ovrA - ovrB);
    const rnd = (n) => Math.floor(Math.random() * n);
    const pickBig = () => (Math.random() < Math.min(0.55, 0.12 + gap * 0.035) ? 2 : 1);
    if (outcome === 'D') {
      const g = [0, 0, 1, 1, 1, 2, 2, 3][rnd(8)];
      return [g, g];
    }
    const loserGoals = Math.random() < 0.55 ? 0 : 1;
    const margin = pickBig() + (Math.random() < 0.15 ? 1 : 0);
    const winnerGoals = loserGoals + margin;
    return outcome === 'W' ? [winnerGoals, loserGoals] : [loserGoals, winnerGoals];
  }

  /** Simulasi instan: rencanakan lalu langsung commit. */
  static simulateMatchResult(opponent) {
    return this.commitMatch(this.planMatch(opponent));
  }

  static poisson(lambda) {
    const L = Math.exp(-Math.max(0, lambda));
    let k = 0, p = 1;
    do { k++; p *= Math.random(); } while (p > L && k < 12);
    return k - 1;
  }

  /**
   * Rencana pertandingan (belum mengubah state liga). `live` (opsional) dipakai saat susunan
   * berubah di tengah laga: skor & kejadian sampai menit tsb dipertahankan, sisa laga dihitung
   * ulang dari OVR efektif XI terbaru.
   * live = { minute, awayXI, pastEvents }
   */
  static planMatch(opponent, live = null) {
    const st = this.state;
    if (!this.isMatchReady()) throw new Error('Rekrut minimal 11 pemain termasuk satu kiper sebelum bertanding.');
    const starters = st.squad.slice(0, 11);
    const userOvr = this.getUserOvr();
    const oppOvr = opponent.reputation || 70;
    const isTournamentMatch = st.mode !== 'ARCADE' && opponent.type === 'TOURNAMENT';
    const isCup = isTournamentMatch || (st.mode !== 'ARCADE' && opponent.type === 'CUP');
    const isLeaguePhase = st.mode === 'ARCADE' && opponent.stage === 'LEAGUE';
    const isArcadeKnockout = st.mode === 'ARCADE' && !isLeaguePhase;
    const isCupGroupStage = isCup && (opponent.tournamentStage === 'GROUP' || String(opponent.cupRoundLabel || '').startsWith('Fase Grup'));
    const isKnockout = isArcadeKnockout || (isCup && !isCupGroupStage &&
      (!isTournamentMatch || (opponent.tournamentStage === 'KNOCKOUT' && !opponent.tournamentLeg)));
    const isLeagueMatch = !isCup && !isArcadeKnockout;

    const awayXI = live?.awayXI || this.getSimulatedStartingXI(opponent.id);
    const odds = this.getOutcomeOdds(userOvr, oppOvr, false);
    const past = live ? (live.pastEvents || []) : [];
    const fromMin = live ? Math.max(0, Math.floor(live.minute)) : 0;
    const frac = live ? Math.max(0, (90 - fromMin) / 90) : 1;
    const pastH = past.filter(e => e.type === 'GOAL_USER').length;
    const pastA = past.filter(e => e.type === 'GOAL_OPP').length;
    let homeGoals, awayGoals;
    if (live) {
      // Sisa laga: gol baru mengikuti kekuatan relatif OVR efektif saat ini.
      const K = this.OVR_EXPONENT;
      const share = Math.pow(userOvr, K) / (Math.pow(userOvr, K) + Math.pow(oppOvr, K));
      const TOTAL_GOALS = 2.6;
      homeGoals = pastH + this.poisson(TOTAL_GOALS * frac * share);
      awayGoals = pastA + this.poisson(TOTAL_GOALS * frac * (1 - share));
    } else {
      const outcome = this.rollOutcome(odds);
      [homeGoals, awayGoals] = this.scoreFor(outcome, userOvr, oppOvr);
    }

    // Semua kejadian pertandingan dijadwalkan satu kali; live 2D memakai timeline yang sama.
    const events = [...past];
    const attackers = starters.filter(p => p.position !== 'GK');
    const defenders = starters.filter(p => p.position === 'CB' || p.position === 'FB');
    const weighted = attackers.map(p => ({
      p, w: Math.pow(p.overall, 3) * (p.position === 'F' ? 2.2 : p.position === 'M' ? 1.2 : 0.35)
    }));
    const pickScorer = () => {
      const total = weighted.reduce((sum, x) => sum + x.w, 0);
      let roll = Math.random() * total;
      for (const x of weighted) { roll -= x.w; if (roll <= 0) return x.p; }
      return attackers[0] || starters[0];
    };
    const mins = new Set(past.map(e => e.min));
    const lo = live ? Math.min(90, fromMin + 1) : 3;
    const uniqueMin = () => {
      let minute, guard = 0;
      do { minute = lo + Math.floor(Math.random() * (91 - lo)); guard++; } while (mins.has(minute) && guard < 60);
      mins.add(minute);
      return minute;
    };
    const goalList = [
      ...Array.from({ length: homeGoals - pastH }, () => ({ side: 'home', min: uniqueMin() })),
      ...Array.from({ length: awayGoals - pastA }, () => ({ side: 'away', min: uniqueMin() }))
    ].sort((a, b) => a.min - b.min);

    let h = pastH, a = pastA;
    goalList.forEach(goal => {
      if (goal.side === 'home') {
        h++;
        const scorer = pickScorer();
        const assistPool = attackers.filter(p => p && p.id !== scorer?.id);
        const assister = assistPool.length && Math.random() < 0.78
          ? assistPool[Math.floor(Math.random() * assistPool.length)] : null;
        events.push({
          min: goal.min, type: 'GOAL_USER', side: 'home', _scorer: scorer, _assister: assister,
          scorer: scorer?.name || 'Penyerang', assister: assister?.name || '',
          title: `GOAL! ${scorer?.name || 'Penyerang'}`,
          sub: `${st.clubName}${assister ? ` · Assist: ${assister.name}` : ''} · ${h}-${a}`,
          text: `${goal.min}' GOL! ${scorer?.name || 'Penyerang'} mencetak gol untuk ${st.clubName}${assister ? ` · Assist: ${assister.name}` : ''}. (${h}-${a})`
        });
      } else {
        a++;
        const awayAttackers = awayXI.filter(p => p.position !== 'GK');
        const awayScorer = awayAttackers[Math.floor(Math.random() * Math.max(1, awayAttackers.length))];
        const awayAssistPool = awayAttackers.filter(p => p.id !== awayScorer?.id);
        const awayAssister = awayAssistPool.length && Math.random() < 0.72
          ? awayAssistPool[Math.floor(Math.random() * awayAssistPool.length)] : null;
        const conceder = defenders[Math.floor(Math.random() * Math.max(1, defenders.length))]?.name || '';
        events.push({
          min: goal.min, type: 'GOAL_OPP', side: 'away', _scorer: awayScorer, _assister: awayAssister,
          scorer: awayScorer?.name || opponent.name, assister: awayAssister?.name || '',
          title: `Gol ${opponent.name}!`,
          sub: `${awayScorer?.name || opponent.name}${awayAssister ? ` · Assist: ${awayAssister.name}` : ''} · ${h}-${a}`,
          text: `${goal.min}' GOL ${awayScorer?.name || opponent.name} (${opponent.name})!${awayAssister ? ` · Assist: ${awayAssister.name}` : ''}${conceder ? ` · Serangan melewati ${conceder}` : ''}. (${h}-${a})`
        });
      }
    });

    const fillers = Math.round((3 + Math.floor(Math.random() * 4)) * frac);
    for (let i = 0; i < fillers; i++) {
      const min = uniqueMin();
      if (Math.random() < 0.6) {
        const p = attackers[Math.floor(Math.random() * Math.max(1, attackers.length))];
        events.push({
          min, type: 'CHANCE', side: 'home',
          title: `Peluang ${st.clubName}!`,
          sub: `Tembakan ${p?.name || 'penyerang'} masih melebar.`,
          text: `${min}' Peluang ${p?.name || 'Penyerang'}! Tembakan masih melebar.`
        });
      } else {
        events.push({
          min, type: 'SAVE', side: 'home',
          title: 'Penyelamatan!',
          sub: `Kiper ${opponent.name} menggagalkan peluang.`,
          text: `${min}' Kiper ${opponent.name} melakukan penyelamatan.`
        });
      }
    }
    // Komentar tambahan (tidak mengubah skor): tendangan sudut, kartu kuning, tekanan, balasan lawan.
    const homeBias = Math.min(0.68, Math.max(0.34, 0.5 + (userOvr - oppOvr) * 0.009));
    const awayOutfield = awayXI.filter(p => p.position !== 'GK');
    const pickName = (list) => list[Math.floor(Math.random() * Math.max(1, list.length))]?.name || '';
    const teamName = (side) => (side === 'home' ? st.clubName : opponent.name);
    const nCorners = Math.round((1 + Math.floor(Math.random() * 3)) * frac);
    for (let i = 0; i < nCorners; i++) {
      const min = uniqueMin();
      const side = Math.random() < homeBias ? 'home' : 'away';
      const taker = pickName(side === 'home' ? attackers : awayOutfield);
      events.push({ min, type: 'CORNER', side, title: `Tendangan sudut ${teamName(side)}`,
        sub: taker ? `Dieksekusi ${taker}.` : 'Bola dikirim ke kotak penalti.', text: `${min}' Tendangan sudut ${teamName(side)}.` });
    }
    const nCards = Math.round(Math.floor(Math.random() * 3) * frac);
    for (let i = 0; i < nCards; i++) {
      const min = uniqueMin();
      const side = Math.random() < 0.5 ? 'home' : 'away';
      const who = pickName(side === 'home' ? starters.filter(p => p.position !== 'GK') : awayOutfield);
      events.push({ min, type: 'YELLOW', side, title: `Kartu kuning ${teamName(side)}`,
        sub: who ? `${who}.` : 'Pelanggaran keras.', text: `${min}' Kartu kuning ${teamName(side)}.` });
    }
    const pressureSubs = ['Permainan menyerang dari sayap kiri.', 'Bola mengalir cepat di lini tengah.', 'Tekanan tinggi memaksa lawan membuang bola.'];
    const nPress = Math.round((1 + Math.floor(Math.random() * 2)) * frac);
    for (let i = 0; i < nPress; i++) {
      const min = uniqueMin();
      events.push({ min, type: 'PRESSURE', side: 'home', title: `${st.clubName} terus menekan!`,
        sub: pressureSubs[Math.floor(Math.random() * pressureSubs.length)], text: `${min}' ${st.clubName} terus menekan.` });
    }
    if (Math.random() < 0.8 * frac) {
      const min = uniqueMin();
      events.push({ min, type: 'RESPOND', side: 'away', title: `${opponent.name} mencoba membalas…`,
        sub: 'Tapi pertahanan solid.', text: `${min}' ${opponent.name} mencoba membalas.` });
    }
    events.sort((x, y) => x.min - y.min);

    const userPossession = Math.round(Math.min(68, Math.max(34, 50 + (userOvr - oppOvr) * 0.9)));
    let penalty = null;
    if (isKnockout && homeGoals === awayGoals) {
      const share = Math.pow(userOvr, this.OVR_EXPONENT) /
        (Math.pow(userOvr, this.OVR_EXPONENT) + Math.pow(oppOvr, this.OVR_EXPONENT));
      const userWinsPens = Math.random() < share;
      const loserPens = 2 + Math.floor(Math.random() * 3);
      const winnerPens = loserPens + 1 + (Math.random() < 0.3 ? 1 : 0);
      penalty = userWinsPens ? { home: winnerPens, away: loserPens } : { home: loserPens, away: winnerPens };
      const winner = penalty.home > penalty.away ? st.clubName : opponent.name;
      events.push({ min: 120, type: 'PENS', side: 'neutral', title: 'Adu penalti', sub: `${penalty.home}-${penalty.away} · ${winner} lolos!`, text: `Adu penalti: ${penalty.home}-${penalty.away}. ${winner} lolos!` });
    }

    // Pencatatan menit bermain (untuk Player Life): akumulasi sampai menit revisi terakhir.
    const xiIds = starters.map(p => p.id);
    const minAcc = { ...(live?.prev?.minAcc || {}) };
    if (live?.prev) (live.prev.xiIds || []).forEach(id => { minAcc[id] = (minAcc[id] || 0) + (fromMin - (live.prev.minSince || 0)); });
    return {
      xiIds, minAcc, minSince: live ? fromMin : 0,
      opponent, events, homeGoals, awayGoals, possession: userPossession, odds, userOvr, oppOvr,
      penalty, awayXI, isCup, isTournamentMatch, tournamentId: opponent.tournamentId || null,
      isLeaguePhase, isArcadeKnockout, isCupGroupStage, isKnockout, isLeagueMatch
    };
  }

  static getTournament(id) {
    return (this.state?.tournaments || []).find(t => t.id === id) || null;
  }

  static recordTournamentResult(tournament, clubId, gf, ga) {
    const row = (tournament?.standings || []).find(r => r.clubId === clubId);
    if (!row) return;
    row.played++; row.gf += gf; row.ga += ga;
    if (gf > ga) { row.won++; row.pts += 3; }
    else if (gf === ga) { row.drawn++; row.pts++; }
    else row.lost++;
    tournament.standings.sort((a, b) => (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf));
  }

  static simulateOtherTournamentResults(tournament, excludedIds = []) {
    const excluded = new Set(excludedIds);
    const pool = (tournament?.standings || []).filter(r => !excluded.has(r.clubId))
      .sort(() => Math.random() - 0.5);
    for (let i = 0; i + 1 < pool.length; i += 2) {
      const a = pool[i], b = pool[i + 1];
      const outcome = this.rollOutcome(this.getOutcomeOdds(a.overall || 70, b.overall || 70));
      const [gf, ga] = this.scoreFor(outcome, a.overall || 70, b.overall || 70);
      this.recordTournamentResult(tournament, a.clubId, gf, ga);
      this.recordTournamentResult(tournament, b.clubId, ga, gf);
    }
  }

  static buildTournamentKnockoutFixtures(tournament, labels, avoidIds = []) {
    const pool = (tournament.participants || tournament.groupClubs || [])
      .filter(c => c.id !== this.state.clubId && !avoidIds.includes(c.id))
      .sort(() => Math.random() - 0.5);
    return labels.flatMap((label, i) => {
      const opponent = pool[i % Math.max(1, pool.length)] || tournament.groupClubs?.find(c => c.id !== this.state.clubId);
      const twoLeg = tournament.kind === 'ucl' ? label !== 'Final' : (tournament.doubleLegRounds || []).includes(label);
      return (twoLeg ? [1, 2] : [0]).map(leg => ({
        ...opponent, type: 'TOURNAMENT', tournamentId: tournament.id, tournamentStage: 'KNOCKOUT',
        tournamentRoundIndex: i, tournamentLeg: leg, cupRoundLabel: leg ? `${label} · Leg ${leg}` : label
      })).filter(f => f.id);
    });
  }

  static finishTournamentMatch(tournament, opponent, result, matchWin, matchDraw, penalty) {
    const st = this.state;
    const stage = opponent.tournamentStage || 'KNOCKOUT';
    const record = {
      round: opponent.cupRoundLabel, opponent: opponent.name, opponentId: opponent.id,
      gf: result.homeGoals, ga: result.awayGoals, penalty,
      result: matchWin ? 'W' : matchDraw ? 'D' : 'L'
    };
    tournament.results ||= [];
    tournament.results.push(record);
    const addPath = (labels, avoidIds = []) => {
      const fixtures = this.buildTournamentKnockoutFixtures(tournament, labels, avoidIds);
      tournament.fixtures.push(...fixtures);
      tournament.phaseFixtureCount = fixtures.length;
      return fixtures;
    };

    if (tournament.kind === 'ucl' && stage === 'LEAGUE') {
      this.recordTournamentResult(tournament, st.clubId, result.homeGoals, result.awayGoals);
      this.recordTournamentResult(tournament, opponent.id, result.awayGoals, result.homeGoals);
      this.simulateOtherTournamentResults(tournament, [st.clubId, opponent.id]);
      tournament.roundIndex++;
      if (tournament.roundIndex < tournament.phaseFixtureCount) return [];
      const rank = tournament.standings.findIndex(r => r.clubId === st.clubId) + 1;
      if (rank > 24) { tournament.eliminated = true; tournament.phase = 'DONE'; return []; }
      tournament.phase = 'KNOCKOUT';
      tournament.roundIndex = 0;
      const labels = rank <= 8
        ? ['Babak 16 Besar','Perempat Final','Semifinal','Final']
        : ['Play-off Gugur','Babak 16 Besar','Perempat Final','Semifinal','Final'];
      return addPath(labels, tournament.results.map(r => r.opponentId).filter(Boolean));
    }

    if (tournament.kind === 'group-knockout' && stage === 'GROUP') {
      this.recordTournamentResult(tournament, st.clubId, result.homeGoals, result.awayGoals);
      this.recordTournamentResult(tournament, opponent.id, result.awayGoals, result.homeGoals);
      if (tournament.roundIndex === 0) {
        const bye = tournament.groupClubs.find(c => c.id !== st.clubId && c.id !== opponent.id);
        const a = tournament.groupClubs.find(c => c.id === opponent.id);
        if (bye && a) {
          const outcome = this.rollOutcome(this.getOutcomeOdds(a.reputation || 70, bye.reputation || 70));
          const [gf, ga] = this.scoreFor(outcome, a.reputation || 70, bye.reputation || 70);
          this.recordTournamentResult(tournament, a.id, gf, ga);
          this.recordTournamentResult(tournament, bye.id, ga, gf);
        }
      }
      tournament.roundIndex++;
      if (tournament.roundIndex < tournament.phaseFixtureCount) return [];
      const rank = tournament.standings.findIndex(r => r.clubId === st.clubId) + 1;
      if (rank !== 1) { tournament.eliminated = true; tournament.phase = 'DONE'; return []; }
      tournament.phase = 'KNOCKOUT';
      tournament.roundIndex = 0;
      const path = tournament.directQuarterfinal
        ? ['Perempat Final','Semifinal','Final']
        : ['Fase Gugur','Perempat Final','Semifinal','Final'];
      return addPath(path, tournament.groupClubs.map(c => c.id));
    }

    tournament.roundIndex++;
    let advances = matchWin;
    if (opponent.tournamentLeg === 1) {
      tournament.currentTie = { gf: result.homeGoals, ga: result.awayGoals, opponentId: opponent.id };
      return [];
    }
    if (opponent.tournamentLeg === 2) {
      const previousLeg = tournament.currentTie || { gf: 0, ga: 0 };
      const aggregate = { home: previousLeg.gf + result.homeGoals, away: previousLeg.ga + result.awayGoals };
      advances = aggregate.home > aggregate.away;
      if (aggregate.home === aggregate.away) {
        advances = this.rollOutcome(this.getOutcomeOdds(this.getUserOvr(), opponent.reputation || 70, true)) === 'W';
        record.penalty = advances ? { home: 5, away: 4 } : { home: 4, away: 5 };
      }
      record.aggregate = aggregate;
      record.result = advances ? 'W' : 'L';
      tournament.currentTie = null;
    }
    if (!advances) {
      tournament.eliminated = true;
      tournament.phase = 'DONE';
      tournament.fixtures = tournament.fixtures.slice(0, tournament.results.length);
      return [];
    }
    if (tournament.roundIndex >= (tournament.phaseFixtureCount || tournament.fixtures.length)) {
      tournament.champion = true;
      tournament.phase = 'DONE';
      st.cupTrophies = (st.cupTrophies || 0) + 1;
      this.addTrophy(tournament.name, tournament.kind === 'ucl' ? 'CONTINENTAL' : 'CUP');
      return [];
    }
    return [];
  }

  /** Terapkan hasil rencana ke state liga dan turnamen. */
  static commitMatch(plan) {
    const st = this.state;
    const {
      opponent, events, homeGoals, awayGoals, penalty, awayXI, userOvr, oppOvr, odds, possession,
      isCup, isTournamentMatch, tournamentId, isLeaguePhase, isArcadeKnockout, isCupGroupStage, isKnockout, isLeagueMatch
    } = plan;
    const userPossession = possession;
    const starters = st.squad.slice(0, 11);
    // Menit bermain (balanced): inti 90'; bila susunan diubah di tengah laga, dihitung per menit di lapangan.
    const mins = { ...(plan.minAcc || {}) };
    (plan.xiIds || starters.map(p => p.id)).forEach(id => { mins[id] = (mins[id] || 0) + 90 - (plan.minSince || 0); });
    Object.entries(mins).forEach(([id, m]) => {
      const q = st.squad.find(x => x.id === id);
      if (q) q.seasonMinutes = (q.seasonMinutes || 0) + Math.max(0, m);
    });
    this.applyMatchStamina(mins);
    const playedWeek = st.week;
    const starterIds = new Set(starters.map(p => p.id));
    st.squad.forEach(player => {
      player.unplayedStreak = starterIds.has(player.id) ? 0 : (player.unplayedStreak || 0) + 1;
    });
    if (isLeagueMatch || isLeaguePhase || isTournamentMatch) {
      starters.forEach(p => this.updatePlayerStat(p, 'appearances'));
      awayXI.forEach(p => this.updatePlayerStat(p, 'appearances'));
      events.forEach(e => {
        if (e.type !== 'GOAL_USER' && e.type !== 'GOAL_OPP') return;
        if (e._scorer) this.updatePlayerStat(e._scorer, 'goals');
        if (e._assister) this.updatePlayerStat(e._assister, 'assists');
      });
    }

    // Hanya pertandingan liga yang memengaruhi klasemen.
    if (isLeagueMatch || isLeaguePhase) {
      this.recordTableResult(st.clubId, homeGoals, awayGoals);
      this.recordTableResult(opponent.id, awayGoals, homeGoals);
    }

    // Simulasi hasil klub lain hanya pada matchday liga, bukan saat cup/gugur.
    if (!isKnockout && !isCup) {
      const remaining = st.clubs.filter(c => c.id !== st.clubId && c.id !== opponent.id);
      const shuffled = isLeaguePhase ? [...remaining].sort(() => Math.random() - 0.5) : remaining;
      for (let i = 0; i < shuffled.length - 1; i += 2) {
        const A = shuffled[i], B = shuffled[i + 1];
        const oa = A.reputation || 70, ob = B.reputation || 70;
        const res = this.rollOutcome(this.getOutcomeOdds(oa, ob));
        const [g1, g2] = this.scoreFor(res, oa, ob);
        this.recordTableResult(A.id, g1, g2);
        this.recordTableResult(B.id, g2, g1);
        this.recordSimulatedLeagueStats(A.id, g1);
        this.recordSimulatedLeagueStats(B.id, g2);
      }
    }

    const matchWin = homeGoals > awayGoals || (penalty && penalty.home > penalty.away);
    const matchDraw = homeGoals === awayGoals && !penalty;
    let netWeekly;
    if (st.mode === 'TYCOON') {
      netWeekly = this.applyTycoonMatchEconomy(matchWin, matchDraw);
    } else {
      netWeekly = (st.stadiumLevel * 20000 * st.ticketPrice) - this.getWeeklyWages();
      st.budget += netWeekly;
    }

    st.results = st.results || [];
    st.results.push({
      week: st.week, opponent: opponent.name, opponentId: opponent.id,
      stage: opponent.stage || opponent.tournamentStage || null,
      competition: isTournamentMatch ? tournamentId : isCup ? 'CUP' : (st.mode === 'ARCADE' ? 'ARCADE' : 'LEAGUE'),
      competitionId: isTournamentMatch ? tournamentId : (st.mode === 'ARCADE' ? 'ARCADE' : 'LEAGUE'),
      gf: homeGoals, ga: awayGoals, result: matchWin ? 'W' : matchDraw ? 'D' : 'L'
    });

    let addedTournamentFixtures = [];
    if (isTournamentMatch) {
      const tournament = this.getTournament(tournamentId);
      if (tournament) addedTournamentFixtures = this.finishTournamentMatch(tournament, opponent, {
        homeGoals, awayGoals
      }, matchWin, matchDraw, penalty);
    } else if (isCup && st.cup) {
      st.cup.results = st.cup.results || [];
      st.cup.results.push({
        round: opponent.cupRoundLabel, opponent: opponent.name,
        gf: homeGoals, ga: awayGoals, penalty, result: matchWin ? 'W' : matchDraw ? 'D' : 'L'
      });
      st.cup.roundIndex = (st.cup.roundIndex || 0) + 1;
      if (isCupGroupStage) {
        if (matchWin) st.cup.groupPoints = (st.cup.groupPoints || 0) + 3;
        else if (matchDraw) st.cup.groupPoints = (st.cup.groupPoints || 0) + 1;
        // Format League Cup Indonesia: dua laga grup, lalu fase gugur.
        if (st.cup.roundIndex >= 2 && st.cup.groupPoints < 2) st.cup.eliminated = true;
      } else if (!matchWin) {
        st.cup.eliminated = true;
      } else if (st.cup.roundIndex >= st.cup.fixtures.length) {
        st.cup.champion = true;
        st.cupTrophies = (st.cupTrophies || 0) + 1;
        this.addTrophy(st.cup.name, 'CUP');
      }
    }

    st.week += 1;
    if (isTournamentMatch) {
      const tournament = this.getTournament(tournamentId);
      if (tournament?.eliminated) {
        st.fixtures = st.fixtures.filter((fixture, index) => index < st.week - 1 || fixture.tournamentId !== tournamentId);
      }
      if (addedTournamentFixtures.length) st.fixtures.splice(st.week - 1, 0, ...addedTournamentFixtures);
      st.totalWeeks = st.fixtures.length;
    } else if (isCup && st.cup?.eliminated) {
      while (st.fixtures[st.week - 1]?.type === 'CUP') st.week++;
    }
    this.generateManagementMessages(playedWeek, isLeagueMatch || isLeaguePhase);
    this.sortStandings();

    let seasonEnd = null;
    let phaseNote = null;
    let movement = null;
    const leagueCount = (st.fixtures || []).filter(f => f.stage === 'LEAGUE').length;

    if (st.mode === 'ARCADE' && isLeaguePhase && leagueCount && st.week === leagueCount + 1) {
      const rank = st.standings.findIndex(r => r.clubId === st.clubId) + 1;
      if (rank <= this.QUALIFY_SPOTS) {
        const ko = this.buildKnockoutFixtures(st.standings, st.clubs, st.clubId);
        st.fixtures = [...st.fixtures, ...ko];
        st.totalWeeks = st.fixtures.length;
        phaseNote = { qualified: true, rank, text: `Fase liga selesai: kamu peringkat ${rank} dan lolos ke Perempat Final!` };
      } else {
        st.eliminated = true;
        st.seasonFinished = true;
        seasonEnd = { type: 'ELIMINATED', title: 'Gagal Lolos', text: `Kamu finis peringkat ${rank} di fase liga. Hanya ${this.QUALIFY_SPOTS} besar yang lolos ke Perempat Final.` };
      }
    } else if (st.mode === 'ARCADE' && isArcadeKnockout) {
      if (!matchWin) {
        st.eliminated = true;
        st.seasonFinished = true;
        seasonEnd = { type: 'ELIMINATED', title: 'Tersingkir', text: `Kamu gugur di ${this.getStageLabel(st.week - 1)} setelah kalah dari ${opponent.name}.` };
      } else if (st.week > st.totalWeeks) {
        st.seasonFinished = true;
        st.trophies = (st.trophies || 0) + 1;
        this.addTrophy('UCL Takeover', 'CONTINENTAL');
        seasonEnd = { type: 'CHAMPION', title: 'Juara UCL Takeover!', text: `Kamu menjuarai UCL Takeover setelah mengalahkan ${opponent.name} di final.` };
      }
    } else if (st.week > st.totalWeeks) {
      st.seasonFinished = true;
      const rank = st.standings.findIndex(r => r.clubId === st.clubId) + 1;
      if (st.mode !== 'ARCADE') movement = this.applyPromotionRelegation();
      const isChampion = rank === 1;
      if (isChampion) {
        st.trophies = (st.trophies || 0) + 1;
        this.addTrophy(st.leagueName, 'LEAGUE');
        if (st.mode === 'TYCOON') {
          st.budget += 15000000;
          st.popularity = Math.min(100, (st.popularity || 0) + 12);
        }
      } else if (st.mode === 'TYCOON' && rank <= 4) {
        st.budget += 5000000;
        st.popularity = Math.min(100, (st.popularity || 0) + 5);
      }
      this.checkTycoonMissions();
      const cupText = (st.tournaments || []).map(t => t.champion
        ? ` ${t.name} juga berhasil kamu menangkan.`
        : t.eliminated ? ` Perjalanan di ${t.name} terhenti di ${t.results?.slice(-1)[0]?.round || 'fase kompetisi'}.` : '').join('');
      seasonEnd = {
        type: isChampion ? 'CHAMPION' : 'FINISHED',
        title: isChampion ? 'Juara Liga!' : 'Musim Selesai',
        text: `${st.clubName} finis di posisi ${rank} dari ${st.standings.length}.${cupText}`,
        movement
      };
    }

    PlayerData.syncAges(st.squad);               // umur pemain terverifikasi mengikuti kalender game
    PlayerData.syncAges(st.leaguePlayers || []);
    return { ...plan, netWeekly, seasonEnd, phaseNote, movement };
  }

  static pickThreeRandomTakeoverCandidates(opponentSquad) {
    const existing = new Set(this.state.squad.map(p => this.nameKey(p.name)));
    return opponentSquad
      .filter(p => !existing.has(this.nameKey(p.name)))
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 8)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
  }

  static recordTableResult(clubId, gf, ga) {
    const row = this.state.standings.find(r => r.clubId === clubId);
    if (!row) return;
    row.played++; row.gf += gf; row.ga += ga;
    if (gf > ga) { row.won++; row.pts += 3; }
    else if (gf === ga) { row.drawn++; row.pts += 1; }
    else { row.lost++; }
  }

  static sortStandings() {
    this.state.standings.sort((a, b) => (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf));
  }

  /** Mulai musim baru (reset jadwal, pertahankan skuad & kas). */
  static startNewSeason() {
    const st = this.state;
    const seasonNum = parseInt(String(st.season).split('/')[0], 10) || 2026;
    const nextSeason = `${seasonNum + 1}/${seasonNum + 2}`;
    // Pergantian musim: umur, menit, performa, latihan, penurunan, cedera, pensiun, OVR, riwayat, akademi.
    const lifeReport = PlayerLife.processSeasonEnd(st);
    if (st.mode !== 'ARCADE') {
      if (st.nextTier) {
        st.tier = st.nextTier;
        st.leagueName = st.nextLeagueName || st.leagueName;
        st.clubs = st.nextClubs || (st.tier === 2 ? st.tier2Clubs : st.tier1Clubs);
        delete st.nextTier; delete st.nextLeagueName; delete st.nextClubs;
      }
      const opponents = st.clubs.filter(c => c.id !== st.clubId);
      const leagueFixtures = [...opponents.map(o => ({ ...o })), ...opponents.map(o => ({ ...o }))];
      const club = st.clubs.find(c => c.id === st.clubId) || { id: st.clubId, name: st.clubName, logo: st.clubLogo };
      const entrants = [...new Map([...(st.tier1Clubs || []), ...(st.tier2Clubs || []), club].map(c => [c.id, c])).values()];
      st.tournaments = this.buildSeasonTournaments(st.leagueId, entrants, club, st.tier, {
        season: nextSeason, lastSeasonTables: st.lastSeasonTables
      });
      st.cup = st.tournaments.find(t => t.kind !== 'ucl') || null;
      st.fixtures = this.buildMultiCompetitionCalendar(leagueFixtures, st.tournaments);
      st.leagueFixturesCount = leagueFixtures.length;
      st.cupCalendarAdded = true;
    } else {
      st.fixtures = this.buildArcadeLeagueFixtures(st.clubs, st.clubId);
    }
    st.totalWeeks = st.fixtures.length;
    st.week = 1;
    st.results = [];
    st.leaguePlayers = [];
    st.leaguePlayerClubKey = '';
    st.playerStats = [];
    (st.squad || []).forEach(player => {
      player.unplayedStreak = 0;
      player.lastComplaintWeek = 0;
      player.stamina = 100;
    });
    this.ensureLeaguePlayerDatabase(true);
    st.seasonFinished = false;
    st.eliminated = false;
    st.standings = st.clubs.map(c => ({
      clubId: c.id, clubName: c.name, logo: c.logo || '',
      played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0
    }));
    st.season = nextSeason;
    PlayerData.syncAges(st.squad);
    PlayerData.syncAges(st.leaguePlayers || []);
    st.lifeReport = lifeReport;
    this.normalizeSquad();
    if (st.squad.length >= 11) this.autoFixLineupAfterLife();
    return st;
  }
}
