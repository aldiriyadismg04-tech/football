const POSITIONS = {
  GK: ['keeping', 'control', 'passing', 'balance', 'pace', 'strength', 'vision'],
  CB: ['tackling', 'heading', 'strength', 'balance', 'pace', 'passing', 'control'],
  FB: ['pace', 'tackling', 'passing', 'control', 'balance', 'strength', 'vision'],
  M: ['control', 'passing', 'vision', 'balance', 'pace', 'finishing', 'tackling'],
  F: ['finishing', 'pace', 'control', 'heading', 'balance', 'strength', 'vision']
};

const ATTRS = {
  balance: 'Keseimbangan', finishing: 'Finishing', control: 'Kontrol Bola', heading: 'Heading',
  pace: 'Kecepatan', keeping: 'Keeping', passing: 'Passing', tackling: 'Tackling',
  strength: 'Kekuatan', vision: 'Visi Bermain'
};

const BASE_SKILLS = {
  GK: { balance: 53, finishing: 18, control: 50, heading: 32, pace: 48, keeping: 66, passing: 49, tackling: 32, strength: 51, vision: 48 },
  CB: { balance: 57, finishing: 28, control: 48, heading: 62, pace: 51, keeping: 18, passing: 48, tackling: 64, strength: 62, vision: 48 },
  FB: { balance: 54, finishing: 37, control: 55, heading: 44, pace: 64, keeping: 18, passing: 57, tackling: 58, strength: 52, vision: 53 },
  M: { balance: 57, finishing: 52, control: 64, heading: 42, pace: 56, keeping: 18, passing: 64, tackling: 48, strength: 49, vision: 63 },
  F: { balance: 53, finishing: 65, control: 57, heading: 53, pace: 63, keeping: 18, passing: 46, tackling: 31, strength: 54, vision: 48 }
};

const POSITION_MISSIONS = {
  GK: [
    { id: 'keeper_saves', title: 'Tembok Terakhir', detail: 'Catat 6 penyelamatan.', metric: 'saves', target: 6 },
    { id: 'keeper_clean', title: 'Jaga Gawang', detail: 'Raih 2 clean sheet.', metric: 'cleanSheets', target: 2 },
    { id: 'keeper_rating', title: 'Tenang di Bawah Tekanan', detail: 'Raih rating 7,5 dalam 2 laga.', metric: 'greatRatings', target: 2 }
  ],
  CB: [
    { id: 'cb_tackles', title: 'Menang Duel', detail: 'Catat 8 tekel sukses.', metric: 'tackles', target: 8 },
    { id: 'cb_clean', title: 'Benteng Pertahanan', detail: 'Raih 2 clean sheet.', metric: 'cleanSheets', target: 2 },
    { id: 'cb_headers', title: 'Dominasi Udara', detail: 'Menang 5 duel udara.', metric: 'headers', target: 5 }
  ],
  FB: [
    { id: 'fb_assists', title: 'Overlap Mematikan', detail: 'Buat 2 assist.', metric: 'assists', target: 2 },
    { id: 'fb_tackles', title: 'Dua Arah', detail: 'Catat 7 tekel sukses.', metric: 'tackles', target: 7 },
    { id: 'fb_clean', title: 'Jaga Sisi Lapangan', detail: 'Raih 2 clean sheet.', metric: 'cleanSheets', target: 2 }
  ],
  M: [
    { id: 'mid_assists', title: 'Pengatur Serangan', detail: 'Buat 3 assist.', metric: 'assists', target: 3 },
    { id: 'mid_goals', title: 'Datang dari Lini Kedua', detail: 'Cetak 3 gol.', metric: 'goals', target: 3 },
    { id: 'mid_rating', title: 'Kuasai Tengah', detail: 'Raih rating 7,5 dalam 3 laga.', metric: 'greatRatings', target: 3 }
  ],
  F: [
    { id: 'f_goals', title: 'Naluri Gol', detail: 'Cetak 5 gol.', metric: 'goals', target: 5 },
    { id: 'f_assists', title: 'Bukan Cuma Finisher', detail: 'Buat 2 assist.', metric: 'assists', target: 2 },
    { id: 'f_rating', title: 'Tampil Konsisten', detail: 'Raih rating 7,5 dalam 3 laga.', metric: 'greatRatings', target: 3 }
  ]
};

const CAREER_MISSIONS = [
  { id: 'career_wins', title: 'Poin Penting', detail: 'Menangi 3 pertandingan.', metric: 'wins', target: 3 },
  { id: 'career_training', title: 'Kerja di Balik Layar', detail: 'Selesaikan 3 sesi latihan.', metric: 'training', target: 3 },
  { id: 'career_media', title: 'Wajah Baru Liga', detail: 'Ikuti 2 agenda media.', metric: 'media', target: 2 },
  { id: 'career_sponsor', title: 'Buktikan Nilai Komersial', detail: 'Tandatangani satu sponsor.', metric: 'sponsor', target: 1 },
  { id: 'career_contrib', title: 'Beri Dampak', detail: 'Kumpulkan 7 kontribusi posisi.', metric: 'contributions', target: 7 },
  { id: 'career_work', title: 'Mandiri', detail: 'Ambil 3 giliran kerja.', metric: 'work', target: 3 },
  { id: 'career_resilience', title: 'Bangkit Lagi', detail: 'Mainkan 3 pertandingan.', metric: 'matches', target: 3 },
  { id: 'career_story', title: 'Tumbuh di Luar Lapangan', detail: 'Hadapi 2 keputusan penting di luar pertandingan.', metric: 'events', target: 2 }
];

const ORIGIN_MISSIONS = {
  SSB: [
    { id: 'ssb_selection', title: 'Tempat di Skuad Utama', detail: 'Selesaikan 4 sesi latihan akademi.', metric: 'training', target: 4 },
    { id: 'ssb_standard', title: 'Standar Akademi', detail: 'Raih rating 7,5 dalam 4 pertandingan.', metric: 'greatRatings', target: 4 },
    { id: 'ssb_contribution', title: 'Lulus Ujian Pelatih', detail: 'Kumpulkan 12 kontribusi posisi.', metric: 'contributions', target: 12 }
  ],
  LEGACY: [
    { id: 'legacy_name', title: 'Nama Sendiri', detail: 'Raih rating 7,5 dalam 4 pertandingan.', metric: 'greatRatings', target: 4 },
    { id: 'legacy_result', title: 'Jawab di Lapangan', detail: 'Menangi 4 pertandingan liga utama.', metric: 'wins', target: 4 },
    { id: 'legacy_spotlight', title: 'Sorotan Publik', detail: 'Ikuti 3 agenda media dengan pilihanmu.', metric: 'media', target: 3 }
  ]
};

const ORIGINS = {
  ZERO: { name: 'Berjuang dari Nol', tier: 2, cash: 0, pressure: 12, note: 'Mulai dari kasta kedua tanpa gaji. Ambil kerja sampingan untuk membayar perjalanan dan tagihan hidup setiap tiga laga.' },
  SSB: { name: 'Alumni SSB', tier: 2, cash: 900, pressure: 25, note: 'Mulai dari kasta kedua tanpa kerja sampingan. Akademi menuntut disiplin, perkembangan, dan kontribusi konsisten.' },
  LEGACY: { name: 'Keturunan Pemain Ternama', tier: 1, cash: 3200, pressure: 82, note: 'Langsung masuk liga utama. Setiap performa dibandingkan dengan nama besar keluarga.' }
};

const SPONSORS = [
  { id: 'local', name: 'Stride Lokal', threshold: 18, signing: 180, bonus: 35, mission: 'Tampil konsisten agar merek lokal terus mendukungmu.' },
  { id: 'regional', name: 'Northline Sport', threshold: 42, signing: 450, bonus: 85, mission: 'Eksposur regional membuka kontrak yang lebih besar.' },
  { id: 'global', name: 'Apex Football', threshold: 68, signing: 1000, bonus: 160, mission: 'Bintang liga utama menarik perhatian sponsor global.' }
];

