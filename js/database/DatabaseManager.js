/**
 * DatabaseManager.js
 * Memuat database terpisah (/data/clubs/ & /data/players/) dan melengkapi skuad
 * hingga 25 pemain per klub (~1.600 pemain) dengan atribut & kontrak realistis.
 */
export class DatabaseManager {
  static leagues = [];
  static clubs = [];
  static players = [];
  static isLoaded = false;

  static SQUAD_TEMPLATE = [
    'GK', 'GK', 'GK',
    'LB', 'LB', 'CB', 'CB', 'CB', 'CB', 'RB', 'RB',
    'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM', 'CAM',
    'LW', 'LW', 'RW', 'RW', 'ST', 'ST', 'ST'
  ];

  static NAME_POOLS = {
    ENG_1: { first: ['Jack', 'Harry', 'Oliver', 'Declan', 'Cole', 'Phil', 'Kobbie', 'Levi', 'Trent', 'Jadon'], last: ['Smith', 'Walker', 'Palmer', 'Rice', 'Mainoo', 'Colwill', 'Gomez', 'Bowen', 'Watkins', 'Gordon'], nat: 'Inggris' },
    ESP_1: { first: ['Alejandro', 'Pau', 'Dani', 'Gavi', 'Mikel', 'Nico', 'Fermín', 'Marc', 'Unai', 'Yeremy'], last: ['García', 'Torres', 'Olmo', 'Merino', 'Williams', 'López', 'Cubarsí', 'Simón', 'Pino', 'Baena'], nat: 'Spanyol' },
    ITA_1: { first: ['Nicolò', 'Alessandro', 'Federico', 'Gianluigi', 'Davide', 'Sandro', 'Matteo', 'Lorenzo', 'Samuele', 'Giorgio'], last: ['Barella', 'Bastoni', 'Chiesa', 'Frattesi', 'Tonali', 'Pellegrini', 'Retegui', 'Scalvini', 'Ricci', 'Buongiorno'], nat: 'Italia' },
    GER_1: { first: ['Joshua', 'Kai', 'Leroy', 'Aleksandar', 'Maximilian', 'Jonathan', 'Nico', 'Robert', 'Angelo', 'Deniz'], last: ['Kimmich', 'Havertz', 'Sané', 'Pavlović', 'Beier', 'Tah', 'Schlotterbeck', 'Andrich', 'Stiller', 'Undav'], nat: 'Jerman' },
    FRA_1: { first: ['Warren', 'Bradley', 'William', 'Eduardo', 'Aurélien', 'Randal', 'Lucas', 'Théo', 'Youssouf', 'Khéphren'], last: ['Zaïre-Emery', 'Barcola', 'Saliba', 'Camavinga', 'Tchouaméni', 'Chevalier', 'Hernandez', 'Fofana', 'Thuram', 'Doué'], nat: 'Prancis' },
    POR_1: { first: ['Gonçalo', 'João', 'Diogo', 'António', 'Vitinha', 'Rafael', 'Pedro', 'Francisco', 'Nuno', 'Ruben'], last: ['Inácio', 'Neves', 'Costa', 'Silva', 'Leão', 'Gonçalves', 'Conceição', 'Mendes', 'Dias', 'Trincão'], nat: 'Portugal' },
    IDN_1: { first: ['Pratama', 'Asnawi', 'Marselino', 'Witan', 'Ramadhan', 'Egy', 'Nadeo', 'Beckham', 'Yakob', 'Dimas'], last: ['Arhan', 'Mangkualam', 'Ferdinan', 'Sulaeman', 'Sananta', 'Maulana', 'Argawinata', 'Putra', 'Sayuri', 'Drajad'], nat: 'Indonesia' },
    NED_1: { first: ['Xavi', 'Cody', 'Frenkie', 'Matthijs', 'Jurriën', 'Brian', 'Tijjani', 'Jerdy', 'Quinten', 'Bart'], last: ['Simons', 'Gakpo', 'de Jong', 'de Ligt', 'Timber', 'Brobbey', 'Reijnders', 'Schouten', 'Verbruggen', 'Veerman'], nat: 'Belanda' }
  };

