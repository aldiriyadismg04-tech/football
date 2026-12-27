# UFM 2026/27 — Catatan Patch

## Perbaikan
- Logo klub kini memakai crest SVG lokal sebagai placeholder langsung, lalu badge sumber klub dimuat secara asynchronous dan batch. Real Madrid memiliki URL crest khusus agar tidak lagi hilang saat pencarian umum gagal.
- Tombol **New Game** dan **Play Game** memakai SVG inline, bukan emoji.
- Database klub divisi utama diperbarui ke peserta musim 2026/27 untuk delapan liga yang tersedia.
- Setiap liga kini memiliki daftar kasta kedua. Pemain dari klub kasta kedua dicari melalui roster feed yang tersedia; generator lokal tetap menjadi fallback bila sumber roster tidak menyediakan data.
- Rating klub dan pemain dikalibrasi menurut kekuatan liga. BRI Super League dibatasi pada rentang klub 66–79 dan Pegadaian Championship 60–73. Rating Kylian Mbappé dikoreksi menjadi 92.
- Mode Classic kini berlanjut lintas musim. Posisi akhir menentukan promosi/degradasi antara kasta 1 dan kasta 2, dan klub manajer berpindah divisi pada musim berikutnya.
- Cup domestik ditambahkan: FA Cup, Copa del Rey, Coppa Italia, DFB-Pokal, Coupe de France, League Cup, Taça de Portugal, dan KNVB Beker.
- Ringkasan akhir musim memiliki tab Klasemen, Top Skor, dan Top Assist. Statistik pemain yang ditampilkan saat ini adalah statistik skuad klub yang sedang dikelola.
- Timeline komentator dan live 2D memakai event pertandingan yang sama. Gol baru dikomentari saat bola mencapai gawang, peluang/saves memicu aksi visual yang sesuai, dan indeks pemain tim tandang diperbaiki.
- Save lama dimigrasikan agar rating BRI, divisi, kalender cup, dan statistik pemain tidak tertinggal.

## Catatan data
- Peserta kasta kedua menggunakan daftar klub musim 2026/27.
- Nama skuad asli tersedia untuk klub yang memiliki data terverifikasi atau berhasil dijangkau roster feed. Jika feed tidak memiliki skuad klub, game tetap memakai generator lokal sebagai fallback; karena itu tidak semua klub kasta kedua dijamin memiliki 23 nama pemain asli.
- Top Skor dan Top Assist di ringkasan musim menghitung pemain skuad klub manajer, bukan seluruh pemain semua klub liga.

## Uji
- Semua file JavaScript lolos `node --check`.
- Simulasi satu musim dan transisi ke musim berikutnya diuji pada delapan liga.
- Uji khusus memverifikasi logo Real Madrid, rating Mbappé 92, batas rating BRI, serta bahwa pertandingan cup tidak mengubah klasemen liga.


## Patch lanjutan — Profil, Inbox, statistik liga, dan intro
- Pemilihan klub memakai `Promise.allSettled`, fallback roster lokal, token anti-balapan saat ganti liga, dan penanganan error agar layar tidak berhenti pada indikator memuat.
- Menambahkan menu Profil dengan lemari trofi dan kotak pesan.
- Pesan tawaran transfer berasal dari klub lain di divisi aktif; menerima tawaran menjual pemain dan menambah kas, menolak tawaran menutup pesan.
- Pesan protes pemain muncul setelah beberapa pertandingan tanpa tampil; aksi "Masukkan ke XI" otomatis menempatkan pemain pada starting XI, sedangkan "Abaikan" menurunkan moral.
- Top skor dan top assist mencakup pemain seluruh klub pada kompetisi/divisi yang sedang dijalankan. Hasil pertandingan klub lain ikut menghasilkan statistik; klub di liga lain tidak dicampur.
- OVR efektif Starting XI dipengaruhi kecocokan posisi: posisi natural 0, posisi berdekatan -4, posisi jauh -10, dan kiper di posisi non-kiper (atau sebaliknya) -22.
- Riwayat trofi liga, piala domestik, dan kompetisi kontinental disimpan per musim.
- Pemain dari klub yang belum memiliki roster terverifikasi memakai roster simulasi lokal dan diberi label pada leaderboard.