const MATCH_SCENARIOS = {
  GK: [
    { title: 'Umpan silang di kotak enam', prompt: 'Bola melengkung datang saat dua penyerang menutup ruang gerakmu.', choices: [['safe', 'Tangkap dan amankan'], ['brave', 'Tinju bola melewati kerumunan'], ['team', 'Amankan lalu mulai counter cepat']] },
    { title: 'Lawan lolos satu lawan satu', prompt: 'Penyerang lawan tinggal berhadapan denganmu dan mulai membuka sudut tembak.', choices: [['safe', 'Tunggu sampai ia menembak'], ['brave', 'Maju tutup sudut secepatnya'], ['team', 'Arahkan bek menutup jalur umpan']] },
    { title: 'Tekanan saat membangun serangan', prompt: 'Dua pemain lawan menekan tinggi. Bek tengah meminta bola kembali.', choices: [['safe', 'Umpan pendek ke bek'], ['brave', 'Lepaskan umpan jauh ke depan'], ['team', 'Cari gelandang yang bebas']] },
    { title: 'Tendangan penalti', prompt: 'Stadion hening. Penendang lawan menaruh bola di titik putih.', choices: [['safe', 'Baca gerak badan penendang'], ['brave', 'Pilih sudut dan terbang lebih awal'], ['team', 'Tenangkan diri, tetap di tengah lebih lama']] }],
  CB: [
    { title: 'Bola terobosan melewati garis', prompt: 'Penyerang lawan bergerak di belakangmu mengejar umpan terobosan.', choices: [['safe', 'Jaga garis dan paksa ia melebar'], ['brave', 'Potong bola dengan tekel'], ['team', 'Panggil bek lain untuk menjebak offside']] },
    { title: 'Sepak pojok menit akhir', prompt: 'Penyerang tertinggi lawan mengambil posisi tepat di depan gawang.', choices: [['safe', 'Jaga ruang dan lindungi kiper'], ['brave', 'Menempel ketat dan serang bola'], ['team', 'Atur ulang penjagaan rekan setim']] },
    { title: 'Keluar dari tekanan', prompt: 'Lawan menutup jalur umpan pendek dan stadion menuntut keputusan cepat.', choices: [['safe', 'Kembalikan bola ke kiper'], ['brave', 'Bawa bola melewati pressing pertama'], ['team', 'Umpan diagonal ke sisi lapangan']] },
    { title: 'Penyerang menerima bola membelakangi gawang', prompt: 'Satu kesalahan kecil bisa membuka ruang tembak di depan kotak penalti.', choices: [['safe', 'Tahan jarak dan tutup ruang'], ['brave', 'Rebut bola sekarang'], ['team', 'Tunggu bantuan gelandang bertahan']] }],
  FB: [
    { title: 'Sayap lawan menantang satu lawan satu', prompt: 'Winger cepat lawan menghadapimu dengan ruang untuk berlari.', choices: [['safe', 'Giring ia ke garis luar'], ['brave', 'Coba rebut bola lebih awal'], ['team', 'Panggil gelandang untuk double-team']] },
    { title: 'Ruang kosong di sisi lapangan', prompt: 'Tim menguasai bola dan jalur overlap terbuka di depanmu.', choices: [['safe', 'Jaga posisi untuk mencegah counter'], ['brave', 'Sprint melakukan overlap'], ['team', 'Kirim umpan silang lebih awal']] },
    { title: 'Transisi cepat setelah bola direbut', prompt: 'Kamu mendapat bola dengan lawan belum sempat membentuk pertahanan.', choices: [['safe', 'Amankan penguasaan bola'], ['brave', 'Bawa bola maju melewati garis tengah'], ['team', 'Umpan satu-dua dengan winger']] },
    { title: 'Kotak penalti dipadati pemain', prompt: 'Sebuah umpan silang bisa jadi peluang terakhir sebelum jeda.', choices: [['safe', 'Kirim bola ke tiang jauh'], ['brave', 'Masuk ke kotak untuk menyambut bola kedua'], ['team', 'Umpan tarik ke gelandang yang datang']] }],
  M: [
    { title: 'Pressing lawan menjepit lini tengah', prompt: 'Kamu menerima bola dengan lawan datang dari dua arah.', choices: [['safe', 'Putar bola ke bek yang bebas'], ['brave', 'Terobos pressing dengan dribel'], ['team', 'Mainkan umpan satu-dua cepat']] },
    { title: 'Lari penyerang di belakang bek', prompt: 'Penyerang mulai berlari dan kamu melihat celah di antara dua bek.', choices: [['safe', 'Jaga penguasaan lalu cari ulang celah'], ['brave', 'Lepaskan through ball sekarang'], ['team', 'Pancing bek keluar sebelum mengumpan']] },
    { title: 'Lawan kehilangan bola di tengah', prompt: 'Ada ruang untuk menyerang sebelum lawan kembali ke posisinya.', choices: [['safe', 'Tahan bola dan atur tempo'], ['brave', 'Bawa bola sampai kotak penalti'], ['team', 'Alihkan bola ke sisi lapangan']] },
    { title: 'Tim tertinggal satu gol', prompt: 'Pelatih meminta keputusan yang mengubah ritme pertandingan.', choices: [['safe', 'Tenangkan tim dan cari celah'], ['brave', 'Dorong semua pemain ke depan'], ['team', 'Bangun serangan lewat kombinasi pendek']] }],
  F: [
    { title: 'Bek lawan menjaga ketat', prompt: 'Kamu menerima bola membelakangi gawang dengan bek menempel.', choices: [['safe', 'Tahan bola dan tunggu dukungan'], ['brave', 'Putar badan lalu tembak'], ['team', 'Pantulkan bola ke gelandang yang berlari']] },
    { title: 'Umpan terobosan membelah pertahanan', prompt: 'Kamu berada di garis terakhir dan harus menentukan waktu berlari.', choices: [['safe', 'Tahan lari agar tidak offside'], ['brave', 'Sprint menyerang ruang kosong'], ['team', 'Tarik bek dan buka ruang untuk rekan']] },
    { title: 'Peluang di dalam kotak', prompt: 'Bola liar jatuh di kakimu. Kiper menutup sudut dekat.', choices: [['safe', 'Kontrol dulu lalu cari sudut'], ['brave', 'Tembak keras sentuhan pertama'], ['team', 'Umpan ke rekan yang lebih bebas']] },
    { title: 'Serangan balik dua lawan dua', prompt: 'Kamu berlari bersama satu rekan menghadapi dua bek yang mundur.', choices: [['safe', 'Bawa bola sampai bek mendekat'], ['brave', 'Tantang bek dan cari tembakan'], ['team', 'Berikan umpan terobosan ke rekan']] }]
};

const makeScenario = (title, prompt, safe, brave, team) => ({
  title, prompt,
  choices: [['safe', safe], ['brave', brave], ['team', team]]
});

