# MMI Virtual Factory

![MMI Virtual Factory — kunjungan pabrik kosmetik virtual dalam 3D](docs/branding/cover-banner.png)

**Jelajahi pabrik kosmetik dalam 3D, bareng-bareng.**

MMI Virtual Factory adalah aplikasi web 3D low-poly bergaya virtual-world: pengunjung membuat karakter, berjalan menyusuri gedung pabrik kosmetik PT Mash Moshem Indonesia, dan melihat pengunjung lain bergerak secara realtime. Tanpa akun — cukup check-in dengan nama.

Konten informasi (kategori produk, sertifikasi, alur maklon) diambil dari situs publik [mashmoshem.co.id](https://mashmoshem.co.id/); tata letak 3D-nya ilustrasi, bukan denah pabrik sungguhan.

## Lantai

| Lantai | Nama | Isi |
| --- | --- | --- |
| 1 | Lobby & Showroom | Mengikuti foto referensi: marmer hitam reflektif, dinding arang tinggi + taman vertikal dan layar, resepsionis metalik, mezzanine kaca, kisi perunggu, bangku panjang, meja bundar + kursi putih dan lampu batang gantung. Informasi produk tetap tersedia lewat titik interaksi di sisi ruangan. |
| 2 | R&D Lab & Studio Desain | Lab formulasi & sampel, ruang uji stabilitas, hologram riset bahan aktif, meja riset pasar & desain kemasan, ruang konsultasi, meja legalitas (BPOM/Halal/HKI) |
| 3 | Produksi & Quality Control | Tangki mixing beragitator, filling & capping line berjalan (botol terisi lalu tertutup di sepanjang conveyor), meja QC, packing, rak gudang, forklift |
| R | Rooftop Garden | Taman bahan baku alami (lidah buaya, centella, mawar, lavender, teh hijau), air mancur, BeautyPreneur Lounge berpergola + lampu cafe, skyline kota saat senja |

## Fitur

- **Karakter kustom**: gender (perempuan/laki-laki), warna kulit, rambut (termasuk hijab), pakaian (jas lab, seragam produksi, blazer…), aksesori (hairnet, helm safety…), live 3D preview.
- **Sesi tamu tanpa login**: cookie HttpOnly, profil tersimpan di PostgreSQL, tahan reload.
- **Realtime presence per lantai**: posisi divalidasi server (batas ruangan, obstacle, kecepatan); chat per lantai dengan speech bubble; penghitung pengunjung per lantai di panel lift.
- **Meeting di meja**: 11 meja dan 40 kursi di lobby, lab konsultasi, dan rooftop. Dekati kursi lalu tekan E atau tombol aksi untuk duduk dan bergabung dengan peserta semeja. Ada video grid, mute/unmute, kamera, berbagi layar (satu penyaji per meja), tombol suara, kecilkan panel, dan berdiri/keluar. Kamera/mikrofon mati saat masuk; perangkat dilepas ketika berdiri atau koneksi terputus.
- **Presentasi di meja** (diadaptasi dari Ghostel): host meja (yang duduk paling awal) langsung bisa presentasi; peserta lain menekan *Minta presentasi* dan host memilih *Izinkan* / *Nanti dulu*. Pilih **bagikan layar** (browser desktop; suara tab ikut dibagikan bila "Bagikan audio tab" dicentang, dan tiap penonton punya tombol mute + slider volume sendiri) atau **slide PDF** (maks 10 MB, disimpan di memori server saja, hanya bisa diunduh peserta yang duduk di meja itu, dihapus saat presentasi selesai; presenter membalik halaman untuk semua). Presentasi tetap terlihat saat panel meeting dikecilkan, dan di **Ruang Meeting Owner** (lantai 2) juga tampil di layar TV dinding 3D. Berdiri mengakhiri presentasi sendiri.
- **Indikator suara**: pil "🎙 n terhubung" di kepala panel meeting, ubin peserta dan **nametag 3D menyala** saat orang semeja berbicara.
- **Dua cara berkunjung**: saat masuk (dan lewat tombol 🧭) tamu memilih **dengan pemandu** — karakter berjalan otomatis mengikuti pemandu ke 15 titik dari lobby sampai rooftop, bisa dijeda dengan berjalan sendiri — atau **jelajah sendiri**. Urutan titik ada di `packages/shared/src/tour.ts`.
- **Ruang owner terkunci**: pintu geser Ruang Meeting Owner (lantai 2) hanya terbuka dengan PIN (`OWNER_ROOM_PIN`); server juga menolak jalan pintas dan kursinya.
- **Mode pengelola**: tombol 👥 → *Masuk sebagai pengelola* (`STAFF_PIN`): melihat semua pengunjung di semua lantai, membisukan chat, atau mengeluarkan tamu.
- **Tampilan realistis** adalah tampilan utama; tampilan lama yang ringan tetap ada di `/?classic`.
- **Privasi**: pemberitahuan singkat saat check-in, tombol *Hapus data saya* (👤), dan penghapusan otomatis tamu yang tidak berkunjung selama 90 hari (`GUEST_RETENTION_DAYS`).
- **Pesan saat 3D gagal**: perangkat tanpa WebGL 2, unduhan putus, atau memori grafis habis mendapat penjelasan dan tombol muat ulang, bukan layar kosong.
- **Scan wajah saat check-in**: kamera mengikuti wajah secara langsung; tamu memutar kepala perlahan sampai semua garis di sekeliling lingkaran hijau, lalu wajah, bentuk muka, warna kulit, dan warna mata tamu dipasang ke karakter pilihannya. Foto diolah di perangkat tamu dan tidak dikirim; server hanya menyimpan gambar dan bentuk wajah untuk avatar (sekitar 40 KB). Atur dengan `FACE_SCAN` (`required` bawaan, `optional`, `off`). Perangkat yang kameranya tidak bisa dipakai tetap boleh masuk. **Kamera hanya bekerja lewat HTTPS atau `localhost`.**
- **Pratinjau tautan** (WhatsApp dll.): `apps/web/public/share.jpg`. Alamatnya memakai origin `https://` pertama di `ALLOWED_ORIGINS`.
- **Tombol WhatsApp**: di kanan atas dan di setiap kartu info, menuju `CONTACT_WHATSAPP` (nomor internasional atau tautan https). Kosong = tombol tidak muncul.
- **Lift**: berdiri di depan pintu lift, tekan E, pilih lantai (tombol 1/2/3/R juga jalan).
- **Titik info**: cincin berdenyut di lantai; dekati lalu tekan E untuk kartu informasi (resepsionis, tiap kategori produk, sertifikasi, stasiun produksi, tanaman rooftop…).
- **NPC pemandu** di tiap lantai (Rina, Dr. Sari, Pak Budi, Dimas) yang menyapa dan memberi tips.
- **Dwibahasa**: Indonesia & Inggris, toggle ID/EN di pojok kanan atas (tersimpan di browser). Konten stasiun, NPC dan UI ikut berganti bahasa.
- **Desktop & HP**: WASD/panah + E di desktop; joystick virtual + tombol aksi di layar sentuh; gamepad fisik juga didukung.

## Brand

Warna mengikuti situs mashmoshem.co.id: hijau **#435C10** (primer), hijau tua #2E4600, aksen amber **#FBBC34**. Logo menggunakan PNG asli kiriman user di `apps/web/public/mmi-logo.png`, dipakai oleh `apps/web/src/ui/Logo.tsx` dan favicon.

## Stack

Monorepo pnpm, TypeScript strict di semua paket (tech stack mengikuti proyek Ghostel).

| Path | Isi |
| --- | --- |
| `packages/shared` | Aturan domain: validasi nama/tampilan (zod), geometri lantai, otoritas gerakan, protokol wire, konten titik info |
| `apps/server` | Node 24, Fastify, `ws`, PostgreSQL (`pg`) — otoritatif untuk posisi, lantai, chat |
| `apps/web` | React 19, Vite, React Three Fiber, drei |

## Menjalankan secara lokal

Butuh Node 24+, pnpm 11, dan Docker.

```sh
cp .env.example .env
pnpm install
pnpm run dev      # database :5590 + server :2690 + web :5390 (Docker Desktop harus menyala)
```

Buka http://localhost:5390. Buka jendela private/profil browser lain untuk melihat tamu kedua.

## Pemeriksaan

```sh
pnpm typecheck
pnpm test         # 31 shared + 42 integration server + 19 client (butuh pnpm db:up)
pnpm test:web     # lifecycle media/signaling dengan perangkat tiruan, tanpa browser
pnpm build
pnpm start        # production build di :2690
```

Server membaca aset frontend secara dinamis, sehingga nama file hasil rebuild langsung dikenali. Refresh halaman setelah rebuild frontend. Jika kode backend berubah, jalankan build dan restart proses production untuk memuat kode backend yang baru. URL aset yang tidak ada mengembalikan 404; fallback HTML hanya berlaku untuk navigasi halaman aplikasi.

## Catatan keamanan

- Cookie sesi berisi token acak 32 byte; hanya hash SHA-256-nya yang disimpan.
- Semua tulisan API dan upgrade WebSocket wajib `Origin` yang diizinkan; ukuran payload dan laju pesan dibatasi.
- Posisi dari klien di-clamp ke dalam gedung, didorong keluar dari obstacle, dan dibatasi kecepatannya di server; pindah lantai hanya diterima saat berdiri di dekat lift.
- Kursi diperiksa server berdasarkan lantai, jarak, dan pemilik kursi. Sinyal WebRTC hanya diteruskan ke peserta di meja dan lantai yang sama. Kamera dan mikrofon membutuhkan izin pengguna lewat tombol; perangkat tidak otomatis aktif saat duduk.

## Konfigurasi meeting

Meeting suara/video berjalan langsung antar-browser melalui WebRTC, dengan WebSocket aplikasi untuk signaling. Gunakan HTTPS atau localhost untuk izin kamera/mikrofon. Berbagi layar bergantung pada dukungan browser, umumnya melalui browser desktop. Chat yang sudah ada tetap merupakan chat per lantai.

`VOICE_ICE_SERVERS` menerima array JSON konfigurasi ICE. Default memakai STUN publik Google; gunakan `[]` untuk kandidat jaringan lokal saja. Untuk peserta di jaringan berbeda dengan NAT/firewall ketat, siapkan server TURN dan isi konfigurasi seperti contoh di `.env.example`. Jangan simpan kredensial TURN di source frontend; endpoint `/api/voice` hanya memberikannya kepada tamu yang sudah check-in. Untuk relay TURN sendiri (coturn dengan `use-auth-secret`), isi `TURN_URLS` + `TURN_SECRET` (opsional `TURN_TTL_SECONDS`): server membuat kredensial berumur pendek per tamu (skema TURN REST API, sama seperti Ghostel). Restart backend setelah mengubah environment.

Tes lifecycle client memakai Node test runner dan loader `tsx` yang sudah tersedia di paket server, sehingga tidak perlu dependensi testing tambahan. Tes tersebut memeriksa izin perangkat yang terlambat, penghentian stream, cleanup koneksi dan antrean ICE dengan perangkat tiruan. Pengujian kamera/audio sungguhan antar-browser tetap diperlukan untuk memverifikasi kondisi perangkat dan jaringan deployment.

## Simulasi banyak tamu

`cd apps/server && node --import tsx tools/bots.ts --guests 50 --seconds 30 --spread` mengirim tamu buatan yang check-in, naik lift, dan berjalan. Hanya untuk server uji milik sendiri: tamu "Bot …" tersimpan di database. Untuk lebih dari 60 bot per menit, jalankan server dengan `TRUST_PROXY=1`.
