/**
 * OnlineDataService.js (V6)
 * - Crest klub digenerate deterministik (SVG inline) => TIDAK ADA logo ngaco / broken image.
 * - Skuad: Verified 2026/27 -> Transfermarkt mirror -> generator nama per negara.
 *   Generator dipakai supaya pemain Man. United tidak pernah "nyasar" ke klub lain.
 * - Foto pemain: Wikipedia REST (CORS aktif) dengan fallback avatar SVG.
 */
import { PlayerData } from '../systems/PlayerData.js';

export class OnlineDataService {
  static SPORTSDB_BASE = 'https://www.thesportsdb.com/api/v1/json/123';
  static TM_API_BASE = 'https://transfermarkt-api.fly.dev';
  static photoCache = new Map();

  // ===== Skuad asli hasil sinkron Wikidata (SquadSync) =====
  static syncedSquads = {};          // nameKey klub -> { name, season, leagueId, list:[[nama,pos,ovr,kaki]], meta }
  static squadFetcher = null;        // diisi main.js -> SquadSync.fetchNow (hindari impor melingkar)

  static normKey(v) { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

  /** Skuad terverifikasi manual (prioritas tertinggi). */
  static getStaticList(teamName) {
    const teamKey = this.normKey(teamName);
    if (!teamKey) return null;
    const hit = Object.entries(this.VERIFIED_2026_SQUADS).find(([key]) => {
      const rk = this.normKey(key);
      return teamKey.includes(rk) || rk.includes(teamKey);
    });
    return hit ? { key: hit[0], list: hit[1], source: 'verified' } : null;
  }

  static getSyncedList(teamName) {
    const e = this.syncedSquads[this.normKey(teamName)];
    return e ? { key: this.normKey(teamName), list: e.list, meta: e.meta || {}, source: 'synced', name: e.name, leagueId: e.leagueId } : null;
  }

  static getRealList(teamName) { return this.getSyncedList(teamName) || this.getStaticList(teamName); }

  /** Semua skuad nyata yang diketahui: [{ key, name, list, source, leagueId }]. */
  static allRealLists() {
    const byKey = new Map(Object.entries(this.VERIFIED_2026_SQUADS)
      .map(([key, list]) => [this.normKey(key), { key, name: key, list, source: 'verified', leagueId: null }]));
    Object.entries(this.syncedSquads).forEach(([key, e]) => {
      const staticKey = [...byKey.keys()].find(sk => key.includes(sk) || sk.includes(key)) || key;
      byKey.set(staticKey, { key: e.name, name: e.name, list: e.list, meta: e.meta || {}, source: 'synced', leagueId: e.leagueId });
    });
    return [...byKey.values()];
  }
  static crestCache = new Map();

  static LEAGUES = [
    {
      id: 'ENG', name: 'Premier League', query: 'English Premier League',
      roster: ['Manchester City','Arsenal','Manchester United','Liverpool','Chelsea','Tottenham Hotspur','Newcastle United','Aston Villa','Brighton & Hove Albion','Crystal Palace','Fulham','Bournemouth','Everton','Brentford','Nottingham Forest','Leeds United','Sunderland','Coventry City','Ipswich Town','Hull City']
    },
    {
      id: 'ESP', name: 'La Liga', query: 'Spanish La Liga',
      roster: ['Real Madrid','FC Barcelona','Atlético de Madrid','Athletic Club','Real Sociedad','Villarreal CF','Real Betis','Sevilla FC','Valencia CF','RC Celta','CA Osasuna','Getafe CF','Rayo Vallecano','Deportivo Alavés','RCD Espanyol','Elche CF','Levante UD','Málaga CF','Racing Santander','RC Deportivo']
    },
    {
      id: 'ITA', name: 'Serie A', query: 'Italian Serie A',
      roster: ['Inter Milan','AC Milan','Juventus','Napoli','Atalanta','Como','AS Roma','Fiorentina','Bologna','Lazio','Udinese','Sassuolo','Parma','Genoa','Cagliari','Torino','Venezia','Lecce','Monza','Frosinone']
    },
    {
      id: 'GER', name: 'Bundesliga', query: 'German Bundesliga',
      roster: ['Bayern Munich','Borussia Dortmund','RB Leipzig','VfB Stuttgart','TSG Hoffenheim','Bayer Leverkusen','SC Freiburg','Eintracht Frankfurt','FC Augsburg','Mainz 05','Union Berlin','Borussia Mönchengladbach','Hamburger SV','1. FC Köln','Werder Bremen','FC Schalke 04','SV Elversberg','SC Paderborn 07']
    },
    {
      id: 'FRA', name: 'Ligue 1', query: 'French Ligue 1',
      roster: ['Paris Saint-Germain','AS Monaco','RC Strasbourg Alsace','Marseille','LOSC Lille','Olympique Lyonnais','Stade Rennais','RC Lens','Toulouse','OGC Nice','Paris FC','FC Lorient','AJ Auxerre','Angers SCO','Stade Brestois','Le Havre AC','ESTAC Troyes','Le Mans FC']
    },
    {
      id: 'IDN', name: 'BRI Super League', query: 'Indonesian Super League', queries: ['Indonesian Super League', 'Indonesian Liga 1'],
      roster: ['Persib Bandung','Borneo FC Samarinda','Persija Jakarta','Persebaya Surabaya','Bhayangkara Presisi Lampung FC','Dewa United Banten FC','Garudayaksa FC','Isenmulang Kalteng FC','Java United FC','Madura United FC','Bali United FC','Arema FC','Persita Tangerang','Persik Kediri','Persijap Jepara','PSIM Yogyakarta','PSM Makassar','PSS Sleman']
    },
    {
      id: 'POR', name: 'Primeira Liga', query: 'Portuguese Primeira Liga',
      roster: ['FC Porto','SL Benfica','Sporting CP','Santa Clara','FC Arouca','Académico de Viseu','FC Alverca','Gil Vicente','SC Braga','Estrela Amadora','Moreirense','Marítimo','FC Famalicão','Rio Ave','Vitória SC','CD Nacional','Casa Pia','Estoril Praia']
    },
    {
      id: 'NED', name: 'Eredivisie', query: 'Dutch Eredivisie',
      roster: ['ADO Den Haag','AFC Ajax','AZ Alkmaar','Excelsior Rotterdam','FC Groningen','FC Twente','FC Utrecht','Feyenoord','Fortuna Sittard','Go Ahead Eagles','NEC Nijmegen','PEC Zwolle','PSV Eindhoven','SC Cambuur','SC Heerenveen','Sparta Rotterdam','Telstar','Willem II']
    }
  ];


  // Kasta kedua 2026/27. Nama klub dipakai untuk badge asli dan pencarian skuad klub.
  static SECOND_DIVISIONS = {
    ENG: ['Birmingham City','Blackburn Rovers','Bolton Wanderers','Bristol City','Burnley','Cardiff City','Charlton Athletic','Derby County','Lincoln City','Middlesbrough','Millwall','Norwich City','Portsmouth','Preston North End','Queens Park Rangers','Sheffield United','Southampton','Stoke City','Swansea City','Watford','West Bromwich Albion','West Ham United','Wolverhampton Wanderers','Wrexham'],
    ESP: ['Real Oviedo','RCD Mallorca','Girona FC','UD Almería','UD Las Palmas','CD Castellón','Burgos CF','SD Eibar','Córdoba CF','Sporting Gijón','AD Ceuta','Albacete Balompié','FC Andorra','Granada CF','Real Sociedad B','CD Leganés','Real Valladolid','Cádiz CF','CD Tenerife','CD Eldense','Celta Fortuna','CE Sabadell'],
    ITA: ['Arezzo','Ascoli','Avellino','Benevento','Carrarese','Catanzaro','Cesena','Cremonese','Empoli','Hellas Verona','Juve Stabia','LR Vicenza','Mantova','Modena','Padova','Palermo','Pisa','Sampdoria','Südtirol','Virtus Entella'],
    GER: ['VfL Wolfsburg','1. FC Heidenheim','FC St. Pauli','Hannover 96','SV Darmstadt 98','1. FC Kaiserslautern','Hertha BSC','1. FC Nürnberg','VfL Bochum','Karlsruher SC','Dynamo Dresden','Holstein Kiel','Arminia Bielefeld','1. FC Magdeburg','Eintracht Braunschweig','Greuther Fürth','Energie Cottbus','VfL Osnabrück'],
    FRA: ['FC Nantes','AS Saint-Étienne','Stade Reims','FC Metz','Montpellier HSC','Rodez AF','Pau FC','Clermont Foot','Red Star FC','Grenoble Foot 38','USL Dunkerque','EA Guingamp','AS Nancy-Lorraine','Stade Lavallois','FC Annecy','US Boulogne','FC Sochaux-Montbéliard','Dijon FCO'],
    IDN: ['Persiraja Banda Aceh','PSMS Medan','PSPS Pekanbaru','Sumsel United','Persikad Depok','Adhyaksa Bekasi FC','PSGC Ciamis','Persiku Kudus','Kendal Tornado FC','Persela Lamongan','Deltras FC','RANS Nusantara FC','De Red FC','Persiba Balikpapan','Persipura Jayapura','PSIS Semarang','Barito Putera','Persis Solo','Semen Padang','PSBS Biak'],
    POR: ['SL Benfica B','FC Porto B','Sporting CP B','SC União Torreense','CD Tondela','FC Vizela','SC Farense','UD Leiria','Leixões SC','Avs Futebol','FC Felgueiras 1932','GD Chaves','Portimonense','Lusitânia Lourosa','FC Penafiel','CD Feirense','Amarante FC','Académica Coimbra'],
    NED: ['Almere City FC','AZ II','De Graafschap','FC Den Bosch','FC Dordrecht','FC Eindhoven','FC Emmen','Helmond Sport','Heracles Almelo','Jong Ajax','Jong PSV','MVV Maastricht','NAC Breda','RKC Waalwijk','Roda JC','TOP Oss','Jong Utrecht','Vitesse','FC Volendam','VVV-Venlo']
  };

  static LEAGUE_PROFILES = {
    ENG: { first: [92, 77], second: [81, 66], secondName: 'EFL Championship', cup: 'FA Cup', cupRounds: ['Babak 3','Babak 4','Babak 5','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'FA', name: 'FA Cup', kind: 'knockout', rounds: ['Babak 3','Babak 4','Babak 5','Perempat Final','Semifinal','Final'] },
      { id: 'EFL', name: 'Carabao Cup', kind: 'knockout', rounds: ['Babak 3','Babak 4','Perempat Final','Semifinal','Final'], doubleLegRounds: ['Semifinal'] },
      { id: 'UCL', name: 'UEFA Champions League', kind: 'ucl' }
    ], relegation: 3 },
    ESP: { first: [93, 76], second: [82, 67], secondName: 'Segunda División', cup: 'Copa del Rey', cupRounds: ['Babak 1','Babak 2','Babak 3','16 Besar','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'COPA_REY', name: 'Copa del Rey', kind: 'knockout', rounds: ['Babak 1','Babak 2','32 Besar','16 Besar','Perempat Final','Semifinal','Final'], doubleLegRounds: ['Semifinal'] },
      { id: 'UCL', name: 'UEFA Champions League', kind: 'ucl' }
    ], relegation: 3 },
    ITA: { first: [91, 75], second: [81, 66], secondName: 'Serie B', cup: 'Coppa Italia', cupRounds: ['Babak Awal','Babak 2','16 Besar','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'COPPA_ITALIA', name: 'Coppa Italia', kind: 'knockout', rounds: ['Babak Awal','Babak 2','16 Besar','Perempat Final','Semifinal','Final'], doubleLegRounds: ['Semifinal'] },
      { id: 'UCL', name: 'UEFA Champions League', kind: 'ucl' }
    ], relegation: 3 },
    GER: { first: [92, 76], second: [81, 66], secondName: '2. Bundesliga', cup: 'DFB-Pokal', cupRounds: ['Babak 1','Babak 2','16 Besar','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'DFB', name: 'DFB-Pokal', kind: 'knockout', rounds: ['Babak 1','Babak 2','16 Besar','Perempat Final','Semifinal','Final'] },
      { id: 'UCL', name: 'UEFA Champions League', kind: 'ucl' }
    ], relegation: 2 },
    FRA: { first: [90, 73], second: [79, 65], secondName: 'Ligue 2', cup: 'Coupe de France', cupRounds: ['Babak 7','Babak 8','32 Besar','16 Besar','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'COUPE_FRANCE', name: 'Coupe de France', kind: 'knockout', rounds: ['32 Besar','16 Besar','Perempat Final','Semifinal','Final'] },
      { id: 'UCL', name: 'UEFA Champions League', kind: 'ucl' }
    ], relegation: 2 },
    IDN: { first: [79, 66], second: [73, 60], secondName: 'Pegadaian Championship', cup: 'I.League Cup', cupRounds: ['Fase Grup 1','Fase Grup 2','Fase Gugur','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'ILEAGUE_CUP', name: 'I.League Cup', kind: 'group-knockout', directQuarterfinalQualifiers: ['Persib Bandung','Borneo FC Samarinda'], groups: [
        ['Persija Jakarta','Sumsel United','PSMS Medan'],
        ['Bhayangkara Presisi Lampung FC','Semen Padang','PSPS Pekanbaru'],
        ['Dewa United Banten FC','Persita Tangerang','Persiraja Banda Aceh'],
        ['Java United FC','Adhyaksa FC Bekasi','PSIS Semarang'],
        ['PSIM Yogyakarta','Persikad Depok','Persiku Kudus'],
        ['Garudayaksa FC','PSS Sleman','PSGC Ciamis'],
        ['Persebaya Surabaya','PSBS Biak','Kendal Tornado FC'],
        ['Persik Kediri','Persis Solo','Deltras FC'],
        ['Persijap Jepara','Madura United FC','Persela Lamongan'],
        ['Bali United FC','Barito Putera','Persiba Balikpapan'],
        ['PSM Makassar','Persipura Jayapura','De Red FC'],
        ['Arema FC','Isenmulang Kalteng FC','RANS Nusantara FC']
      ] }
    ], relegation: 3 },
    POR: { first: [88, 72], second: [79, 64], secondName: 'Liga Portugal 2', cup: 'Taça de Portugal', cupRounds: ['Babak 3','Babak 4','16 Besar','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'TACA', name: 'Taça de Portugal', kind: 'knockout', rounds: ['Babak 3','Babak 4','16 Besar','Perempat Final','Semifinal','Final'] },
      { id: 'ALLIANZ', name: 'Allianz Cup', kind: 'knockout', rounds: ['Perempat Final','Semifinal','Final'] },
      { id: 'UCL', name: 'UEFA Champions League', kind: 'ucl' }
    ], relegation: 3 },
    NED: { first: [88, 72], second: [79, 64], secondName: 'Eerste Divisie', cup: 'KNVB Beker', cupRounds: ['Babak 1','Babak 2','16 Besar','Perempat Final','Semifinal','Final'], tournaments: [
      { id: 'KNVB', name: 'KNVB Beker', kind: 'knockout', rounds: ['Babak 1','Babak 2','16 Besar','Perempat Final','Semifinal','Final'] },
      { id: 'UCL', name: 'UEFA Champions League', kind: 'ucl' }
    ], relegation: 2 }
  };

  static PLAYER_RATING_OVERRIDES = {
    'kylian mbappe': 92, 'vinicius junior': 91, 'jude bellingham': 91,
    'erling haaland': 92, 'lamine yamal': 91, 'rodri': 90,
    'mohamed salah': 90, 'kevin de bruyne': 90, 'harry kane': 90
  };

  static getKnownPlayerRating(name = '') {
    const key = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    return this.PLAYER_RATING_OVERRIDES[key] ?? null;
  }

  // Skuad 2026/27 (setelah bursa transfer musim panas 2026). Format: [nama, posisi, OVR, kaki]
  // Transfer masuk/keluar mengacu ESPN, Sports Mole & Wikipedia (Sep 2026). OVR = estimasi.
  static VERIFIED_2026_SQUADS = {
    'manchester united': [
      ['Senne Lammens','GK',80,'RF'],['Noussair Mazraoui','FB',82,'RF'],['Matthijs de Ligt','CB',84,'RF'],['Lisandro Martínez','CB',85,'LF'],['Diogo Dalot','FB',82,'RF'],
      ['Carlos Baleba','M',82,'RF'],['Kobbie Mainoo','M',82,'RF'],['Bruno Fernandes','M',88,'RF'],['Matheus Cunha','F',85,'RF'],['Bryan Mbeumo','F',85,'RF'],['Benjamin Šeško','F',83,'RF'],
      ['Karl Darlow','GK',74,'RF'],['Leny Yoro','CB',81,'RF'],['Harry Maguire','CB',79,'RF'],['Luke Shaw','FB',80,'LF'],['Andrey Santos','M',82,'RF'],['Youri Tielemans','M',82,'RF'],
      ['Manuel Ugarte','M',81,'RF'],['Mason Mount','M',79,'RF'],['Amad Diallo','F',82,'LF'],['Joshua Zirkzee','F',79,'RF'],['Patrick Dorgu','FB',78,'LF'],['Ayden Heaven','CB',76,'RF']
    ],
    'manchester city': [
      ['Gianluigi Donnarumma','GK',88,'RF'],['Joško Gvardiol','FB',86,'LF'],['Rúben Dias','CB',87,'RF'],['Abdukodir Khusanov','CB',82,'RF'],['Rico Lewis','FB',82,'RF'],
      ['Rodri','M',90,'RF'],['Elliot Anderson','M',86,'LF'],['Phil Foden','M',87,'LF'],['Ayyoub Bouaddi','M',80,'RF'],['Enzo Fernández','M',86,'RF'],['Erling Haaland','F',92,'LF'],
      ['Gerónimo Rulli','GK',78,'RF'],['Marc Guéhi','CB',85,'RF'],['Vitor Reis','CB',77,'RF'],['Matheus Nunes','M',81,'RF'],['Mateo Kovačić','M',83,'RF'],['Iliman Ndiaye','F',82,'RF'],
      ['Jérémy Doku','F',85,'RF'],['Antoine Semenyo','F',84,'RF'],['Rayan Cherki','F',85,'LF'],['Oscar Bobb','F',78,'RF'],['Nico O\'Reilly','FB',80,'LF'],['Max Alleyne','CB',73,'RF']
    ],
    'arsenal': [
      ['David Raya','GK',86,'RF'],['Jurriën Timber','FB',84,'RF'],['William Saliba','CB',89,'RF'],['Gabriel Magalhães','CB',88,'LF'],['Ben White','FB',83,'RF'],
      ['Declan Rice','M',89,'RF'],['Martin Ødegaard','M',88,'LF'],['Martín Zubimendi','M',85,'RF'],['Bukayo Saka','F',89,'LF'],['Viktor Gyökeres','F',86,'RF'],['Kai Havertz','F',84,'LF'],
      ['Illan Meslier','GK',76,'RF'],['Ezri Konsa','CB',83,'RF'],['Piero Hincapié','FB',83,'LF'],['Riccardo Calafiori','FB',83,'LF'],['Bruno Guimarães','M',86,'RF'],
      ['Eberechi Eze','M',84,'RF'],['Noni Madueke','F',83,'LF'],['Gabriel Martinelli','F',83,'RF'],['Christos Tzolis','F',81,'RF'],['Myles Lewis-Skelly','FB',79,'LF'],['Mikel Merino','M',83,'LF'],['Cristhian Mosquera','CB',79,'RF']
    ],
    'liverpool': [
      ['Alisson','GK',88,'RF'],['Milos Kerkez','FB',82,'LF'],['Virgil van Dijk','CB',88,'RF'],['Jérémy Jacquet','CB',80,'RF'],['Jeremie Frimpong','FB',83,'RF'],
      ['Ryan Gravenberch','M',86,'RF'],['Alexis Mac Allister','M',86,'RF'],['Dominik Szoboszlai','M',85,'RF'],['Florian Wirtz','M',86,'LF'],['Alexander Isak','F',87,'RF'],['Bradley Barcola','F',86,'LF'],
      ['Giorgi Mamardashvili','GK',82,'RF'],['Giovanni Leoni','CB',76,'RF'],['Joe Gomez','CB',79,'RF'],['Conor Bradley','FB',81,'RF'],['Víctor Muñoz','F',77,'RF'],
      ['Wataru Endo','M',78,'RF'],['Cody Gakpo','F',84,'RF'],['Hugo Ekitiké','F',84,'RF'],['Ronald Araújo','CB',85,'RF'],['Lucca Brughmans','F',74,'RF'],['Rio Ngumoha','F',76,'LF'],['Trey Nyoni','M',73,'RF']
    ],
    'chelsea': [
      ['Emiliano Martínez','GK',85,'RF'],['Valentín Barco','FB',77,'LF'],['Levi Colwill','CB',83,'LF'],['Maxence Lacroix','CB',83,'RF'],['Reece James','FB',85,'RF'],
      ['Moisés Caicedo','M',87,'RF'],['Cole Palmer','M',89,'LF'],['Morgan Rogers','M',86,'LF'],['Pedro Neto','F',84,'LF'],['João Pedro','F',85,'RF'],['Danny Welbeck','F',78,'RF'],
      ['Filip Jørgensen','GK',76,'RF'],['Wesley Fofana','CB',81,'RF'],['Jorrel Hato','CB',81,'LF'],['Marco Palestra','FB',80,'RF'],['Jordan Henderson','M',76,'RF'],
      ['Romeo Lavia','M',80,'RF'],['Estêvão','F',83,'RF'],['Emmanuel Emegha','F',79,'RF'],['Geovany Quenda','F',79,'RF'],['Malo Gusto','FB',80,'RF'],['Pep Chavarría','FB',74,'LF'],['Josh Acheampong','FB',76,'RF']
    ],
    'tottenham hotspur': [
      ['Guglielmo Vicario','GK',82,'RF'],['Andy Robertson','FB',82,'LF'],['Micky van de Ven','CB',85,'LF'],['Jan Paul van Hecke','CB',82,'RF'],['Pedro Porro','FB',84,'RF'],
      ['Sandro Tonali','M',86,'RF'],['Mateus Fernandes','M',82,'RF'],['James Maddison','M',84,'RF'],['Mohammed Kudus','F',84,'LF'],['Dominic Solanke','F',82,'LF'],['Omar Marmoush','F',84,'RF'],
      ['Martin Dúbravka','GK',75,'RF'],['Marcos Senesi','CB',79,'RF'],['Tosin Adarabioyo','CB',79,'RF'],['Destiny Udogie','FB',81,'LF'],['Lucas Bergvall','M',80,'RF'],
      ['Xavi Simons','M',84,'RF'],['Sávio','F',82,'LF'],['Mykhailo Mudryk','F',78,'LF'],['Wilson Odobert','F',78,'LF'],['Archie Gray','M',80,'RF'],['Ben Davies','CB',74,'LF'],['Rodrigo Bentancur','M',79,'RF']
    ],
    'real madrid': [
      ['Thibaut Courtois','GK',90,'LF'],['Marc Cucurella','FB',84,'LF'],['Antonio Rüdiger','CB',87,'RF'],['Éder Militão','CB',86,'RF'],['Trent Alexander-Arnold','FB',86,'RF'],
      ['Aurélien Tchouaméni','M',86,'RF'],['Federico Valverde','M',89,'RF'],['Jude Bellingham','M',91,'RF'],['Vinícius Júnior','F',90,'RF'],['Yan Diomande','F',84,'RF'],['Kylian Mbappé','F',92,'RF'],
      ['Andriy Lunin','GK',81,'RF'],['Dean Huijsen','CB',84,'RF'],['Ibrahima Konaté','CB',85,'RF'],['Denzel Dumfries','FB',83,'RF'],['Álvaro Carreras','FB',82,'LF'],['Bernardo Silva','M',88,'LF'],
      ['Eduardo Camavinga','M',85,'LF'],['Arda Güler','M',84,'LF'],['Rodrygo','F',85,'RF'],['Endrick','F',80,'LF'],['Carlos Espí','F',74,'RF'],['Raúl Asencio','CB',80,'RF']
    ],
    'fc barcelona': [
      ['Joan García','GK',84,'RF'],['Alejandro Balde','FB',83,'LF'],['Pau Cubarsí','CB',85,'RF'],['Eric García','CB',81,'RF'],['Jules Koundé','FB',86,'RF'],
      ['Frenkie de Jong','M',86,'RF'],['Pedri','M',89,'RF'],['Rodri','M',90,'RF'],['Lamine Yamal','F',91,'LF'],['Raphinha','F',87,'LF'],['Robert Lewandowski','F',85,'RF'],
      ['Wojciech Szczęsny','GK',78,'RF'],['Íñigo Martínez','CB',82,'LF'],['Gerard Martín','FB',78,'LF'],['João Cancelo','FB',82,'RF'],['Marc Casadó','M',81,'RF'],
      ['Dani Olmo','M',85,'RF'],['Fermín López','M',82,'RF'],['Anthony Gordon','F',84,'LF'],['Gabriel Jesus','F',80,'RF'],['Roony Bardghji','F',78,'LF'],['Gavi','M',83,'RF'],['Marc Bernal','M',77,'RF']
    ],
    'bayern munich': [
      ['Manuel Neuer','GK',87,'RF'],['Alphonso Davies','FB',85,'LF'],['Dayot Upamecano','CB',86,'RF'],['Kim Min-jae','CB',84,'RF'],['Joshua Kimmich','M',87,'RF'],
      ['Tom Bischof','M',80,'RF'],['Aleksandar Pavlović','M',82,'RF'],['Jamal Musiala','M',88,'RF'],['Michael Olise','F',86,'LF'],['Luis Díaz','F',86,'RF'],['Harry Kane','F',90,'RF'],
      ['Sven Ulreich','GK',76,'RF'],['Hiroki Itō','CB',79,'RF'],['Eric Dier','CB',79,'RF'],['Raphaël Guerreiro','FB',82,'LF'],['Konrad Laimer','M',82,'RF'],
      ['Lennart Karl','M',78,'RF'],['Jonathan Tah','CB',83,'RF'],['Serge Gnabry','F',84,'RF'],['Mathys Tel','F',78,'LF'],['Sacha Boey','FB',77,'RF'],['João Palhinha','M',82,'RF'],['Jonas Urbig','GK',74,'RF']
    ],
    'inter milan': [
      ['Yann Sommer','GK',84,'RF'],['Federico Dimarco','FB',85,'LF'],['Alessandro Bastoni','CB',86,'LF'],['Manuel Akanji','CB',85,'RF'],['Luis Henrique','FB',81,'RF'],
      ['Nicolò Barella','M',87,'RF'],['Hakan Çalhanoğlu','M',86,'RF'],['Henrikh Mkhitaryan','M',82,'RF'],['Lautaro Martínez','F',88,'RF'],['Marcus Thuram','F',85,'RF'],['Mehdi Taremi','F',80,'RF'],
      ['Josep Martínez','GK',76,'RF'],['John Stones','CB',84,'RF'],['Benjamin Pavard','CB',83,'RF'],['Carlos Augusto','FB',80,'LF'],['Davide Frattesi','M',81,'RF'],
      ['Piotr Zieliński','M',83,'RF'],['Curtis Jones','M',81,'RF'],['Marko Arnautović','F',78,'RF'],['Joaquín Correa','F',78,'RF'],['Djed Spence','FB',79,'RF'],['Tajon Buchanan','FB',76,'RF'],['Raffaele Di Gennaro','GK',72,'RF']
    ],
    'paris saint-germain': [
      ['Gianluigi Donnarumma','GK',87,'RF'],['Nuno Mendes','FB',85,'LF'],['Marquinhos','CB',86,'RF'],['Willian Pacho','CB',83,'LF'],['Achraf Hakimi','FB',86,'RF'],
      ['Vitinha','M',86,'RF'],['João Neves','M',83,'RF'],['Fabian Ruiz','M',84,'LF'],['Khvicha Kvaratskhelia','F',86,'LF'],['Ousmane Dembélé','F',86,'RF'],['Ferran Torres','F',82,'RF'],
      ['Matvey Safonov','GK',79,'RF'],['Lucas Beraldo','CB',78,'LF'],['Presnel Kimpembe','CB',80,'LF'],['Lucas Hernández','CB',82,'LF'],['Warren Zaïre-Emery','M',83,'RF'],
      ['Lee Kang-in','M',81,'LF'],['Mika Godts','F',79,'LF'],['Désiré Doué','F',80,'RF'],['Marco Asensio','F',80,'LF'],['Senny Mayulu','M',74,'RF'],['Lucas Digne','FB',79,'LF'],['Arnau Tenas','GK',74,'RF']
    ],
    'borussia dortmund': [
      ['Gregor Kobel','GK',86,'RF'],['Ramy Bensebaini','FB',80,'LF'],['Nico Schlotterbeck','CB',85,'LF'],['Waldemar Anton','CB',81,'RF'],['Julian Ryerson','FB',79,'RF'],
      ['Pascal Groß','M',80,'RF'],['Felix Nmecha','M',79,'RF'],['Julian Brandt','M',84,'RF'],['Ethan Nwaneri','F',78,'LF'],['Jamie Gittens','F',80,'LF'],['Serhou Guirassy','F',85,'RF'],
      ['Alexander Meyer','GK',74,'RF'],['Emre Can','CB',80,'RF'],['Niklas Süle','CB',82,'RF'],['Yan Couto','FB',77,'RF'],['Marcel Sabitzer','M',81,'RF'],
      ['Giovanni Reyna','M',77,'LF'],['Maximilian Beier','F',80,'RF'],['Donyell Malen','F',80,'RF'],['Youssoufa Moukoko','F',76,'LF'],['Salih Özcan','M',76,'RF'],['Joey Veerman','M',80,'RF'],['Silas Ostrzinski','GK',68,'RF']
    ],
    'persib bandung': [
      ['Kevin Ray Mendoza','GK',76,'RF'],['Edo Febriansah','FB',74,'LF'],['Nick Kuipers','CB',77,'RF'],['Gustavo Franca','CB',76,'RF'],['Henhen Herdiana','FB',74,'RF'],
      ['Marc Klok','M',77,'RF'],['Dedi Kusnandar','M',74,'RF'],['Tyronne del Pino','M',77,'LF'],['Ciro Alves','F',78,'RF'],['Beckham Putra','F',75,'RF'],['David da Silva','F',79,'RF'],
      ['Teja Paku Alam','GK',74,'RF'],['Kakang Rudianto','CB',73,'RF'],['Rachmat Irianto','M',75,'RF'],['Mateo Kocijan','M',74,'RF'],['Adam Alis','M',74,'RF'],['Robi Darwis','M',72,'RF'],
      ['Dimas Drajad','F',75,'RF'],['Ryan Kurnia','F',73,'RF'],['Febri Hariyadi','F',74,'RF'],['Zalnando','FB',72,'LF'],['Achmad Jufriyanto','CB',71,'RF'],['Ferdiansyah','F',71,'RF']
    ],
    'persija jakarta': [
      ['Carlos Eduardo','GK',76,'RF'],['Firza Andika','FB',74,'LF'],['Rizky Ridho','CB',78,'RF'],['Ondřej Kúdela','CB',78,'RF'],['Rio Fahmi','FB',74,'RF'],
      ['Maciej Gajos','M',77,'RF'],['Ramon Bueno','M',75,'RF'],['Ryo Matsumura','M',77,'RF'],['Witan Sulaeman','F',76,'LF'],['Gustavo Almeida','F',78,'RF'],['Marko Šimić','F',76,'RF'],
      ['Andritany Ardhiyasa','GK',74,'RF'],['Muhammad Ferarri','CB',75,'RF'],['Hansamu Yama','CB',73,'RF'],['Dony Tri Pamungkas','FB',74,'LF'],['Hanif Sjahbandi','M',74,'RF'],['Syahrian Abimanyu','M',74,'LF'],
      ['Resky Fandi','M',73,'RF'],['Rayhan Hannan','M',73,'RF'],['Riko Simanjuntak','F',74,'RF'],['Yandi Sofyan','F',72,'RF'],['Akbar Arjunsyah','CB',71,'RF'],['Adre Arido','GK',69,'RF']
    ]
  };

  static UCL_2026_CLUB_NAMES = [
    'AEK Athens','Arsenal','Aston Villa','Atlético de Madrid','Barcelona','Bayern München','Bodø/Glimt','Borussia Dortmund',
    'Club Brugge','Como','Fenerbahçe','Feyenoord','Galatasaray','Inter','LASK','Leipzig','Lens','Lille','Liverpool',
    'Man City','Man United','Napoli','Paris','Porto','PSV','Real Betis','Real Madrid','Roma','Sabah','Shakhtar',
    'Slavia Praha','Slovan Bratislava','Sporting CP','Stuttgart','Viking','Villarreal'
  ];

  static UCL_ELITE_CLUBS = [
    { id: 'UCL_RMA', name: 'Real Madrid', stadium: 'Santiago Bernabéu', reputation: 95, budget: 190000000, league: 'ESP' },
    { id: 'UCL_MCI', name: 'Manchester City', stadium: 'Etihad Stadium', reputation: 94, budget: 185000000, league: 'ENG' },
    { id: 'UCL_BAY', name: 'Bayern Munich', stadium: 'Allianz Arena', reputation: 93, budget: 170000000, league: 'GER' },
    { id: 'UCL_BAR', name: 'FC Barcelona', stadium: 'Spotify Camp Nou', reputation: 92, budget: 140000000, league: 'ESP' },
    { id: 'UCL_LIV', name: 'Liverpool', stadium: 'Anfield', reputation: 92, budget: 145000000, league: 'ENG' },
    { id: 'UCL_ARS', name: 'Arsenal', stadium: 'Emirates Stadium', reputation: 91, budget: 145000000, league: 'ENG' },
    { id: 'UCL_INT', name: 'Inter Milan', stadium: 'Giuseppe Meazza', reputation: 91, budget: 120000000, league: 'ITA' },
    { id: 'UCL_PSG', name: 'Paris Saint-Germain', stadium: 'Parc des Princes', reputation: 91, budget: 175000000, league: 'FRA' },
    { id: 'UCL_CHE', name: 'Chelsea', stadium: 'Stamford Bridge', reputation: 88, budget: 150000000, league: 'ENG' },
    { id: 'UCL_ATM', name: 'Atlético Madrid', stadium: 'Riyadh Air Metropolitano', reputation: 88, budget: 100000000, league: 'ESP' },
    { id: 'UCL_LEV', name: 'Bayer Leverkusen', stadium: 'BayArena', reputation: 87, budget: 95000000, league: 'GER' },
    { id: 'UCL_BVB', name: 'Borussia Dortmund', stadium: 'Signal Iduna Park', reputation: 87, budget: 90000000, league: 'GER' },
    { id: 'UCL_JUV', name: 'Juventus', stadium: 'Allianz Stadium', reputation: 86, budget: 100000000, league: 'ITA' },
    { id: 'UCL_MIL', name: 'AC Milan', stadium: 'San Siro', reputation: 86, budget: 95000000, league: 'ITA' },
    { id: 'UCL_NAP', name: 'Napoli', stadium: 'Stadio Diego Armando Maradona', reputation: 85, budget: 85000000, league: 'ITA' },
    { id: 'UCL_BEN', name: 'SL Benfica', stadium: 'Estádio da Luz', reputation: 84, budget: 70000000, league: 'POR' }
  ];

  /** Palet warna khas klub untuk crest yang digenerate. */
  static CLUB_COLORS = {
    'manchester united': ['#da291c', '#fbe122'], 'manchester city': ['#6cabdd', '#1c2c5b'],
    'arsenal': ['#ef0107', '#ffffff'], 'liverpool': ['#c8102e', '#00b2a9'],
    'chelsea': ['#034694', '#ffffff'], 'tottenham hotspur': ['#132257', '#ffffff'],
    'newcastle united': ['#241f20', '#ffffff'], 'aston villa': ['#95bfe5', '#670e36'],
    'brighton & hove albion': ['#0057b8', '#ffffff'], 'west ham united': ['#7a263a', '#1bb1e7'],
    'crystal palace': ['#1b458f', '#c4122e'], 'fulham': ['#ffffff', '#000000'],
    'bournemouth': ['#da291c', '#000000'], 'wolverhampton wanderers': ['#fdb913', '#231f20'],
    'everton': ['#003399', '#ffffff'], 'brentford': ['#e30613', '#ffffff'],
    'nottingham forest': ['#dd0000', '#ffffff'], 'leeds united': ['#ffffff', '#1d428a'],
    'real madrid': ['#ffffff', '#febe10'], 'fc barcelona': ['#a50044', '#004d98'],
    'atlético madrid': ['#cb3524', '#272e61'], 'atlético de madrid': ['#cb3524', '#272e61'], 'athletic bilbao': ['#ee2523', '#ffffff'], 'athletic club': ['#ee2523', '#ffffff'],
    'real sociedad': ['#0067b1', '#ffffff'], 'villarreal': ['#ffe667', '#005187'],
    'real betis': ['#00954c', '#ffffff'], 'sevilla': ['#d1001f', '#ffffff'], 'sevilla fc': ['#d1001f', '#ffffff'],
    'valencia': ['#ffffff', '#f18e00'], 'girona': ['#cd2534', '#ffffff'],
    'inter milan': ['#0068a8', '#000000'], 'ac milan': ['#fb090b', '#000000'],
    'juventus': ['#000000', '#ffffff'], 'napoli': ['#12a0d7', '#ffffff'],
    'as roma': ['#8e1f2f', '#f0bc42'], 'lazio': ['#87d8f7', '#ffffff'],
    'fiorentina': ['#5a2d81', '#ffffff'], 'bologna': ['#1a2f48', '#a51f2a'],
    'bayern munich': ['#dc052d', '#0066b2'], 'bayer leverkusen': ['#e32219', '#000000'],
    'borussia dortmund': ['#fde100', '#000000'], 'rb leipzig': ['#dd0741', '#001f47'],
    'eintracht frankfurt': ['#e1000f', '#000000'], 'vfb stuttgart': ['#e32219', '#ffffff'],
    'paris saint-germain': ['#004170', '#da291c'], 'as monaco': ['#e51b22', '#ffffff'],
    'marseille': ['#2faee0', '#ffffff'], 'losc lille': ['#e01e13', '#00367e'],
    'olympique lyonnais': ['#ffffff', '#1e3b8a'], 'ogc nice': ['#ed1c24', '#000000'],
    'sporting cp': ['#008057', '#ffffff'], 'sl benfica': ['#e00e0f', '#ffffff'],
    'fc porto': ['#00428c', '#ffffff'], 'sc braga': ['#c8102e', '#ffffff'],
    'psv eindhoven': ['#ed1c24', '#ffffff'], 'feyenoord': ['#e21e25', '#ffffff'],
    'afc ajax': ['#d2122e', '#ffffff'], 'az alkmaar': ['#e30613', '#ffffff'],
    'persib bandung': ['#1e5aa8', '#ffffff'], 'bhayangkara presisi lampung fc': ['#ffdf00', '#e30613'], 'garudayaksa fc': ['#c8102e', '#ffffff'], 'isenmulang kalteng fc': ['#c8102e', '#f4d03f'], 'java united fc': ['#164e8a', '#ffffff'], 'psim yogyakarta': ['#1e3a8a', '#ffffff'], 'persijap jepara': ['#facc15', '#111827'], 'atalanta': ['#1e71b8', '#000000'], 'persija jakarta': ['#e30613', '#ff7a00'],
    'persebaya surabaya': ['#00a651', '#ffffff'], 'bali united': ['#c8102e', '#ffffff'],
    'psm makassar': ['#e30613', '#ffffff'], 'arema fc': ['#0055a5', '#ffffff']
  };

  /** Nama pemain per negara, dipakai generator skuad (tidak pernah salah klub). */
  static NAME_POOLS = {
    ENG: { nat: 'Inggris', first: ['Jack','Harry','Oliver','Declan','Cole','Phil','Kobbie','Levi','Jarrod','Marcus','Aaron','Ben','Callum','Reece','Tyrone','Elliot'], last: ['Smith','Walker','Palmer','Rice','Mainoo','Colwill','Gomez','Bowen','Watkins','Gordon','Wharton','Branthwaite','Guehi','Eze','Livramento','Anderson'] },
    ESP: { nat: 'Spanyol', first: ['Alejandro','Pau','Dani','Gavi','Mikel','Nico','Fermín','Marc','Unai','Yeremy','Álvaro','Sergio','Bryan','Iker','Rodri','Aitor'], last: ['García','Torres','Olmo','Merino','Williams','López','Cubarsí','Simón','Pino','Baena','Morata','Gil','Zubimendi','Riquelme','Vivian','Sancet'] },
    ITA: { nat: 'Italia', first: ['Nicolò','Alessandro','Federico','Gianluigi','Davide','Sandro','Matteo','Lorenzo','Samuele','Giorgio','Riccardo','Andrea','Filippo','Cesare','Marco','Tommaso'], last: ['Barella','Bastoni','Chiesa','Frattesi','Tonali','Pellegrini','Retegui','Scalvini','Ricci','Buongiorno','Orsolini','Locatelli','Baldanzi','Casadei','Gatti','Pafundi'] },
    GER: { nat: 'Jerman', first: ['Joshua','Kai','Leroy','Aleksandar','Maximilian','Jonathan','Nico','Robert','Angelo','Deniz','Florian','Jamal','David','Robin','Karim','Tim'], last: ['Kimmich','Havertz','Sané','Pavlović','Beier','Tah','Schlotterbeck','Andrich','Stiller','Undav','Wirtz','Musiala','Raum','Koch','Adeyemi','Kleindienst'] },
    FRA: { nat: 'Prancis', first: ['Warren','Bradley','William','Eduardo','Aurélien','Randal','Lucas','Théo','Youssouf','Khéphren','Manu','Michael','Christopher','Ibrahima','Rayan','Enzo'], last: ['Zaïre-Emery','Barcola','Saliba','Camavinga','Tchouaméni','Kolo Muani','Hernandez','Fofana','Thuram','Doué','Koné','Olise','Nkunku','Konaté','Cherki','Millot'] },
    POR: { nat: 'Portugal', first: ['Gonçalo','João','Diogo','António','Vitinha','Rafael','Pedro','Francisco','Nuno','Ruben','Bernardo','Tomás','Otávio','Fábio','Ricardo','Tiago'], last: ['Inácio','Neves','Costa','Silva','Leão','Gonçalves','Conceição','Mendes','Dias','Trincão','Fernandes','Araújo','Palhinha','Carvalho','Horta','Djaló'] },
    IDN: { nat: 'Indonesia', first: ['Pratama','Asnawi','Marselino','Witan','Ramadhan','Egy','Nadeo','Beckham','Yakob','Dimas','Rizky','Ricky','Arkhan','Ivar','Hokky','Alfriyanto'], last: ['Arhan','Mangkualam','Ferdinan','Sulaeman','Sananta','Maulana','Argawinata','Putra','Sayuri','Drajad','Ridho','Kambuaya','Fikri','Jenner','Caraka','Ngoy'] },
    NED: { nat: 'Belanda', first: ['Xavi','Cody','Frenkie','Matthijs','Jurriën','Brian','Tijjani','Jerdy','Quinten','Bart','Ryan','Micky','Noa','Sem','Lutsharel','Kenneth'], last: ['Simons','Gakpo','de Jong','de Ligt','Timber','Brobbey','Reijnders','Schouten','Verbruggen','Veerman','Gravenberch','van de Ven','Lang','Steijn','Geertruida','Taylor'] }
  };

  static squadTemplate = ['GK','GK','FB','CB','CB','FB','M','M','M','F','F','GK','CB','FB','M','M','F','F','CB','M','F','FB','M'];

  // ============ CREST SVG DETERMINISTIK (anti logo ngaco) ============
  static initialsOf(name = '') {
    const clean = name.replace(/\b(FC|CF|SC|AC|AS|SL|AFC|Club|de|of)\b/gi, '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  static clubColors(name = '') {
    const key = name.toLowerCase().trim();
    if (this.CLUB_COLORS[key]) return this.CLUB_COLORS[key];
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
    return [`hsl(${h}, 62%, 34%)`, `hsl(${(h + 40) % 360}, 70%, 62%)`];
  }

  /** Crest bulat dengan inisial klub + warna klub. Selalu sama untuk nama yang sama. */
  static makeCrest(name = 'Club') {
    const key = name.toLowerCase().trim();
    if (this.crestCache.has(key)) return this.crestCache.get(key);
    const [c1, c2] = this.clubColors(name);
    const ini = this.initialsOf(name).slice(0, 3);
    const fs = ini.length >= 3 ? 17 : 21;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
      </linearGradient></defs>
      <circle cx="32" cy="32" r="30" fill="url(#g)" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="32" cy="32" r="24" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
      <text x="32" y="33" text-anchor="middle" dominant-baseline="middle" fill="#ffffff"
        font-family="system-ui,sans-serif" font-weight="900" font-size="${fs}"
        letter-spacing="0.5">${ini}</text>
    </svg>`;
    const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    this.crestCache.set(key, url);
    return url;
  }


  // ============ LOGO LIGA (emblem SVG lokal; logo asli dicoba dimuat online oleh ImageService) ============
  static LEAGUE_EMBLEMS = {
    ENG: { code: 'PL',  c: ['#3d195b', '#00ff85'] },
    ESP: { code: 'LL',  c: ['#ee8707', '#1d1d4f'] },
    ITA: { code: 'SA',  c: ['#0b6fb8', '#0a1f44'] },
    GER: { code: 'BL',  c: ['#d20515', '#1a1a1a'] },
    FRA: { code: 'L1',  c: ['#dae025', '#091c3e'] },
    IDN: { code: 'BRI', c: ['#c8102e', '#7f0a1d'] },
    POR: { code: 'PL',  c: ['#046a38', '#c8102e'] },
    NED: { code: 'ERE', c: ['#ff6b00', '#1b3a8c'] },
    UCL: { code: 'UCL', c: ['#0a1e5c', '#3b82f6'] }
  };

  /** Emblem liga bulat: warna & kode khas liga. Kasta 2 diberi pita angka 2. */
  static makeLeagueCrest(leagueId = 'ENG', tier = 1) {
    const key = `L_${leagueId}_${tier}`;
    if (this.crestCache.has(key)) return this.crestCache.get(key);
    const e = this.LEAGUE_EMBLEMS[leagueId] || this.LEAGUE_EMBLEMS.ENG;
    const fs = e.code.length >= 3 ? 15 : 20;
    const star = leagueId === 'UCL'
      ? `<path d="m32 11 3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L32 27.4l-6.5 3.5 1.3-7.2-5.3-5.1 7.3-1Z" fill="#fff"/>`
      : '';
    const textY = leagueId === 'UCL' ? 46 : 33;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${e.c[0]}"/><stop offset="1" stop-color="${e.c[1]}"/></linearGradient></defs>
      <path d="M32 3 55 11v19c0 15-9.5 25-23 31C18.500 55 9 45 9 30V11Z" fill="url(#lg)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M32 3 55 11v19c0 15-9.5 25-23 31Z" fill="rgba(0,0,0,.18)"/>
      ${star}
      <text x="32" y="${textY}" text-anchor="middle" dominant-baseline="middle" fill="#fff" font-family="system-ui,sans-serif" font-weight="900" font-size="${fs}" letter-spacing=".5">${e.code}</text>
      ${tier === 2 ? '<circle cx="48" cy="51" r="9" fill="#facc15" stroke="#fff" stroke-width="2"/><text x="48" y="51.500" text-anchor="middle" dominant-baseline="middle" fill="#1e293b" font-family="system-ui,sans-serif" font-weight="900" font-size="12">2</text>' : ''}
    </svg>`;
    const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    this.crestCache.set(key, url);
    return url;
  }

  static makeAvatarSVG(name = 'UFM') {
    const key = name.toLowerCase().trim();
    if (this.crestCache.has('p_' + key)) return this.crestCache.get('p_' + key);
    const ini = name.split(' ').filter(Boolean).slice(0, 2).map(n => n[0]).join('').toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="31" fill="#1e293b"/>
      <circle cx="32" cy="24" r="10" fill="#334155"/>
      <path d="M12 60c2-11 10-17 20-17s18 6 20 17z" fill="#334155"/>
      <text x="32" y="55" text-anchor="middle" fill="#38bdf8" font-family="system-ui,sans-serif" font-weight="800" font-size="11">${ini}</text>
    </svg>`;
    const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    this.crestCache.set('p_' + key, url);
    return url;
  }

  /** Daftar klub per kasta — crest lokal langsung tampil, badge asli menyusul di background. */
  static buildClubList(leagueObj, tier = 1) {
    if (!leagueObj || !leagueObj.id) return [];
    const profile = this.LEAGUE_PROFILES[leagueObj.id] || this.LEAGUE_PROFILES.ENG;
    const normalizeClub = (name) => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\b(fc|cf|afc|sc|ac|as|sl|rc|ogc|losc)\b/g, '').replace(/[^a-z0-9]/g, '');
    const firstRoster = Array.isArray(leagueObj.roster) ? leagueObj.roster : [];
    const firstKeys = new Set(firstRoster.map(normalizeClub));
    const secondRoster = Array.isArray(this.SECOND_DIVISIONS[leagueObj.id]) ? this.SECOND_DIVISIONS[leagueObj.id] : [];
    const roster = tier === 2
      ? secondRoster.filter(name => !firstKeys.has(normalizeClub(name)))
      : firstRoster;
    const band = tier === 2 ? profile.second : profile.first;
    if (!roster.length) return [];
    return roster.map((name, idx) => {
      const spread = Math.max(1, roster.length - 1);
      const reputation = Math.round(band[0] - ((band[0] - band[1]) * idx / spread));
      return {
        id: `CLUB_${leagueObj.id}_T${tier}_${idx}`,
        name, league: leagueObj.id, leagueId: leagueObj.id, tier,
        stadium: `${name} Stadium`,
        logo: this.makeCrest(name),
        reputation,
        budget: Math.max(leagueObj.id === 'IDN' ? 1200000 : (tier === 2 ? 3500000 : 9000000),
          Math.round((reputation - band[1] + 5) * (
            leagueObj.id === 'IDN' ? (tier === 2 ? 110000 : 180000) :
            tier === 2 ? 850000 : 1700000
          )))
      };
    });
  }

  static async fetchClubsByLeague(leagueObj, tier = 1) {
    // Roster klub disediakan secara lokal; pemilihan klub tidak bergantung API eksternal.
    return this.buildClubList(leagueObj, tier);
  }

  static buildPlayerObj(name, pos, overall, foot, clubId, idx, dob = null, externalPlayerId = null, age = null, ageSource = null) {
    const valueScale = String(clubId || '').includes('_IDN_') ? 65000 : 550000;
    const marketValue = Math.round(Math.pow(overall / 52, 7) * valueScale);
    const life = PlayerData.createLifeFields({ name, position: pos, overall, dateOfBirth: dob, age, ageSource });
    return {
      id: `P26_${clubId}_${idx}_${name.replace(/\s+/g, '')}`,
      name,
      clubId,
      position: pos,
      foot: foot || 'RF',
      overall,
      potential: PlayerData.potentialFor(name, overall, life.age),   // tersembunyi: tidak ditampilkan
      marketValue,
      wage: Math.max(5000, Math.round(marketValue / 240)),
      photo: '',
      stamina: 100,
      morale: 85,
      fitness: 100,
      injuredWeeks: 0,
      isStarter: idx < 11,
      ...life,
      externalPlayerId: externalPlayerId || life.externalPlayerId
    };
  }

  /** Skuad terverifikasi + efek Player Life (pemain pensiun disaring, regen akademi ditambah). */
  static verifiedSquadFor(key, list, teamId, { includeRegens = true, meta = {} } = {}) {
    const reg = PlayerData.registry;
    const out = [];
    list.forEach(([name, pos, ovr, foot], idx) => {
      if (reg?.retired?.[PlayerData.nameKey(name)]) return;
      const playerMeta = meta[PlayerData.nameKey(name)] || {};
      out.push(PlayerData.hydrate(this.buildPlayerObj(
        name, pos, ovr, foot, teamId, idx, playerMeta.dob || null,
        playerMeta.tmId || playerMeta.qid || null, playerMeta.age ?? null, playerMeta.ageSource || null
      )));
    });
    if (includeRegens) {
      (reg?.regens?.[key] || []).forEach((r, i) => {
        const base = this.buildPlayerObj(r.name, r.position, r.overall, 'RF', teamId, 100 + i);
        out.push({
          ...base, id: r.id || base.id, potential: r.potential, age: r.age, dateOfBirth: r.dateOfBirth,
          ageSource: r.ageSource || 'academy', ageVerified: true, attributes: r.attributes || base.attributes,
          generated: true, academy: true, isStarter: false
        });
      });
    }
    return out;
  }

  static async fetchWithTimeout(url, ms = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try { return await fetch(url, { signal: controller.signal }); }
    finally { clearTimeout(timer); }
  }

  static normalizeDob(value) {
    const raw = String(value || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = Date.parse(raw);
    if (!Number.isFinite(parsed)) return null;
    const date = new Date(parsed);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  /** Skuad offline deterministik untuk simulasi seluruh peserta liga tanpa request jaringan. */
  static getOfflineSquad(teamId, teamName, clubReputation = 70, leagueId = 'ENG') {
    const real = this.getRealList(teamName);
    if (real) return this.verifiedSquadFor(real.key, real.list, teamId, { meta: real.meta || {} });
    return this.generateSquad(teamId, teamName, clubReputation, leagueId);
  }

  /** Skuad 23 pemain: verified -> TM mirror -> generator lokal dengan batas waktu. */
  static async fetchClubSquad2026(teamId, teamName, clubReputation = 83, leagueId = 'ENG') {
    // Selalu cek roster live terlebih dahulu. Cache pendek supaya transfer musim berjalan masuk.
    let sy = this.getSyncedList(teamName);
    if (!sy && typeof this.squadFetcher === 'function') {
      try { await this.squadFetcher({ id: teamId, name: teamName, reputation: clubReputation, leagueId }); } catch (_) {}
      sy = this.getSyncedList(teamName);
    }
    if (sy) return this.verifiedSquadFor(sy.key, sy.list, teamId, { meta: sy.meta || {} });

    try {
      const sRes = await this.fetchWithTimeout(`${this.TM_API_BASE}/clubs/search/${encodeURIComponent(teamName)}`, 3500);
      if (sRes.ok) {
        const sData = await sRes.json();
        const tmId = sData?.results?.[0]?.id;
        if (tmId) {
          const qRes = await this.fetchWithTimeout(`${this.TM_API_BASE}/clubs/${tmId}/players`, 3500);
          if (qRes.ok) {
            const qData = await qRes.json();
            const list = (qData?.players || []).filter(p => p.name);
            if (list.length >= 15) {
              return list.slice(0, 23).map((p, idx) => {
                const pos = this.mapShortPos(p.position);
                const profile = this.LEAGUE_PROFILES[leagueId] || this.LEAGUE_PROFILES.ENG;
                const cap = Math.min(profile.first[0], leagueId === 'IDN' ? 79 : 91);
                const deterministic = Math.round(clubReputation - 7 + ((idx * 7) % 8));
                const ovr = this.getKnownPlayerRating(p.name) || Math.max(55, Math.min(cap, deterministic));
                const foot = p.foot === 'left' ? 'LF' : 'RF';
                const dob = this.normalizeDob(p.dateOfBirth || p.dob);
                const age = Number.parseInt(p.age, 10);
                return PlayerData.hydrate(this.buildPlayerObj(
                  p.name, pos, ovr, foot, teamId, idx, dob, p.id || null,
                  Number.isFinite(age) ? age : null, Number.isFinite(age) ? 'transfermarkt' : null
                ));
              });
            }
          }
        }
      }
    } catch (_) {}

    // TheSportsDB (key gratis) datanya sering usang (musim lalu) -> tidak dipakai untuk skuad.

    // Generator lokal: nama sesuai negara liga, TIDAK memakai pemain klub lain.
    const st = this.getStaticList(teamName);
    if (st) return this.verifiedSquadFor(st.key, st.list, teamId);
    return this.getOfflineSquad(teamId, teamName, clubReputation, leagueId);
  }

  static generateSquad(teamId, teamName, clubReputation, leagueId = 'ENG') {
    const pool = this.NAME_POOLS[leagueId] || this.NAME_POOLS.ENG;
    const seedBase = [...teamName].reduce((a, c) => a + c.charCodeAt(0), 0);
    const rnd = (n) => {
      const x = Math.sin(seedBase * 7.3 + n * 12.9) * 10000;
      return x - Math.floor(x);
    };
    const used = new Set();
    return this.squadTemplate.map((pos, idx) => {
      let name = '';
      for (let t = 0; t < 12; t++) {
        const f = pool.first[Math.floor(rnd(idx * 3 + t) * pool.first.length)];
        const l = pool.last[Math.floor(rnd(idx * 5 + t + 1) * pool.last.length)];
        name = `${f} ${l}`;
        if (!used.has(name)) break;
      }
      used.add(name);
      const profile = this.LEAGUE_PROFILES[leagueId] || this.LEAGUE_PROFILES.ENG;
      const leagueCap = leagueId === 'IDN' ? 79 : profile.first[0] - 1;
      const ovr = Math.max(52, Math.min(leagueCap, Math.round(clubReputation - 7 + rnd(idx + 9) * 7)));
      return {
        ...this.buildPlayerObj(name, pos, ovr, rnd(idx + 3) > 0.75 ? 'LF' : 'RF', teamId, idx),
        nationality: pool.nat,
        generated: true
      };
    });
  }

  /** Bursa pemain bebas fiktif untuk Tycoon; tersedia offline dan tidak mengambil pemain dari klub lain. */
  static getTycoonFreeAgents(leagueId = 'ENG') {
    const pool = [];
    const seen = new Set();
    for (let batch = 0; batch < 4 && pool.length < 48; batch++) {
      const generated = this.generateSquad(`FREE_${leagueId}_${batch}`, `Free Agents ${leagueId} ${batch + 1}`, 64, leagueId);
      generated.forEach((player, index) => {
        const key = player.name.toLowerCase().replace(/[^a-z]/g, '');
        if (seen.has(key)) return;
        seen.add(key);
        pool.push({
          ...player,
          id: `FA_${leagueId}_${batch}_${index}_${key}`,
          clubId: 'FREE_AGENTS',
          currentClubName: 'Free Agents',
          generated: true,
          isStarter: false,
          marketValue: Math.max(150000, Number(player.marketValue) || 450000),
          wage: Math.max(3500, Number(player.wage) || 8000)
        });
      });
    }
    return pool.slice(0, 48);
  }

  static mapShortPos(raw = '') {
    const s = String(raw).toLowerCase();
    if (s.includes('goal') || s === 'gk' || s.includes('keeper')) return 'GK';
    if (s.includes('full') || s.includes('left-back') || s.includes('right-back') || s.includes('wing-back') || s === 'fb' || s.includes('back-wing')) return 'FB';
    if (s.includes('back') || s.includes('defend') || s === 'cb') return 'CB';
    if (s.includes('mid') || s === 'm') return 'M';
    return 'F';
  }

  /** Foto pemain dari Wikipedia (CORS ok), fallback avatar. */
  static async resolveEntityImage(title, currentUrl) {
    if (currentUrl && currentUrl.startsWith('http')) return currentUrl;
    if (this.photoCache.has(title)) return this.photoCache.get(title);
    const fallback = this.makeAvatarSVG(title);
    this.photoCache.set(title, fallback);
    try {
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
      if (res.ok) {
        const data = await res.json();
        const src = data?.thumbnail?.source;
        if (src) {
          const url = src.replace(/\/\d+px-/, '/160px-');
          this.photoCache.set(title, url);
          return url;
        }
      }
    } catch (_) {}
    return fallback;
  }

  static async searchPlayersOnline(query) {
    const q = query.toLowerCase().trim();
    const reg = PlayerData.registry;
    const local = [];
    for (const { name: club, list, meta } of this.allRealLists()) {
      list.forEach(([name, pos, ovr], i) => {
        if (!name.toLowerCase().includes(q)) return;
        if (reg?.retired?.[PlayerData.nameKey(name)]) return;               // sudah pensiun
        const playerMeta = meta?.[PlayerData.nameKey(name)] || {};
        local.push(PlayerData.hydrate({
          ...this.buildPlayerObj(
            name, pos, ovr, 'RF', 'FREE', i, playerMeta.dob || null,
            playerMeta.tmId || playerMeta.qid || null, playerMeta.age ?? null, playerMeta.ageSource || null
          ),
          currentClubName: club
        }));
      });
    }
    try {
      const res = await fetch(`${this.SPORTSDB_BASE}/searchplayers.php?p=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        (data.player || []).filter(p => p.strSport === 'Soccer' && (!p.dateBorn || parseInt(p.dateBorn.slice(0, 4), 10) >= 1988) && !/retired/i.test(p.strStatus || '')).slice(0, 10).forEach((p, i) => {
          if (reg?.retired?.[PlayerData.nameKey(p.strPlayer)]) return;
          const obj = {
            ...this.buildPlayerObj(p.strPlayer, this.mapShortPos(p.strPosition), this.getKnownPlayerRating(p.strPlayer) || (78 + (i % 7)), 'RF', 'FREE', i),
            photo: p.strCutout || p.strThumb || '',
            currentClubName: p.strTeam || 'Bursa Transfer'
          };
          // Tanggal lahir dari API (sumber 'api'); Wikidata tetap dicoba di belakang layar bila belum ada.
          if (/^\d{4}-\d{2}-\d{2}$/.test(p.dateBorn || '')) PlayerData.primeFromApi(p.strPlayer, p.dateBorn);
          local.push(PlayerData.hydrate(obj));
        });
      }
    } catch (_) {}

    const seen = new Set();
    return local.filter(p => {
      const k = p.name.toLowerCase().replace(/[^a-z]/g, '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 16);
  }
}