const EXTRA_MATCH_SCENARIOS = {
  GK: [
    makeScenario('Bola muntah di depan gawang', 'Tembakan pertama ditepis, tetapi bola jatuh di dekat penyerang lawan.', 'Rebut bola sebelum penyerang menyambar', 'Terjang bola dengan seluruh badan', 'Teriakkan instruksi agar bek menyapu bola'),
    makeScenario('Tendangan bebas melengkung', 'Lawan mengincar sudut atas dari luar kotak penalti.', 'Atur pagar dan jaga sudut dekat', 'Tebak arah lalu bergerak lebih awal', 'Beri aba-aba kepada pagar untuk menutup lintasan'),
    makeScenario('Umpan balik dalam tekanan', 'Bek mengirim bola kepadamu sementara dua pemain lawan menutup ruang.', 'Kontrol dan oper pendek ke sisi aman', 'Kirim bola panjang melewati tekanan', 'Geser posisi untuk memberi jalur umpan kepada bek'),
    makeScenario('Menjadi sweeper keeper', 'Garis pertahanan bermain tinggi dan umpan lawan melewati para bek.', 'Tetap di kotak dan jaga gawang', 'Keluar jauh untuk memotong bola', 'Arahkan bek turun sambil menutup jalur umpan'),
    makeScenario('Tembakan berubah arah', 'Bola membentur kaki bek dan arah tembakannya berubah mendadak.', 'Tahan posisi dan baca pantulan', 'Menjatuhkan badan secepat mungkin', 'Panggil bek untuk mengamankan bola kedua'),
    makeScenario('Sepak pojok ke tiang dekat', 'Penyerang lawan berlari cepat menuju area yang kamu jaga.', 'Jaga garis gawang dan siapkan tangkapan', 'Keluar meninju bola di tengah kerumunan', 'Atur bek untuk mengawal pelari tiang dekat'),
    makeScenario('Dua penyerang berhadapan denganmu', 'Serangan balik membuatmu menghadapi pembawa bola dan satu opsi umpan.', 'Tutup sudut tembak tanpa terpancing', 'Maju paksa pembawa bola mengambil keputusan', 'Teriakkan bek untuk menutup penyerang kedua'),
    makeScenario('Bola licin setelah hujan', 'Tendangan jarak jauh meluncur cepat di atas rumput basah.', 'Tangkap dengan dua tangan di depan badan', 'Tepis kuat ke luar kotak penalti', 'Arahkan bek bersiap menyapu bola muntah'),
    makeScenario('Kesempatan memulai serangan', 'Tim merebut bola dan beberapa rekan mulai berlari ke ruang kosong.', 'Umpan pendek ke bek yang bebas', 'Lempar bola jauh untuk serangan cepat', 'Cari gelandang yang bisa mengubah sisi serangan'),
    makeScenario('Penyerang pura-pura menembak', 'Lawan mengayun kaki untuk membuatmu bergerak sebelum mengoper ke samping.', 'Tunggu bola benar-benar dilepas', 'Terjang pembawa bola sebelum ia mengumpan', 'Panggil bek menutup penerima umpan'),
    makeScenario('Bola silang melewati semua pemain', 'Umpan silang melambung menuju tiang jauh tanpa sentuhan siapa pun.', 'Geser dan tangkap dengan posisi seimbang', 'Loncat menepis bola keluar lapangan', 'Arahkan bek menjaga pemain di tiang jauh'),
    makeScenario('Menit akhir, tim unggul tipis', 'Lawan mengirim semua pemain ke kotak penalti untuk peluang terakhir.', 'Jaga gawang dan amankan bola pertama', 'Keluar menangkap umpan silang berisiko', 'Atur garis pertahanan dan jaga bola kedua')
  ],
  CB: [
    makeScenario('Penyerang mencoba berputar', 'Striker menerima bola dengan punggung menghadap gawang dan mencari ruang berbalik.', 'Jaga jarak dan tutup jalur ke kotak', 'Rebut bola sebelum ia sempat berputar', 'Minta gelandang membantu mengunci ruang'),
    makeScenario('Umpan tarik dari garis akhir', 'Winger lawan sudah melewati bek sayap dan mengirim bola ke tengah.', 'Jaga penyerang yang menunggu di kotak', 'Terobos jalur umpan dengan sliding block', 'Teriakkan bek lain untuk mengambil penyerang'),
    makeScenario('Bek sayapmu tertinggal', 'Pemain sayap lawan berlari melewati sisi dan rekanmu meminta perlindungan.', 'Geser menjaga ruang di belakangnya', 'Sprint menutup pembawa bola langsung', 'Tukar penjagaan dan beri instruksi ke gelandang'),
    makeScenario('Lawan meluncurkan bola panjang', 'Penyerang cepat mulai berlari sementara bola melambung di atas garis pertahanan.', 'Jaga posisi dan paksa duel ke udara', 'Mengejar lalu potong bola sebelum jatuh', 'Turunkan garis dan panggil bek kedua'),
    makeScenario('Tendangan bebas dekat kotak', 'Lawan menyiapkan bola mati dan memilih target tertinggi di dalam area.', 'Jaga zonal dan lindungi ruang kiper', 'Tempel ketat target utama', 'Atur ulang penjagaan sebelum bola dilepas'),
    makeScenario('Tekanan di kaki sendiri', 'Penyerang lawan menutup opsi oper dan kamu menguasai bola dekat garis.', 'Kembalikan bola kepada kiper', 'Lewati pressing dengan membawa bola', 'Umpan diagonal kepada bek sayap yang bebas'),
    makeScenario('Tembakan tertutup dari tengah', 'Gelandang lawan bersiap menembak dan beberapa pemain menutup pandangan kiper.', 'Tutup jalur tembak sambil menjaga posisi', 'Lempar badan untuk memblok tembakan', 'Panggil rekan menekan penembak dari sisi lain'),
    makeScenario('Umpan silang mendatar', 'Bola keras melintas di depan gawang menuju striker yang datang dari belakang.', 'Jaga striker dan blok jalur sentuhan', 'Potong bola dengan sapuan berani', 'Teriakkan bek sayap untuk menutup pengumpan'),
    makeScenario('Dua lawan satu di area tengah', 'Dua pemain lawan melakukan kombinasi cepat dan satu bek lain belum kembali.', 'Tahan jalur ke gawang dan perlambat serangan', 'Tekel pembawa bola saat celah terbuka', 'Arahkan gelandang turun menutup opsi umpan'),
    makeScenario('Striker menahan bola di kotak', 'Penyerang menerima umpan sambil menahan badanmu dan menunggu dukungan.', 'Jaga keseimbangan tanpa memberi penalti', 'Coba merebut bola dari sisi buta', 'Minta rekan mengapit sebelum ia berbalik'),
    makeScenario('Kartu kuning di babak pertama', 'Kamu sudah mendapat kartu dan penyerang lawan terus mencoba melewatimu.', 'Jaga jarak dan paksa ia melebar', 'Tetap lakukan tekel agresif saat ada peluang', 'Tukar lawan jaga dengan rekan setim'),
    makeScenario('Serangan terakhir dari bola mati', 'Skor imbang dan lawan mengirim bek tengahnya ke dalam kotak penalti.', 'Jaga ruang dan amankan bola kedua', 'Menangkan duel udara langsung', 'Atur penjagaan rekan sebelum tendangan')
  ],
  FB: [
    makeScenario('Winger mengubah arah mendadak', 'Pemain sayap lawan menggiring bola dekat garis lalu memotong ke dalam.', 'Tutup jalur ke tengah dan paksa ke sisi luar', 'Coba mencuri bola saat ia mengubah arah', 'Minta gelandang menutup jalur tembak'),
    makeScenario('Overlap tanpa penjagaan', 'Winger tim menguasai bola dan kamu melihat ruang terbuka di sisi lapangan.', 'Tahan posisi untuk berjaga dari serangan balik', 'Lari overlap sampai dekat garis akhir', 'Mulai underlap ke ruang di antara bek'),
    makeScenario('Umpan silang diblok lawan', 'Bek menghadang umpan silang pertamamu dan bola kembali ke kakimu.', 'Amankan bola dan mulai ulang serangan', 'Coba kirim silang kedua dengan cepat', 'Umpan tarik kepada gelandang di luar kotak'),
    makeScenario('Penyerang masuk ke tiang jauh', 'Saat bola bergerak di sisi seberang, lawan menyelinap di belakangmu.', 'Ikuti lari penyerang sampai kotak', 'Potong bola silang sebelum tiba', 'Panggil bek tengah mengambil alih penjagaan'),
    makeScenario('Kartu kuning menghadapi winger cepat', 'Winger lawan terus menantangmu satu lawan satu setelah kamu menerima kartu.', 'Jaga jarak dan arahkan ke bantuan', 'Tekel bersih sebelum ia mencapai kotak', 'Minta gelandang melakukan pressing ganda'),
    makeScenario('Serangan balik di sisi lapangan', 'Kamu merebut bola dan ruang di depan terbuka, tetapi rekan setim belum naik.', 'Kuasai bola dan tunggu dukungan', 'Bawa bola maju melewati garis tengah', 'Umpan cepat ke winger yang berlari'),
    makeScenario('Lawan mengganti sisi permainan', 'Umpan jauh diarahkan ke pemain bebas di sisi lapanganmu.', 'Mundur menjaga ruang di belakang', 'Sprint memotong bola di udara', 'Arahkan rekan menggeser blok pertahanan'),
    makeScenario('Umpan satu-dua di dekat garis', 'Winger dan gelandang lawan bertukar umpan untuk melewatimu.', 'Tutup jalur ke garis akhir', 'Tekan pemain yang akan menerima bola', 'Tandai opsi umpan dan minta winger membantu'),
    makeScenario('Ruang untuk umpan tarik', 'Kamu sampai di dekat kotak dan striker meminta bola di antara bek.', 'Kirim umpan aman ke kaki rekan', 'Lepaskan umpan terobosan melewati bek', 'Tarik bola ke gelandang yang datang terlambat'),
    makeScenario('Lemparan ke dalam di menit akhir', 'Tim tertinggal dan hanya punya satu kesempatan membangun serangan dari sisi.', 'Lempar pendek agar penguasaan aman', 'Lempar jauh langsung ke kotak penalti', 'Gunakan kombinasi cepat dengan gelandang'),
    makeScenario('Benturan setelah duel udara', 'Winger lawan terjatuh dan meminta pelanggaran sementara bola masih hidup.', 'Pastikan posisi bertahan sebelum mengejar bola', 'Kejar bola lepas untuk memulai serangan', 'Bantu rekan mengatur ulang garis pertahanan'),
    makeScenario('Jalur tembak terbuka di sisi kotak', 'Lawan memotong ke dalam dan menyiapkan tembakan melengkung.', 'Tutup sudut tanpa melakukan kontak berbahaya', 'Terjang untuk memblok tembakannya', 'Arahkan gelandang menutup kaki dominannya')
  ],
  M: [
    makeScenario('Lawan menjaga ketat di tengah', 'Kamu menerima bola dengan satu gelandang menempel dari belakang.', 'Lindungi bola dan oper ke bek bebas', 'Putar badan melewati penjagaan', 'Mainkan umpan satu-dua dengan rekan terdekat'),
    makeScenario('Ruang di belakang garis pertahanan', 'Penyerang berlari di antara dua bek dan membuka jalur umpan terobosan.', 'Tahan bola sampai larinya jelas', 'Lepaskan through ball melewati garis', 'Pancing bek bergerak lalu oper ke sisi lain'),
    makeScenario('Peluang tembak dari luar kotak', 'Bola liar jatuh di depanmu saat semua bek mundur ke kotak penalti.', 'Kontrol dan cari umpan yang lebih baik', 'Tembak langsung sebelum lawan menutup', 'Umpan ke rekan di sisi dengan sudut lebih baik'),
    makeScenario('Counterpress setelah kehilangan bola', 'Tim kehilangan bola dan lawan mulai berlari ke ruang kosong.', 'Mundur menjaga bentuk tim', 'Tekan pembawa bola seketika', 'Tutup jalur umpan utama sambil panggil rekan'),
    makeScenario('Pergantian sisi cepat', 'Sisi kiri padat pemain, tetapi sisi kanan lapangan terbuka lebar.', 'Umpan pendek kembali untuk reset', 'Kirim umpan panjang membelah lapangan', 'Bawa bola beberapa langkah lalu alihkan sisi'),
    makeScenario('Tim tertinggal menjelang jeda', 'Pelatih meminta tempo lebih tinggi tanpa kehilangan keseimbangan lini tengah.', 'Pertahankan bola dan bangun sabar', 'Bawa bola menerobos ke depan', 'Atur kombinasi cepat dengan dua rekan'),
    makeScenario('Lawan mengunci gelandang jangkar', 'Dua lawan menutup pemain bertahan dan memaksamu turun menjemput bola.', 'Bantu sirkulasi dari posisi lebih dalam', 'Terima bola di bawah tekanan lalu berbalik', 'Tarik penjaga dan buka ruang untuk bek'),
    makeScenario('Ruang tembak di antara lini', 'Penyerang menarik bek keluar sehingga ada celah tepat di depan kotak.', 'Umpan ke sayap untuk memperlebar blok', 'Bawa bola masuk ke celah dan tembak', 'Kirim umpan pendek kepada striker yang turun'),
    makeScenario('Rebutan bola kedua', 'Duel udara dimenangkan rekan, tetapi bola jatuh di antara beberapa pemain.', 'Amankan bola dan tenangkan tempo', 'Serbu bola untuk memulai serangan cepat', 'Arahkan bola ke rekan yang berdiri bebas'),
    makeScenario('Menerima bola membelakangi gawang', 'Bek lawan mendekat sementara winger meminta umpan ke ruang kosong.', 'Pantulkan bola ke bek yang datang', 'Berputar dan serang kotak penalti', 'Gunakan sentuhan pertama untuk melepas winger'),
    makeScenario('Bertahan dengan keunggulan satu gol', 'Lawan menekan dan kamu harus memilih kapan mengalirkan bola ke depan.', 'Jaga bola dekat garis dan kurangi risiko', 'Lakukan pressing tinggi untuk merebutnya', 'Umpan cepat ke striker agar tim naik'),
    makeScenario('Kapten meminta bola saat ditekan', 'Rekan yang lebih berpengalaman memanggil bola tetapi lawan sudah menutupnya.', 'Pilih opsi aman yang tetap menjaga bola', 'Coba umpan terobosan yang berisiko', 'Beri isyarat dan pindahkan serangan ke sisi lain')
  ],
  F: [
    makeScenario('Bek menutup kaki dominanmu', 'Kamu menerima bola di kotak, tetapi bek memaksa badanmu menghadap sisi lemah.', 'Kontrol dan cari posisi tembak baru', 'Tembak cepat dengan kaki yang tersedia', 'Umpan kepada rekan yang datang dari belakang'),
    makeScenario('Duel udara melawan bek tinggi', 'Umpan jauh datang dan bek tengah lawan unggul tinggi badan.', 'Tahan posisi agar bola jatuh ke gelandang', 'Lompat menantang duel udara', 'Arahkan sundulan ke jalur lari rekan'),
    makeScenario('Kiper keluar dari garis', 'Umpan terobosan membawamu mendekati kiper yang maju menutup sudut.', 'Sentuh bola ke samping dan jaga kendali', 'Cungkil bola melewati kiper', 'Umpan ke rekan yang berlari sejajar'),
    makeScenario('Dua bek mengepung di kotak', 'Kamu menguasai bola dekat titik penalti sementara dua bek menutup ruang.', 'Lindungi bola sampai dukungan datang', 'Coba melewati bek pertama dengan dribel', 'Tarik dua bek lalu sodorkan bola ke rekan'),
    makeScenario('Umpan silang menuju tiang dekat', 'Winger mengirim bola cepat dan kamu harus memilih jalur lari.', 'Tahan lari agar bisa mengontrol bola', 'Serang tiang dekat untuk sentuhan pertama', 'Buka ruang bagi pemain yang datang dari belakang'),
    makeScenario('Bola muntah di area penalti', 'Tembakan rekan ditepis kiper dan bola jatuh di dekat kakimu.', 'Kontrol bola sebelum memilih sudut', 'Sambar bola dengan tembakan pertama', 'Kirim bola ke rekan yang lebih bebas'),
    makeScenario('Garis offside sangat tinggi', 'Lawan bermain dengan garis rapat dan kamu melihat celah di belakang bek.', 'Atur waktu lari setelah umpan dilepas', 'Sprint sekarang untuk mengejar ruang', 'Turun menjemput bola dan tarik bek keluar'),
    makeScenario('Bek lawan terpancing maju', 'Bek tengah meninggalkan posisinya untuk mengejar bola yang kamu kuasai.', 'Tahan bola sambil melindungi penguasaan', 'Putar badan menyerang ruang yang terbuka', 'Pantulkan bola kepada gelandang yang masuk'),
    makeScenario('Serangan dua lawan tiga', 'Kamu membawa bola saat rekan lain berlari menghadapi bek yang lebih banyak.', 'Tunggu dukungan sebelum masuk kotak', 'Tantang bek terakhir dan cari tembakan', 'Lepas umpan ke rekan yang punya jalur lebih jelas'),
    makeScenario('Tendangan bebas untuk tim', 'Kamu berdiri dekat bola mati dan kiper mengatur pagar.', 'Umpan pendek untuk membuka sudut', 'Tembak langsung melewati pagar', 'Buat gerakan tipuan agar rekan menembak'),
    makeScenario('Tim bertahan dengan skor imbang', 'Kamu menjadi pemain terdepan dan harus memutuskan apakah mengejar bek.', 'Jaga posisi untuk menjadi opsi serangan balik', 'Tekan kiper dan bek pembawa bola', 'Arahkan pressing agar umpan lawan menuju sisi'),
    makeScenario('Umpan tarik di garis akhir', 'Rekan melewati bek dan bola akan dikirim ke area penalti.', 'Cari ruang kosong di titik penalti', 'Serang ruang dekat gawang secepatnya', 'Tahan posisi untuk memberi jalur umpan balik')
  ]
};