## Pembaruan Tycoon + perbaikan logo
- Menambah mode TYCOON: pemain membuat nama klub sendiri, memilih liga dan kasta, memulai dengan skuad kosong, modal awal €50 juta, serta anggaran gaji €1,5 juta per minggu.
- Menyediakan bursa pemain bebas fiktif yang dapat direkrut offline, selain pencarian pemain online.
- Pertandingan terkunci sampai klub memiliki minimal 11 pemain dan satu kiper.
- Tycoon mendapat pemasukan tiket dan sponsor berdasarkan popularitas; kemenangan meningkatkan popularitas, kekalahan menurunkannya.
- Menambahkan enam misi dengan hadiah kas, bonus juara liga €15 juta, dan bonus posisi empat besar €5 juta.
- Menambahkan batas anggaran gaji untuk perekrutan pemain Tycoon.
- Menambahkan kode redeem `UFM9999`: tambahan kas €9.999 juta dan anggaran gaji €9.999 juta; satu kali per save.
- Memperbaiki cache logo ke versi baru, menghapus cache URL logo rusak ketika gambar gagal, dan melakukan retry terbatas agar badge inisial tidak menetap karena URL lama.
- Menambah alias dan pencarian Wikipedia untuk Liverpool, Persib Bandung, dan Persija Jakarta.
- Memperbaiki migrasi save agar mode TYCOON tidak diubah menjadi CLASSIC dan karier Tycoon dengan skuad kosong tetap dapat dimuat.


## Pembaruan tampilan Taktik (portrait, tanpa scroll)
- Layar Taktik didesain ulang mengikuti contoh: lapangan vertikal berperspektif (kiper di bawah, penyerang di atas), selector **Formasi / Presion / Kapten** di atas, panel **Bangku** dan footer **Play match** di bawah.
- Baju diganti **foto pemain**, lengkap dengan **badge rating** (OVR efektif), label posisi (merah = beda posisi), tanda kapten, dan **nama** pada pil gelap.
- Formasi dipilih lewat dropdown (menggantikan deretan chip). Rating XI dan tombol Auto XI dipindah ke pojok lapangan untuk menghemat tinggi.
- Tinggi layar Taktik dikunci ke layar HP: tinggi dokumen = tinggi viewport, tidak ada scroll. Ukuran pemain mengikuti tinggi lapangan (container query), jadi tetap muat di layar pendek.
- Drag & drop dipertahankan: tahan-geser (sentuh, tahan 90 ms), tarik dengan mouse, dan ketuk-lalu-ketuk. Ghost drag memakai ukuran foto yang sama dengan kartu asli; petunjuk kecocokan posisi (hijau/kuning/merah) tetap muncul.
- Uji headless (Chromium): 390×844, 412×915, 375×667, 360×640 tanpa scroll dan tanpa tumpang tindih; semua 6 formasi diuji; swap lewat mouse, sentuhan, dan ketuk-ketuk berhasil.


## Pembaruan: Rating XI / Auto XI + Live Match
- **Taktik**: chip Rating XI dan tombol Auto XI dipindah dari atas lapangan ke header panel Bangku, sehingga lapangan tidak tertutup apa pun.
- **Live match** didesain ulang mengikuti contoh, layar penuh tanpa scroll (header & nav aplikasi disembunyikan selama laga):
  - HUD: tombol jeda, jam mm:ss, skor dengan logo klub, bar progres 90 menit, dan tombol kecepatan (x1/x2/x4).
  - Lapangan 2D bergaya baru dengan pemain bernomor (biru = kita, merah = lawan), bola bermotif, garis & busur lengkap.
  - Komentar langsung bergaya timeline (terbaru di atas): gol, peluang, penyelamatan, tendangan sudut, kartu kuning, tekanan, balasan lawan. Tab "Statistik" menampilkan penguasaan bola, tembakan, sudut, dan kartu.
  - Tombol bawah: Tactics, Substitutions, Speed, Skip Match. Tiga fase layar: sebelum laga (Kick-Off Live / Instant Result), live, dan setelah laga (Lanjut).
  - Tactics membuka layar susunan dan menjeda laga; tombol Play match berubah menjadi "Lanjut laga" untuk kembali.
- Catatan: hasil laga ditentukan saat kick-off, jadi Substitutions hanya mengubah susunan untuk laga berikutnya.
- Engine: event pertandingan kini punya `title`/`sub` dan tambahan event komentar (CORNER, YELLOW, PRESSURE, RESPOND) yang tidak mengubah skor.