  static async loadAll() {
    if (this.isLoaded) return;

    const [clubsRes, playersRes] = await Promise.all([
      fetch('./data/clubs/clubs_db.json'),
      fetch('./data/players/players_db.json')
    ]);

    const clubsData = await clubsRes.json();
    const playersData = await playersRes.json();

    this.leagues = clubsData.leagues || [];
    this.clubs = clubsData.clubs || [];
    const starPlayers = playersData.starPlayers || [];

    this.players = [];
    starPlayers.forEach(p => {
      this.players.push(this.normalizePlayer(p));
    });

    this.populateFullSquads();
    this.isLoaded = true;
  }

  static normalizePlayer(p) {
    return {
      ...p,
      stamina: p.stamina ?? 100,
      morale: p.morale ?? 85,
      fitness: p.fitness ?? 100,
      injuredWeeks: 0
    };
  }

  static seededRandom(seed) {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
  }

  static populateFullSquads() {
    let generatedCounter = 1000;

    this.clubs.forEach((club, cIdx) => {
      const existing = this.players.filter(p => p.clubId === club.id);
      const pool = this.NAME_POOLS[club.leagueId] || this.NAME_POOLS.ENG_1;

      for (let slot = existing.length; slot < this.SQUAD_TEMPLATE.length; slot++) {
        generatedCounter++;
        const seed = (cIdx + 1) * 137 + slot * 31;
        const pos = this.SQUAD_TEMPLATE[slot];
        const fName = pool.first[(slot + cIdx) % pool.first.length];
        const lName = pool.last[(slot * 3 + cIdx) % pool.last.length];

        const baseOvr = Math.max(64, Math.min(86, Math.round(club.reputation - 5 + (this.seededRandom(seed) * 8 - 4))));
        const age = 17 + Math.floor(this.seededRandom(seed + 2) * 16);
        const potential = age <= 23 ? Math.min(93, baseOvr + 4 + Math.floor(this.seededRandom(seed + 3) * 8)) : baseOvr + 1;

        const attrs = this.generateAttributes(pos, baseOvr, seed);
        const marketValue = Math.round(Math.pow(baseOvr / 50, 6.5) * 350000);
        const wage = Math.max(2500, Math.round(marketValue / 260));

        this.players.push({
          id: `P_${generatedCounter}`,
          name: `${fName} ${lName}`,
          clubId: club.id,
          age,
          nationality: pool.nat,
          position: pos,
          overall: baseOvr,
          potential,
          marketValue,
          wage,
          photo: '',
          stamina: 100,
          morale: 80,
          fitness: 100,
          injuredWeeks: 0,
          attributes: attrs
        });
      }
    });
  }

  static generateAttributes(pos, ovr, seed) {
    const jitter = (offset) => Math.round((this.seededRandom(seed + offset) - 0.5) * 8);
    const clamp = (v) => Math.max(35, Math.min(96, v));

    if (pos === 'GK') {
      return {
        pace: clamp(ovr - 20 + jitter(1)),
        shooting: clamp(ovr - 25 + jitter(2)),
        passing: clamp(ovr - 8 + jitter(3)),
        dribbling: clamp(ovr - 15 + jitter(4)),
        defending: clamp(ovr + 3 + jitter(5)),
        physical: clamp(ovr + 1 + jitter(6))
      };
    }
    if (['CB', 'LB', 'RB', 'CDM'].includes(pos)) {
      return {
        pace: clamp(ovr - (pos === 'CB' ? 6 : 0) + jitter(1)),
        shooting: clamp(ovr - 16 + jitter(2)),
        passing: clamp(ovr - 4 + jitter(3)),
        dribbling: clamp(ovr - 6 + jitter(4)),
        defending: clamp(ovr + 4 + jitter(5)),
        physical: clamp(ovr + 3 + jitter(6))
      };
    }
    return {
      pace: clamp(ovr + 3 + jitter(1)),
      shooting: clamp(ovr + (pos === 'ST' ? 4 : -2) + jitter(2)),
      passing: clamp(ovr + (pos.includes('M') ? 4 : -2) + jitter(3)),
      dribbling: clamp(ovr + 3 + jitter(4)),
      defending: clamp(ovr - 22 + jitter(5)),
      physical: clamp(ovr - 2 + jitter(6))
    };
  }

  static getClubsByLeague(leagueId) {
    if (!leagueId || leagueId === 'ALL') return this.clubs;
    return this.clubs.filter(c => c.leagueId === leagueId);
  }

  static getSquad(clubId) {
    return this.players.filter(p => p.clubId === clubId);
  }
}