Object.keys(MATCH_SCENARIOS).forEach(position => {
  MATCH_SCENARIOS[position] = [...MATCH_SCENARIOS[position], ...EXTRA_MATCH_SCENARIOS[position]];
  MATCH_SCENARIOS[position].forEach((scenario, index) => { scenario.id = `${position}-${index + 1}`; });
});

const CAREER_EVENTS = [
  { id: 'coach', title: 'Percakapan dengan pelatih', story: 'Pelatih mengajakmu bicara seusai latihan dan meminta satu fokus untuk pekan ini.', choices: [
    { title: 'Minta peran lebih besar', detail: 'Tekanan naik, pelatih melihat ambisimu.', effects: { pressure: 5, mediaExposure: 2, skillPoints: 1 } },
    { title: 'Tawarkan diri membantu tim', detail: 'Kepercayaan dan hubungan tim membaik.', effects: { pressure: -4, skillPoints: 1, energy: -4 } },
    { title: 'Minta program pengembangan pribadi', detail: 'Latihan tambahan mengasah atribut pilihanmu.', effects: { skillPoints: 2, energy: -9 } }
  ] },
  { id: 'agent', title: 'Pesan dari perantara', story: 'Seorang agen menawarkan koneksi, tetapi meminta komitmen waktu dan biaya.', choices: [
    { title: 'Ambil pertemuan', detail: 'Bayar biaya konsultasi dan buka peluang sponsor.', effects: { cash: -80, mediaExposure: 8, pressure: 3 } },
    { title: 'Tolak dan fokus bermain', detail: 'Jaga fokus, energi, dan uangmu.', effects: { energy: 5, pressure: -2 } },
    { title: 'Minta bicara dengan keluarga dulu', detail: 'Keputusan lebih tenang, sorotan bertambah sedikit.', effects: { mediaExposure: 3, pressure: -5 } }
  ] },
  { id: 'teammate', title: 'Rekan setim kehilangan kepercayaan diri', story: 'Rekanmu baru gagal di laga penting. Ia mengajakmu bicara sebelum latihan.', choices: [
    { title: 'Temani latihan ekstra', detail: 'Hubungan tim menguat, tetapi tubuhmu lelah.', effects: { energy: -8, pressure: -3, skillPoints: 1 } },
    { title: 'Ajaknya bicara dengan pelatih', detail: 'Kamu menunjukkan kepemimpinan.', effects: { mediaExposure: 3, pressure: -1, skillPoints: 1 } },
    { title: 'Jaga batas dan pulihkan diri', detail: 'Energi pulih agar siap menghadapi pertandingan.', effects: { energy: 10 } }
  ] },
  { id: 'family', title: 'Kabar dari rumah', story: 'Keluarga menghubungimu. Mereka bangga, tetapi juga merindukanmu.', choices: [
    { title: 'Pulang menjenguk', detail: 'Pulihkan mental dengan keluarga, perjalanan menguras tenaga.', effects: { pressure: -10, energy: -5 } },
    { title: 'Video call dan tetap di klub', detail: 'Jaga keseimbangan tanpa melewatkan sesi tim.', effects: { pressure: -5, energy: 2 } },
    { title: 'Fokus ke pertandingan berikutnya', detail: 'Ambisi bertambah dan sorotan media meningkat.', effects: { pressure: 4, mediaExposure: 5, skillPoints: 1 } }
  ] },
  { id: 'media', title: 'Wawancara yang memancing', story: 'Reporter menanyakan apakah kamu pantas mendapat tempat utama.', choices: [
    { title: 'Buktikan lewat kerja keras', detail: 'Jawaban tenang menurunkan tekanan.', effects: { pressure: -7, mediaExposure: 4 } },
    { title: 'Tantang dirimu di depan kamera', detail: 'Sorotan dan ekspektasi naik bersama.', effects: { pressure: 8, mediaExposure: 12, skillPoints: 1 } },
    { title: 'Puji rekan dan pelatih', detail: 'Dukungan tim tumbuh dan tekanan mereda.', effects: { pressure: -4, mediaExposure: 6 } }
  ] }
];

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const average = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

export class BeAStar {
  static ATTRS = ATTRS;
  static POSITIONS = POSITIONS;
  static ORIGINS = ORIGINS;
  static MATCHES_PER_SEASON = 18;

  static migrate(st, market = []) {
    if (!st || st.mode !== 'BE_A_STAR') return st;
    st.origin = ORIGINS[st.origin] ? st.origin : 'ZERO';
    st.position = POSITIONS[st.position] ? st.position : 'F';
    st.stats ||= this.emptyStats();
    st.careerStats ||= this.emptyStats();
    st.matchHistory ||= [];
    st.awardHistory ||= [];
    st.missionHistory ||= [];
    st.missions ||= [];
    st.transferHistory ||= [];
    st.transferOffers ||= [];
    st.lastEventIds ||= [];
    st.activeMatch ||= null;
    st.pendingEvent ||= null;
    st.weeklySalary ||= 0;
    st.charisma = Number.isFinite(Number(st.charisma)) ? Math.max(0, Number(st.charisma)) : 10;
    st.charityTotal = Math.max(0, Number(st.charityTotal) || 0);
    if (!Array.isArray(st.ownedAssets)) st.ownedAssets = [];
    if (!Array.isArray(st.lifestyleHistory)) st.lifestyleHistory = [];
    if (!Array.isArray(st.recentSceneIds)) st.recentSceneIds = [];
    st.billDebt = Math.max(0, Number(st.billDebt) || 0);
    st.billsPaid = Math.max(0, Number(st.billsPaid) || 0);
    if (st.pendingBill && !(Number(st.pendingBill.amount) > 0)) st.pendingBill = null;
    st.clubReputation ||= 60;
    if (st.activeMatch) {
      const scenes = Array.isArray(st.activeMatch.scenes) ? st.activeMatch.scenes : [];
      const sceneIndex = Number(st.activeMatch.sceneIndex);
      const scene = Number.isInteger(sceneIndex) ? scenes[sceneIndex] : null;
      if (!scene || !Array.isArray(scene.choices) || !scene.choices.length || !st.activeMatch.effects) {
        st.activeMatch = null;
        st.feedback = 'Sesi laga tersimpan tidak lengkap. Progres karier sudah dipulihkan; kamu bisa lanjut ke pekan berikutnya.';
      }
    }
    if (st.pendingEvent && (!Array.isArray(st.pendingEvent.choices) || !st.pendingEvent.choices.length)) {
      st.pendingEvent = null;
      st.feedback = 'Pilihan peristiwa yang tersimpan tidak lengkap. Karier sudah dipulihkan dan bisa dilanjutkan.';
    }
    if (!Object.keys(st.skills || {}).length) st.skills = { ...BASE_SKILLS[st.position] };
    const savedClub = market.find(club => club.id === st.clubId);
    const leagueId = savedClub?.leagueId || st.leagueId || 'IDN';
    const tier = Number(savedClub?.tier || st.tier || ORIGINS[st.origin].tier);
    const current = savedClub || market.find(club => club.leagueId === leagueId && club.tier === tier) || market[0];
    if (current) {
      st.clubId = current.id;
      st.clubName = current.name;
      st.leagueId = current.leagueId;
      st.leagueName = current.leagueName || current.leagueId;
      st.tier = current.tier;
      st.clubReputation = current.reputation;
      st.leagueTeams = market.filter(club => club.leagueId === current.leagueId && club.tier === current.tier)
        .map(team => ({ id: team.id, name: team.name, reputation: team.reputation }));
    }
    if (!Number(st.goldenBootTarget)) st.goldenBootTarget = this.createGoldenBootTarget(st);
    st.slotId = 'ACTIVE_BE_A_STAR_V1';
    return st;
  }