## Patch — Live match, logo liga & klub
- **Perubahan taktik/pergantian pemain kini memengaruhi laga yang sedang berjalan.** Hasil laga live baru di-commit saat peluit akhir. Saat kembali dari layar Tactics, jika XI atau formasi berubah, sisa laga dihitung ulang dari OVR efektif XI terbaru (gol yang sudah terjadi dipertahankan). OVR & peluang menang ditampilkan di layar laga.
- Logo liga: rantai pencarian TheSportsDB (id/negara) → Wikipedia (EN/ID) → Wikidata P154, tiap kandidat diuji dimuat dulu dan hasilnya di-cache. BRI Super League / Liga 1 kini memiliki jalur pencarian sendiri, termasuk Liga 2.
- Logo klub: bila sumber lama gagal, ditambah fallback Wikidata (P154, label dicocokkan ketat) dan Wikipedia bahasa lain (ID/ES/IT/DE/FR). Crest lokal tetap jadi cadangan terakhir.


## Patch — Logo lokal (assets/logos)
- Logo susunan sendiri dipakai lebih dulu, tanpa jaringan: 149 dari 150 klub kasta 1 + 16 logo liga (kasta 1 & 2 untuk 8 liga). Ukuran diperkecil (maks 192px, ~5,5 MB total); 4 file yang ternyata SVG berekstensi .png diganti jadi .svg.
- Peta nama klub → file ada di `js/database/LogoManifest.js` (termasuk nama alternatif). Klub/liga tanpa logo lokal (kasta 2 klub, UCL, Java United FC) tetap memakai pencarian online lalu crest lokal.
- Catatan: roster BRI Super League berisi *Java United FC* (tidak ada logonya), sedangkan folder logo berisi *Malut United* (tidak ada di roster).


## Patch — Player Life System & UFM Wiki Data Engine
**Modul baru** (`js/systems/`): `WikiEngine.js` (pencarian Wikidata + antrean), `PlayerData.js` (manajer data + cache + umur kalender game), `PlayerLife.js` (latihan, perkembangan, penurunan, cedera, pensiun, akademi, scouting), `PlayerAttributes.js` (6 atribut & bobot posisi).
**File diubah**: `StorageManager.js` (DB v2: store `player_cache`, `wiki_labels`; save lama tidak tersentuh), `OnlineDataService.js`, `GameEngine.js`, `main.js`, `index.html`, `main.css`, `Icons.js`.
- Umur: tanggal lahir Wikidata bila yakin (dicocokkan nama + klub + keunikan + tahun di deskripsi; ambigu = estimasi). Estimasi bersifat deterministik, permanen, dan ditandai `(Est.)`. Tidak pernah membuat tanggal lahir palsu. Umur dihitung dari kalender game (1 Agu – 31 Mei).
- Pencarian hanya untuk pemain nyata yang belum terverifikasi: prioritas 1 klub & liga aktif, 2 transfer market (yang tampil) / takeover, 3 lainnya. Cache IndexedDB, tanpa request berulang saat render, jeda 220 ms, backoff 429, mode offline otomatis.
- Fokus latihan individual (6 pilihan), potential tersembunyi (hanya perkiraan lewat Scout, €250K, sekali/musim), pensiun berbasis usia (2–5% / 8–15% / 20–35% / 50–70%), akademi (umur, OVR, atribut, potential), riwayat musim & pensiunan tersimpan.
- Kompatibel dengan save lama (field dilengkapi saat migrasi; umur lama dipertahankan; OVR hasil perkembangan tidak ditimpa rating bawaan).
- Perbaikan kecil: elemen `match-odds` ternyata belum ada di layar laga; sudah ditambahkan.


## Patch — Skuad & umur asli 2026/27 untuk semua klub + fokus skill
- Baru: `js/systems/SquadSync.js` — mengambil skuad ASLI tiap klub dari Wikidata (SPARQL publik): pemain yang masih tercatat di klub itu + tanggal lahir akurat sampai hari. Umur otomatis terverifikasi. Hasil dicache di IndexedDB (store `club_squads`, DB v3) dan dipakai lagi tanpa internet.
- Klub dengan skuad manual (14 klub) tidak diganti; hanya diambil tanggal lahirnya (jauh lebih cepat daripada mencari per pemain).
- Klub lain: skuad simulasi (nama generator) otomatis diganti skuad asli begitu sinkron selesai; klub pengguna ditunggu maks. 12 dtk saat career dimulai. Transfer market kini ikut mencari pemain dari semua skuad hasil sinkron.
- Filter keamanan: usia 16–40, wajib punya posisi, kuota posisi, min. 16 pemain & 1 kiper; bila tidak terpenuhi skuad TIDAK dipakai (kembali ke data lama/generator).
- OVR tidak ada di Wikidata -> diestimasi (reputasi klub + ketenaran pemain + usia); rating bintang yang sudah dikenal tetap dipakai.
- Fokus skill: tombol baru "Terapkan ke semua <posisi>" di jendela fokus latihan.