  static create(name, originKey, position, club = {}, leagueTeams = []) {
    const origin = ORIGINS[originKey] || ORIGINS.ZERO;
    const validOrigin = ORIGINS[originKey] ? originKey : 'ZERO';
    const role = POSITIONS[position] ? position : 'F';
    const season = '2026/2027';
    const leagueId = club.leagueId || club.league || 'IDN';
    const initial = {
      slotId: 'ACTIVE_BE_A_STAR_V1', mode: 'BE_A_STAR', playerName: String(name || 'Pemain Baru').trim(),
      age: 17, origin: validOrigin, originName: origin.name, position: role,
      clubId: club.id || '', clubName: club.name || 'Klub database', leagueId, leagueName: club.leagueName || leagueId,
      tier: Number(club.tier) || origin.tier, clubReputation: Number(club.reputation) || 60,
      leagueTeams: leagueTeams.map(team => ({ id: team.id, name: team.name, reputation: team.reputation })),
      season, seasonNumber: 2026,
      cash: origin.cash, energy: 100, pressure: origin.pressure, mediaExposure: 0,
      charisma: 10, charityTotal: 0, ownedAssets: [], lifestyleHistory: [],
      skills: { ...BASE_SKILLS[role] }, skillPoints: 5,
      playedThisSeason: 0, careerMatches: 0, sponsorLevel: 0, sponsor: null, sponsorOffer: null,
      stats: this.emptyStats(), careerStats: this.emptyStats(), matchHistory: [], awardHistory: [],
      missionHistory: [], challengeCount: 0, missions: [], metrics: {},
      lastTrainingAt: 0, lastMediaAt: 0, lastWorkAt: 0, lastRestAt: 0,
      careerWins: 0, seasonWins: 0, seasonRatingTotal: 0,
      seasonSummary: null, retired: false, activeMatch: null, pendingEvent: null,
      pendingBill: null, billDebt: 0, billsPaid: 0,
      transferOffers: [], transferHistory: [], lastEventIds: [],
      recentSceneIds: [],
      feedback: `Kontrak pertamamu bersama ${club.name || 'klub baru'} dimulai. Pelatih menunggu kesan pertamamu.`
    };
    initial.missions = [];
    initial.missions.push(this.newMission(initial, 'POSITION'));
    initial.missions.push(this.newMission(initial, 'CAREER'));
    initial.missions.push(this.newMission(initial, 'WILD'));
    initial.goldenBootTarget = this.createGoldenBootTarget(initial);
    return initial;
  }

  static emptyStats() {
    return { matches: 0, goals: 0, assists: 0, saves: 0, cleanSheets: 0, tackles: 0, headers: 0, contributions: 0, wins: 0, ratingTotal: 0 };
  }

  static seasonAverage(st) { return st.stats.matches ? st.stats.ratingTotal / st.stats.matches : 0; }

  static createGoldenBootTarget(st) {
    const tier = Number(st?.tier) || 2;
    const leagueId = String(st?.leagueId || 'IDN').toUpperCase();
    const reputation = Number(st?.clubReputation) || 60;
    const reputationBonus = clamp(Math.round((reputation - 60) / 18), -2, 2);
    const [low, high] = tier === 2 ? [12, 15] : leagueId === 'IDN' ? [15, 18] : [17, 20];
    return Math.max(10, randomInt(low, high) + reputationBonus);
  }

  static goldenBootTarget(st) {
    if (!Number(st?.goldenBootTarget)) st.goldenBootTarget = this.createGoldenBootTarget(st);
    return Number(st.goldenBootTarget);
  }

  static overall(st) {
    const weights = {
      GK: { keeping: 4, control: 1, passing: 1, balance: 1, pace: 1, strength: 1, vision: 1 },
      CB: { tackling: 3, heading: 2, strength: 2, balance: 1, pace: 1, passing: 1 },
      FB: { pace: 2, tackling: 2, passing: 2, control: 1, balance: 1, strength: 1, vision: 1 },
      M: { control: 2, passing: 2, vision: 2, balance: 1, pace: 1, finishing: 1, tackling: 1 },
      F: { finishing: 3, pace: 2, control: 2, heading: 1, balance: 1, strength: 1, vision: 1 }
    }[st.position];
    let score = 0, total = 0;
    Object.entries(weights).forEach(([key, weight]) => { score += (st.skills[key] || 0) * weight; total += weight; });
    return Math.round(score / total);
  }

  static newMission(st, lane) {
    const positionPool = POSITION_MISSIONS[st.position] || POSITION_MISSIONS.F;
    const careerPool = [
      ...CAREER_MISSIONS.filter(m => m.id !== 'career_work' || (st.origin === 'ZERO' && st.tier === 2)),
      ...(ORIGIN_MISSIONS[st.origin] || [])
    ];
    const pool = lane === 'POSITION' ? positionPool
      : lane === 'CAREER' ? careerPool
        : [...positionPool, ...careerPool];
    const recent = new Set((st.missionHistory || []).slice(-5));
    const active = new Set((st.missions || []).map(m => m.id));
    const available = pool.filter(m => !recent.has(m.id) && !active.has(m.id));
    const chosen = (available.length ? available : pool)[randomInt(0, (available.length ? available : pool).length - 1)];
    const scale = st.playedThisSeason > 8 ? 1.35 : 1;
    return { ...chosen, lane, target: Math.max(1, Math.ceil(chosen.target * scale)), progress: 0, reward: { points: 1, cash: randomInt(70, 150), media: randomInt(3, 7) } };
  }

  static progressMissions(st, metrics = {}) {
    const completed = [];
    const previous = st.missions || [];
    const next = [];
    previous.forEach((mission, index) => {
      st.missions = [...next, ...previous.slice(index + 1)];
      const increase = Number(metrics[mission.metric]) || 0;
      const progress = Math.min(mission.target, mission.progress + increase);
      if (progress < mission.target) {
        next.push({ ...mission, progress });
        return;
      }
      st.skillPoints += mission.reward.points;
      st.cash += mission.reward.cash;
      st.mediaExposure = clamp(st.mediaExposure + mission.reward.media, 0, 100);
      st.challengeCount++;
      st.missionHistory.push(mission.id);
      completed.push(mission.title);
      next.push(this.newMission(st, mission.lane));
    });
    st.missions = next;
    this.updateSponsorOffer(st);
    return completed;
  }

  static updateSponsorOffer(st) {
    if (st.sponsorOffer || st.sponsorLevel >= SPONSORS.length) return;
    const offer = SPONSORS[st.sponsorLevel];
    if (st.mediaExposure + (st.charisma || 0) * 0.2 >= offer.threshold) st.sponsorOffer = { ...offer };
  }

  static allocateSkill(st, key) {
    if (!Object.hasOwn(st.skills, key)) return { ok: false, text: 'Skill tidak ditemukan.' };
    if (st.skillPoints <= 0) return { ok: false, text: 'Poin skill belum cukup. Selesaikan tantangan atau pertandingan.' };
    if (st.skills[key] >= 99) return { ok: false, text: 'Skill ini sudah mencapai batas 99.' };
    st.skills[key]++;
    st.skillPoints--;
    st.feedback = `${ATTRS[key]} naik menjadi ${st.skills[key]}.`;
    return { ok: true, text: st.feedback };
  }

  static train(st, program = 'technical') {
    if (st.retired) return { ok: false, text: 'Karier sudah pensiun.' };
    if (st.lastTrainingAt === st.playedThisSeason + 1) return { ok: false, text: 'Sesi latihan minggu ini sudah selesai.' };
    const programs = {
      technical: { name: 'Latihan teknik', detail: 'sentuhan dan kontrol bola', energy: 14, points: 1, media: 1 },
      physical: { name: 'Latihan fisik', detail: 'kekuatan dan daya tahan', energy: 24, points: 2, pressure: 2 },
      tactical: { name: 'Analisis taktik', detail: 'membaca permainan dan posisi', energy: 8, points: 1, pressure: -4 }
    };
    const plan = programs[program] || programs.technical;
    if (st.energy < plan.energy) return { ok: false, text: 'Energi tidak cukup untuk program itu. Pilih pemulihan atau sesi yang lebih ringan.' };
    st.lastTrainingAt = st.playedThisSeason + 1;
    st.energy -= plan.energy;
    st.skillPoints += plan.points;
    st.pressure = clamp(st.pressure + (plan.pressure || 0), 0, 100);
    st.mediaExposure = clamp(st.mediaExposure + (plan.media || 0), 0, 100);
    const completed = this.progressMissions(st, { training: 1 });
    st.feedback = `${plan.name} selesai: ${plan.detail}. Energi -${plan.energy}, poin skill +${plan.points}.${completed.length ? ` Tantangan selesai: ${completed.join(', ')}.` : ''}`;
    return { ok: true, text: st.feedback };
  }

  static work(st) {
    if (st.origin !== 'ZERO' || st.tier !== 2) return { ok: false, text: 'Kerja sampingan hanya tersedia saat kamu berjuang dari nol di kasta kedua.' };
    if (st.lastWorkAt === st.playedThisSeason + 1) return { ok: false, text: 'Kamu sudah mengambil giliran kerja minggu ini.' };
    if (st.energy < 18) return { ok: false, text: 'Energi tidak cukup untuk mengambil giliran kerja.' };
    st.lastWorkAt = st.playedThisSeason + 1;
    st.energy -= 18;
    st.cash += 125;
    const completed = this.progressMissions(st, { work: 1 });
    st.feedback = `Upah €125 masuk. Energi berkurang 18. ${completed.length ? `Tantangan selesai: ${completed.join(', ')}.` : ''}`;
    return { ok: true, text: st.feedback };
  }

  static monthlyBillItems(st) {
    const assets = new Set(st.ownedAssets || []);
    const items = [
      { label: assets.has('house') ? 'Perawatan rumah' : assets.has('apartment') ? 'Iuran apartemen' : 'Sewa tempat tinggal', amount: assets.has('house') ? 35 : assets.has('apartment') ? 55 : 115 },
      { label: 'Makan dan kebutuhan harian', amount: 60 },
      { label: 'Listrik, air, dan internet', amount: 25 }
    ];
    if (assets.has('phone')) items.push({ label: 'Paket ponsel', amount: 15 });
    if (assets.has('motorcycle')) items.push({ label: 'Bensin dan servis motor', amount: 25 });
    if (assets.has('family-car')) items.push({ label: 'Bensin dan servis mobil', amount: 45 });
    if (assets.has('sports-car')) items.push({ label: 'Perawatan mobil sport', amount: 80 });
    if (assets.has('training-studio')) items.push({ label: 'Perawatan studio latihan', amount: 30 });
    return items;
  }

  static createMonthlyBill(st) {
    const items = this.monthlyBillItems(st);
    return {
      cycle: Math.ceil((Number(st.careerMatches) || 0) / 3),
      amount: items.reduce((sum, item) => sum + item.amount, 0),
      items,
      dueAfterMatch: Number(st.careerMatches) || 0
    };
  }

  static payBill(st) {
    const bill = st.pendingBill;
    if (!bill) return { ok: false, text: 'Tidak ada tagihan yang sedang jatuh tempo.' };
    if ((Number(st.cash) || 0) < bill.amount) return { ok: false, text: `Saldo belum cukup. Tagihan €${bill.amount.toLocaleString('id-ID')} masih menunggu.` };
    st.cash -= bill.amount;
    st.billsPaid = (Number(st.billsPaid) || 0) + bill.amount;
    st.pendingBill = null;
    st.feedback = `Tagihan bulan ${bill.cycle} sebesar €${bill.amount.toLocaleString('id-ID')} sudah dibayar.`;
    return { ok: true, text: st.feedback };
  }

  static extendBill(st) {
    const bill = st.pendingBill;
    if (!bill) return { ok: false, text: 'Tidak ada tagihan yang bisa ditunda.' };
    const lateFee = Math.ceil(bill.amount * 0.1);
    st.billDebt = (Number(st.billDebt) || 0) + bill.amount + lateFee;
    st.pendingBill = null;
    st.pressure = clamp((Number(st.pressure) || 0) + 8, 0, 100);
    st.feedback = `Tagihan ditunda. Tunggakan bertambah €${(bill.amount + lateFee).toLocaleString('id-ID')} termasuk denda 10%. Bayar saat saldo memungkinkan.`;
    return { ok: true, text: st.feedback };
  }

  static payBillDebt(st) {
    const debt = Math.max(0, Number(st.billDebt) || 0);
    if (!debt) return { ok: false, text: 'Tidak ada tunggakan tagihan.' };
    const payment = Math.min(Math.max(0, Number(st.cash) || 0), debt);
    if (!payment) return { ok: false, text: 'Saldo belum cukup untuk membayar tunggakan.' };
    st.cash -= payment;
    st.billDebt = debt - payment;
    st.billsPaid = (Number(st.billsPaid) || 0) + payment;
    st.feedback = st.billDebt
      ? `Tunggakan dibayar €${payment.toLocaleString('id-ID')}. Sisa €${st.billDebt.toLocaleString('id-ID')}.`
      : `Semua tunggakan tagihan sudah lunas (€${payment.toLocaleString('id-ID')}).`;
    return { ok: true, text: st.feedback };
  }

  static rest(st, method = 'full') {
    if (st.lastRestAt === st.playedThisSeason + 1 && st.energy >= 20) return { ok: false, text: 'Kamu sudah beristirahat minggu ini.' };
    const plans = {
      full: { name: 'Istirahat penuh', recovery: 34, pressure: -2, cost: 0 },
      physio: { name: 'Fisioterapi', recovery: 55, pressure: -3, cost: 150 },
      walk: { name: 'Jalan santai', recovery: 22, pressure: -8, cost: 0, media: 1 }
    };
    const plan = plans[method] || plans.full;
    if (st.cash < plan.cost) return { ok: false, text: 'Uang belum cukup untuk biaya fisioterapi.' };
    st.lastRestAt = st.playedThisSeason + 1;
    const before = st.energy;
    st.cash -= plan.cost;
    st.energy = clamp(st.energy + plan.recovery, 0, 100);
    st.pressure = clamp(st.pressure + plan.pressure, 0, 100);
    st.mediaExposure = clamp(st.mediaExposure + (plan.media || 0), 0, 100);
    st.feedback = `${plan.name}: energi ${before} → ${st.energy}, tekanan ${plan.pressure}.`;
    return { ok: true, text: st.feedback };
  }

  static media(st, choice) {
    if (st.lastMediaAt === st.playedThisSeason + 1) return { ok: false, text: 'Agenda media minggu ini sudah kamu jalani.' };
    st.lastMediaAt = st.playedThisSeason + 1;
    const options = {
      humble: { text: 'Kamu mengapresiasi rekan dan staf.', exposure: 5, pressure: -8 },
      bold: { text: 'Kamu memasang target tinggi di depan media.', exposure: 10, pressure: 7 },
      team: { text: 'Kamu mengalihkan sorotan ke target tim.', exposure: 7, pressure: -3 }
    };
    const picked = options[choice] || options.team;
    st.mediaExposure = clamp(st.mediaExposure + picked.exposure, 0, 100);
    st.pressure = clamp(st.pressure + picked.pressure, 0, 100);
    const completed = this.progressMissions(st, { media: 1 });
    st.feedback = `${picked.text} Eksposur +${picked.exposure}, tekanan ${picked.pressure > 0 ? '+' : ''}${picked.pressure}. ${completed.length ? `Tantangan selesai: ${completed.join(', ')}.` : ''}`;
    this.updateSponsorOffer(st);
    return { ok: true, text: st.feedback };
  }

  static signSponsor(st) {
    if (!st.sponsorOffer) return { ok: false, text: 'Belum ada tawaran sponsor.' };
    st.sponsor = { ...st.sponsorOffer };
    st.sponsorLevel++;
    st.cash += st.sponsor.signing;
    st.sponsorOffer = null;
    const completed = this.progressMissions(st, { sponsor: 1 });
    st.feedback = `${st.sponsor.name} resmi menjadi sponsor. Bonus tanda tangan €${st.sponsor.signing}. ${completed.length ? `Tantangan selesai: ${completed.join(', ')}.` : ''}`;
    return { ok: true, text: st.feedback };
  }

  static buildMatchScenes(st) {
    const pool = [...(MATCH_SCENARIOS[st.position] || MATCH_SCENARIOS.F)];
    const recent = Array.isArray(st.recentSceneIds) ? st.recentSceneIds : [];
    let available = pool.filter(scene => !recent.slice(-9).includes(scene.id));
    if (available.length < 3) available = pool.filter(scene => !recent.slice(-3).includes(scene.id));
    if (available.length < 3) available = pool;
    for (let i = available.length - 1; i > 0; i--) {
      const j = randomInt(0, i);
      [available[i], available[j]] = [available[j], available[i]];
    }
    const selected = available.slice(0, 3);
    st.recentSceneIds = [...recent, ...selected.map(scene => scene.id)].slice(-12);
    return selected;
  }

  static beginMatch(st) {
    if (st.retired) return { ok: false, text: 'Karier sudah pensiun.' };
    if (st.activeMatch) return { ok: false, text: 'Pertandinganmu masih berjalan.' };
    if (st.pendingEvent) return { ok: false, text: 'Selesaikan keputusan karier yang sedang menunggu dulu.' };
    if (st.transferOffers?.length) return { ok: false, text: 'Tentukan dulu apakah kamu menerima atau menolak tawaran transfer.' };
    if (st.pendingBill) return { ok: false, text: 'Bayar tagihan atau ajukan tenggang sebelum laga berikutnya.' };
    if (st.energy < 20) return { ok: false, text: 'Energi kurang dari 20. Pilih pemulihan atau keputusan lain dulu.' };
    const fixture = this.opponentFor(st, st.playedThisSeason + 1);
    st.activeMatch = {
      week: st.playedThisSeason + 1, opponent: fixture.name, opponentReputation: fixture.reputation,
      scenes: this.buildMatchScenes(st), sceneIndex: 0, notes: [],
      effects: { rating: 0, winChance: 0, goalChance: 0, assistChance: 0, saves: 0, tackles: 0, headers: 0, cleanChance: 0, contributions: 0, energyCost: 0, pressure: 0, media: 0, opponentReputation: fixture.reputation }
    };
    st.feedback = `Kick-off melawan ${st.activeMatch.opponent}. Pilihanmu di tiga momen penting akan mengubah jalannya laga.`;
    return { ok: true, scene: st.activeMatch.scenes[0] };
  }

  static matchChoiceEffect(position, style) {
    const base = {
      safe: { rating: 0.18, winChance: 0.015, contributions: 1, energyCost: 1, pressure: -1 },
      brave: { rating: 0.08, winChance: 0.055, goalChance: 0.045, energyCost: 5, pressure: 2, media: 1 },
      team: { rating: 0.15, winChance: 0.04, assistChance: 0.055, contributions: 2, energyCost: 3, pressure: -2, media: 2 }
    }[style] || {};
    const role = {
      GK: { safe: { saves: 1, cleanChance: 0.035 }, brave: { saves: 1, cleanChance: 0.025 }, team: { winChance: 0.015, assistChance: 0.025 } },
      CB: { safe: { cleanChance: 0.03 }, brave: { tackles: 1, headers: 1 }, team: { headers: 1, cleanChance: 0.02 } },
      FB: { safe: { tackles: 1, cleanChance: 0.02 }, brave: { assistChance: 0.04, tackles: 1 }, team: { assistChance: 0.04, tackles: 1 } },
      M: { safe: { contributions: 1 }, brave: { goalChance: 0.035 }, team: { assistChance: 0.045, contributions: 1 } },
      F: { safe: { goalChance: 0.035 }, brave: { goalChance: 0.075 }, team: { assistChance: 0.06 } }
    }[position]?.[style] || {};
    return Object.entries({ ...base, ...role }).reduce((sum, [key, value]) => {
      sum[key] = (base[key] || 0) + (role[key] || 0);
      return sum;
    }, {});
  }

  static chooseMatchOption(st, choiceIndex) {
    const active = st.activeMatch;
    const scene = active?.scenes?.[active.sceneIndex];
    const choice = scene?.choices?.[Number(choiceIndex)];
    if (!choice) return { ok: false, text: 'Pilihan pertandingan tidak ditemukan.' };
    const effect = this.matchChoiceEffect(st.position, choice[0]);
    Object.entries(effect).forEach(([key, value]) => { active.effects[key] = (active.effects[key] || 0) + value; });
    active.notes.push(choice[1]);
    active.sceneIndex++;
    if (active.sceneIndex < active.scenes.length) {
      const nextScene = active.scenes[active.sceneIndex];
      st.feedback = `${choice[1]} — momen berikutnya: ${nextScene.title}.`;
      return { ok: true, scene: nextScene };
    }
    const opponent = active.opponent;
    const effects = active.effects;
    const decisions = [...active.notes];
    st.activeMatch = null;
    return this.performMatch(st, effects, opponent, decisions);
  }

  static createCareerEvent(st) {
    const recent = new Set(st.lastEventIds || []);
    const available = CAREER_EVENTS.filter(event => !recent.has(event.id));
    const pool = available.length ? available : CAREER_EVENTS;
    const event = pool[randomInt(0, pool.length - 1)];
    st.lastEventIds = [...(st.lastEventIds || []), event.id].slice(-3);
    return { id: event.id, title: event.title, story: event.story, choices: event.choices };
  }

  static resolveCareerEvent(st, choiceIndex) {
    const event = st.pendingEvent;
    const choice = event?.choices?.[Number(choiceIndex)];
    if (!choice) return { ok: false, text: 'Pilihan cerita tidak ditemukan.' };
    const changes = [];
    const labels = { cash: 'uang', energy: 'energi', pressure: 'tekanan', mediaExposure: 'eksposur', skillPoints: 'poin skill' };
    Object.entries(choice.effects || {}).forEach(([key, value]) => {
      if (!(key in st)) return;
      const max = key === 'pressure' || key === 'mediaExposure' || key === 'energy' ? 100 : Infinity;
      st[key] = clamp(st[key] + value, 0, max);
      if (value) changes.push(`${labels[key] || key} ${value > 0 ? '+' : ''}${value}`);
    });
    st.pendingEvent = null;
    const completed = this.progressMissions(st, { events: 1 });
    this.updateSponsorOffer(st);
    st.feedback = `${choice.title}. ${choice.detail}${changes.length ? ` (${changes.join(', ')}).` : '.'}${completed.length ? ` Tantangan selesai: ${completed.join(', ')}.` : ''}`;
    return { ok: true, text: st.feedback };
  }

  static buildTransferOffers(st, market = []) {
    const form = Number(st.seasonSummary?.averageRating) || 6.1;
    const awards = st.seasonSummary?.awards?.length || 0;
    const ceiling = clamp(this.overall(st) + 8 + (form - 6.2) * 6 + (st.mediaExposure || 0) / 14 + awards * 2 + (st.seasonSummary?.promotionQualified ? 6 : 0) + (st.charisma || 0) * 0.08, 56, 100);
    let eligible = market.filter(club => club.id !== st.clubId && club.name !== st.clubName && Number(club.tier) <= Number(st.tier) && Number(club.reputation) <= ceiling);
    if (!eligible.length) eligible = market.filter(club => club.id !== st.clubId && Number(club.tier) <= Number(st.tier) && Number(club.reputation) <= ceiling + 8);
    if (!eligible.length) {
      const fallback = market.filter(club => club.id !== st.clubId && Number(club.tier) <= Number(st.tier));
      const nearest = fallback.sort((a, b) => Math.abs(a.reputation - ceiling) - Math.abs(b.reputation - ceiling))[0];
      if (nearest) eligible = [nearest];
    }
    eligible = eligible.sort((a, b) => b.reputation - a.reputation);
    if (!eligible.length) return [];
    const buckets = [
      eligible.slice(0, Math.max(1, Math.ceil(eligible.length * 0.3))),
      eligible.slice(Math.floor(eligible.length * 0.3), Math.max(1, Math.ceil(eligible.length * 0.72))),
      eligible.slice(Math.floor(eligible.length * 0.65))
    ];
    const chosen = [];
    for (const bucket of buckets) {
      const available = (bucket.length ? bucket : eligible).filter(club => !chosen.some(pick => pick.id === club.id));
      if (!available.length) continue;
      chosen.push(available[randomInt(0, Math.min(available.length - 1, 4))]);
    }
    const ovr = this.overall(st);
    const offers = chosen.map(club => {
      const interest = Math.round(clamp(45 + (ovr - ((club.reputation || 60) - 12)) * 2.2 + (form - 6.5) * 6 + (st.mediaExposure || 0) / 10 + (st.charisma || 0) * 0.12, 12, 96));
      return { ...club, interest, offerId: `${club.id}_${st.seasonNumber}_${randomInt(100, 999)}`, salary: Math.round((club.reputation || 60) * 22 + (ovr * 18)) };
    }).filter(offer => Math.random() * 100 <= offer.interest);
    if (!offers.length && chosen.length) {
      const club = chosen[chosen.length - 1];
      offers.push({ ...club, interest: 100, offerId: `${club.id}_${st.seasonNumber}_${randomInt(100, 999)}`, salary: Math.round((club.reputation || 60) * 22 + (ovr * 18)) });
    }
    return offers;
  }

  static acceptTransfer(st, offerId, market = []) {
    const offer = (st.transferOffers || []).find(item => item.offerId === offerId);
    if (!offer) return { ok: false, text: 'Tawaran transfer sudah tidak tersedia.' };
    st.transferHistory.push({ from: st.clubName, to: offer.name, season: st.season, league: offer.leagueName || offer.leagueId });
    st.clubId = offer.id;
    st.clubName = offer.name;
    st.leagueId = offer.leagueId || offer.league;
    st.leagueName = offer.leagueName || st.leagueId;
    st.clubReputation = offer.reputation || 60;
    st.tier = offer.tier || 1;
    st.goldenBootTarget = this.createGoldenBootTarget(st);
    st.cash += offer.signingBonus || 250;
    st.weeklySalary = offer.salary || 0;
    st.leagueTeams = market.filter(club => club.leagueId === st.leagueId && club.tier === st.tier)
      .map(team => ({ id: team.id, name: team.name, reputation: team.reputation }));
    st.transferOffers = [];
    st.feedback = `Resmi bergabung dengan ${st.clubName}. Pindah ke ${st.leagueName}; kontrak baru dan persaingan baru dimulai.`;
    return { ok: true, text: st.feedback };
  }

  static performMatch(st, effects = {}, fixtureOpponent = null, decisions = []) {
    if (st.retired) return { ok: false, text: 'Karier sudah pensiun.' };
    if (st.energy < 20) return { ok: false, text: 'Energi kurang dari 20. Istirahat dulu.' };
    const travelCost = st.origin === 'ZERO' && st.tier === 2 ? Math.min(55, Math.max(0, Number(st.cash) || 0)) : 0;
    st.cash = Math.max(0, (Number(st.cash) || 0) - travelCost);
    const gameNo = st.playedThisSeason + 1;
    const overall = this.overall(st);
    const energyPenalty = (100 - st.energy) * 0.012;
    const pressurePenalty = st.origin === 'LEGACY' ? st.pressure * 0.012 : st.pressure * 0.003;
    const rating = Math.round(clamp(6.3 + (overall - 58) * 0.045 + Math.random() * 1.55 - energyPenalty - pressurePenalty + (effects.rating || 0), 4.7, 9.8) * 10) / 10;
    const opponentEdge = ((st.clubReputation || 60) - (effects.opponentReputation || st.clubReputation || 60)) * 0.003;
    const winChance = clamp(0.40 + (overall - 58) * 0.009 + (st.tier === 1 ? 0.06 : 0) - st.pressure * 0.0015 + (effects.winChance || 0) + opponentEdge, 0.12, 0.82);
    const win = Math.random() < winChance;
    const draw = !win && Math.random() < 0.32;
    const opponent = fixtureOpponent || this.opponentName(st, gameNo);
    const goals = st.position === 'F'
      ? (Math.random() < clamp(0.12 + (rating - 6) * 0.075 + ((st.skills.finishing || 55) - 55) * 0.0035 + (effects.goalChance || 0), 0.08, 0.72) ? randomInt(1, 2) : 0)
      : st.position === 'M' ? (Math.random() < clamp((rating - 5.5) * 0.045 + (effects.goalChance || 0), 0.02, 0.55) ? 1 : 0)
        : (Math.random() < clamp((rating - 6.2) * 0.018 + (effects.goalChance || 0), 0.01, 0.4) ? 1 : 0);
    const assists = st.position === 'M' || st.position === 'FB' ? (Math.random() < clamp((rating - 5.2) * 0.12 + (effects.assistChance || 0), 0.02, 0.7) ? 1 : 0)
      : (st.position === 'F' && Math.random() < clamp(0.16 + (effects.assistChance || 0), 0.05, 0.7) ? 1 : 0);
    const tackles = (['CB', 'FB'].includes(st.position) ? randomInt(1, 4) : st.position === 'M' ? randomInt(0, 2) : 0) + (effects.tackles || 0);
    const headers = (st.position === 'CB' ? randomInt(0, 2) : st.position === 'F' ? randomInt(0, 1) : 0) + (effects.headers || 0);
    const saves = (st.position === 'GK' ? randomInt(2, 5) + (st.skills.keeping > 70 ? 1 : 0) : 0) + (effects.saves || 0);
    const cleanSheet = st.position === 'GK' || st.position === 'CB' || st.position === 'FB'
      ? (win || draw) && Math.random() < clamp(0.32 + (st.skills.tackling + st.skills.keeping) / 400 + (effects.cleanChance || 0), 0.08, 0.85) ? 1 : 0
      : 0;
    const contributions = (st.position === 'GK' ? saves + cleanSheet * 4
      : st.position === 'CB' ? tackles + headers + cleanSheet * 4
        : st.position === 'FB' ? tackles + assists * 2 + cleanSheet * 3
          : st.position === 'M' ? goals + assists * 2 + randomInt(1, 3)
            : goals * 2 + assists) + (effects.contributions || 0);
    const matchStats = { goals, assists, saves, cleanSheets: cleanSheet, tackles, headers, contributions, wins: win ? 1 : 0, matches: 1, greatRatings: rating >= 7.5 ? 1 : 0 };
    const earned = st.weeklySalary || (st.origin === 'ZERO' && st.tier === 2 ? 0 : st.tier === 1 ? 180 : 75);
    const sponsorPay = st.sponsor?.bonus || 0;
    st.cash += earned + sponsorPay;
    st.energy = clamp(st.energy - 18 - (effects.energyCost || 0), 0, 100);
    st.pressure = clamp(st.pressure + (rating >= 7.4 ? -8 : st.origin === 'LEGACY' ? 6 : 1) + (effects.pressure || 0), 0, 100);
    const exposureGain = (rating >= 7.4 ? 5 : 2) + goals * 4 + assists * 2 + cleanSheet * 2 + (effects.media || 0);
    st.mediaExposure = clamp(st.mediaExposure + exposureGain, 0, 100);
    Object.keys(matchStats).forEach(key => {
      if (key in st.stats) st.stats[key] += matchStats[key];
      if (key in st.careerStats) st.careerStats[key] += matchStats[key];
    });
    st.stats.ratingTotal += rating;
    st.careerStats.ratingTotal += rating;
    st.seasonRatingTotal += rating;
    st.seasonWins += win ? 1 : 0;
    st.careerWins += win ? 1 : 0;
    st.skillPoints += rating >= 7.5 ? 2 : 1;
    st.playedThisSeason++;
    st.careerMatches++;
    if (st.origin === 'ZERO' && st.careerMatches % 3 === 0) st.pendingBill = this.createMonthlyBill(st);
    st.matchHistory.unshift({
      season: st.season, week: gameNo, opponent, score: win ? `${randomInt(2, 3)}-${randomInt(0, 1)}` : draw ? '1-1' : `${randomInt(0, 1)}-${randomInt(1, 3)}`,
      result: win ? 'W' : draw ? 'D' : 'L', rating, goals, assists, saves, cleanSheet: !!cleanSheet,
      tackles, contributions, earnings: earned + sponsorPay, decisions: [...decisions]
    });
    st.matchHistory = st.matchHistory.slice(0, 30);
    const completed = this.progressMissions(st, matchStats);
    this.updateSponsorOffer(st);
    if (st.careerMatches % 2 === 0) st.pendingEvent = this.createCareerEvent(st);
    const title = goals ? `${goals} gol` : assists ? 'assist penting'
      : st.position === 'GK' ? `${saves} penyelamatan`
        : st.position === 'CB' ? `${tackles} tekel dan ${headers} duel udara`
          : st.position === 'FB' ? `${tackles} tekel di sisi lapangan`
            : st.position === 'M' ? `${contributions} aksi progresif di lini tengah`
              : 'pergerakan berbahaya di kotak penalti';
    const reaction = win
      ? ['Tim memanfaatkan momentummu untuk mengunci tiga poin.', 'Kerja kerasmu ikut mengubah laga menjadi kemenangan.', 'Suporter pulang dengan alasan untuk merayakan.'][randomInt(0, 2)]
      : draw
        ? ['Satu poin didapat setelah laga berlangsung ketat.', 'Tim menjaga hasil imbang sampai peluit akhir.', 'Laga seimbang; kontribusimu menjaga tim tetap dalam permainan.'][randomInt(0, 2)]
        : ['Hasilnya belum berpihak, tapi pelatih mencatat kontribusimu.', 'Laga sulit jadi bahan evaluasi untuk pekan depan.', 'Kekalahan ini menambah tekanan, kesempatan membalas masih terbuka.'][randomInt(0, 2)];
    st.feedback = `${win ? 'Menang' : draw ? 'Seri' : 'Kalah'} melawan ${opponent}. Rating ${rating}; ${title}. ${reaction} ${earned + sponsorPay ? `Pendapatan €${earned + sponsorPay}. ` : ''}${completed.length ? `Tantangan selesai: ${completed.join(', ')}.` : ''}`;
    if (st.pendingBill) st.feedback += ` Tagihan hidup €${st.pendingBill.amount.toLocaleString('id-ID')} jatuh tempo sebelum laga berikutnya.`;
    let seasonSummary = null;
    if (st.playedThisSeason >= this.MATCHES_PER_SEASON) seasonSummary = this.finishSeason(st);
    return { ok: true, match: st.matchHistory[0], seasonSummary };
  }

  static opponentFor(st, matchday) {
    const pool = (st.leagueTeams || []).filter(team => team.name !== st.clubName);
    if (pool.length) return pool[(matchday - 1) % pool.length];
    return { name: 'Lawan Liga', reputation: 60 };
  }

  static opponentName(st, matchday) {
    return this.opponentFor(st, matchday).name;
  }

  static evaluateAwards(st) {
    const stats = st.stats;
    const avgRating = this.seasonAverage(st);
    const awards = [];
    const contribution = stats.contributions;
    if (st.position === 'GK' && stats.cleanSheets >= 5 && stats.saves >= 34) awards.push('Golden Glove');
    if (st.position === 'CB' && stats.cleanSheets >= 5 && stats.tackles >= 20) awards.push('Defender of the Season');
    if (st.position === 'FB' && stats.assists >= 4 && stats.tackles >= 16) awards.push('Full-back of the Season');
    if (st.position === 'M' && stats.assists >= 5 && contribution >= 14) awards.push('Midfielder of the Season');
    const goldenBootTarget = this.goldenBootTarget(st);
    if (st.position === 'F' && stats.goals >= goldenBootTarget) awards.push('Golden Boot (Top Skor Liga)');
    const ballonDorThreshold = {
      GK: stats.cleanSheets >= 6 && stats.saves >= 45,
      CB: stats.cleanSheets >= 6 && stats.tackles >= 24,
      FB: stats.assists >= 5 && stats.cleanSheets >= 4,
      M: stats.assists >= 6 && contribution >= 16,
      F: stats.goals >= goldenBootTarget + 4
    }[st.position];
    const eliteEuropeanLeague = st.tier === 1 && String(st.leagueId || '').toUpperCase() !== 'IDN';
    if (eliteEuropeanLeague && ballonDorThreshold && avgRating >= 7.25) awards.push("Ballon d'Or");
    if (st.age <= 21 && avgRating >= 7.25 && (contribution >= 10 || stats.cleanSheets >= 5)) awards.push('Golden Boy');
    return awards;
  }

  static finishSeason(st) {
    const oldSeason = st.season;
    const avgRating = Math.round(this.seasonAverage(st) * 100) / 100;
    const awards = this.evaluateAwards(st);
    const promotionQualified = st.tier === 2 && st.seasonWins >= 7 && avgRating >= 6.7 && st.stats.contributions >= 12;
    const summary = {
      season: oldSeason, age: st.age, averageRating: avgRating, wins: st.seasonWins,
      appearances: st.stats.matches, goals: st.stats.goals, assists: st.stats.assists,
      saves: st.stats.saves, cleanSheets: st.stats.cleanSheets, contributions: st.stats.contributions,
      awards: [...awards], promoted: false, promotionQualified
    };
    st.awardHistory.push(...awards.map(name => ({ name, season: oldSeason, position: st.position })));
    st.seasonNumber++;
    st.season = `${st.seasonNumber}/${st.seasonNumber + 1}`;
    st.age++;
    st.seasonSummary = summary;
    st.stats = this.emptyStats();
    st.goldenBootTarget = this.createGoldenBootTarget(st);
    st.playedThisSeason = 0;
    st.seasonWins = 0;
    st.seasonRatingTotal = 0;
    st.lastTrainingAt = 0; st.lastMediaAt = 0; st.lastWorkAt = 0; st.lastRestAt = 0;
    st.missions = [];
    st.missions.push(this.newMission(st, 'POSITION'));
    st.missions.push(this.newMission(st, 'CAREER'));
    st.missions.push(this.newMission(st, 'WILD'));
    st.feedback = `${oldSeason} selesai di ${st.clubName}. Rata-rata rating ${avgRating}. ${promotionQualified ? 'Performa membuka peluang pindah ke kasta utama. ' : ''}${awards.length ? `Penghargaan: ${awards.join(', ')}.` : 'Musim baru, target baru.'}`;
    return summary;
  }

  static retire(st) {
    st.retired = true;
    st.feedback = `${st.playerName} pensiun pada usia ${st.age}. Karier berakhir dengan ${st.careerMatches} penampilan dan ${st.awardHistory.length} penghargaan.`;
    return st.feedback;
  }
}
