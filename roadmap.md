# Roadmap — Perintah_Website_A_v2.txt

## Perbaikan simpan Live & Replay Website B
- [x] Kenali update_active_show dari Website B pada layanan admin bersama, pertahankan upsert_active_show Website A; manage-live diterapkan, 9 tes lulus. Akun admin uji menyimpan lewat perintah Website B (HTTP 200), pesan sukses terlihat, saklar server dan mode terbaca kembali tanpa perubahan; update tanpa ID ditolak 400. Tidak mengubah kode proyek B.

## WijayaPay menggantikan PayNotif/GoBiz
- [x] Tambahkan WijayaPay pada jalur utama/cadangan, QRIS, verifikasi ketat dan webhook dengan alur persetujuan yang sudah ada; fungsi pembayaran diterapkan.
- [x] Hapus kode dan pilihan PayNotif/GoBiz, konfigurasi dan koneksi proyek; pertahankan pesanan lama untuk bukti manual.
- [x] Kredensial tersimpan aman dan koneksi QRIS teruji; panel admin komputer/ponsel memilih WijayaPay utama dan Pakasir cadangan, QRIS statis global dimatikan agar tidak melewati gateway.
- [x] Pembelian HOMECOMING GEN2 menampilkan QRIS WijayaPay Rp8.000 tepat tanpa tautan Pakasir; kegagalan awal format channel otomatis memakai cadangan sebelum diperbaiki. Status API tetap pending tanpa akses, riwayat admin terbaca, 95 tes lulus, pesanan uji dihapus.
- [ ] Konfirmasi pembayaran uang nyata serta webhook sampai persetujuan/akses — memerlukan pembayaran pengguna, tidak mengirim pembayaran dari pengujian.

## PayNotif dan perbandingan lima layanan
- [x] Baca dokumentasi PayNotif, ShopeePay, GoPay Merchant, WeKios, dan MerchantQris; bedakan klaim situs dari hasil transaksi yang benar-benar diuji.
- [x] Hubungkan PayNotif melalui koneksi aman dan gunakan koneksi itu untuk membaca/menghapus notifikasi pada jalur pembayaran bersama.
- [x] Koneksi PayNotif mengembalikan HTTP 200/success dan nol notifikasi; 27 tes lulus, sepuluh fungsi diterapkan. Panel admin Dhy diperiksa pada ponsel: kunci tersimpan, Uji menolak static_qr_missing dengan benar, tidak membuat pesanan atau mengganti jalur aktif.
- [x] Pasang QRIS GoPay dari gambar pengguna (Rhaliaqoh, Hiburan) pada PayNotif; isi QRIS dan CRC valid, tersimpan melalui panel admin dan tetap ada setelah muat ulang; pilihan Pakasir/none tidak berubah.
- [x] Uji PayNotif dibatalkan karena pengguna meminta menghapus layanan ini dan menggantinya dengan WijayaPay.

## Pelaporan kegagalan DOKU
- [x] Samakan pesan aman pada pemeriksaan admin, pembuatan QRIS, pengecekan status, dan pemberitahuan DOKU tanpa mengganti Pakasir atau mengubah transaksi; empat fungsi diterapkan.
- [x] Dua belas tes penyaringan dan pembayaran lulus; uji layanan sebagai admin mengembalikan diagnostic unavailable secara aman. Kolom input yang salah belum dapat dipastikan; transaksi asli dan pemberitahuan pembayaran nyata tidak diuji.

## Nomor pembeli dan persetujuan top-up
- [x] Larang nomor admin di semua pembelian, wajibkan nomor akun untuk top-up dan pembelian koin; pengaman server dan database, nomor admin tidak dapat dipakai sebagai nomor profil non-admin.
- [x] Blokir satu akun non-admin yang terbukti top-up memakai nomor admin dan cabut token show/replay/bundel miliknya; query mengonfirmasi blokir aktif dan nol token show yang belum dicabut, admin asli tidak disentuh.
- [x] Top-up selalu menunggu persetujuan di Bukti Transaksi, kredit atomik sekali saja; Koin Saya menampilkan pending setelah muat ulang dan saldo baru setelah disetujui, tombol admin khusus top-up.
- [x] Uji pembeli dan admin sementara: saldo 0 sebelum persetujuan, 3 setelah tombol Setujui Top-up Koin, persetujuan ulang tetap 3; nomor admin dan nomor lain ditolak 403. Desktop/ponsel diperiksa, 127 tes lulus, 14 fungsi diterapkan; data uji dihapus. Tidak melakukan pembayaran uang nyata.

## Blokir admin dan semua pembelian
- [x] Satukan pemeriksaan blokir akun, nomor, perangkat dan identitas token di server; tolak QRIS/koin/show/replay/bundel/membership sebelum transaksi. Tambahkan pengaman database pesanan dan pengurangan koin, serta validasi grant IDN/TV/Cast yang sudah terbit; 16 fungsi diterapkan, pembayaran historis tetap direkonsiliasi.
- [x] Tutup seluruh halaman untuk pengguna terblokir tanpa pengecualian halaman login; periksa ulang saat berpindah halaman dan setiap 15 detik. Pembelian QRIS statis juga memeriksa akses sebelum menampilkan QR.
- [x] Akun admin sementara memblokir dirinya lewat halaman Manajemen User; /auth, /koin, /membership, /live, /shows tertutup; kelima fungsi pembelian menolak 403 meski memakai nomor lain. Pembelian tamu dengan nomor lokal/+62 terblokir ditolak; buka blokir memulihkan Koin Saya, desktop/ponsel diperiksa. Seluruh 119 tes awal lulus; tambahan tiga tes grant dijalankan terpisah. Tidak menguji pembayaran uang nyata atau siaran TV fisik.

## Pemulihan show 22 November dan konfirmasi hapus
- [x] Selamatkan 7 token show 22 November (54316312-4e02-46f9-8c8a-0b930916c97b) ke riwayat privat Token Factory; query mengonfirmasi 7 tautan, tanggal pembuatan, dan kedaluwarsa persis sama dengan catatan asli (23 November 19:00 WIB), tanpa mengaktifkan akses. ID cf38227e yang sebelumnya disebut ternyata untuk 18 November, bukan show yang diminta.
- [x] Buat ulang show 22 November pukul 19:00 WIB dengan ID lama atas permintaan pengguna tanpa cadangan; 7 token reseller dan 2 token admin asli dihubungkan kembali (9 tautan persis sama, 1 perangkat, kedaluwarsa 23 November 19:00 WIB). Query memverifikasi seluruh nilai; show tidak aktif dan sumber kosong agar admin melengkapi data tanpa penjualan/siaran tebakan. Tampilan akun admin belum diuji karena akun peminta tidak dapat dicocokkan untuk sesi.
- [x] Ganti konfirmasi bawaan browser dengan dialog judul/tanggal dan peringatan token; 3 tes lulus, pembatalan desktop/HP mempertahankan show asli, show uji terhapus setelah konfirmasi, server menolak hapus tanpa konfirmasi; manage-live diterapkan.
- [x] Jelaskan unggah cadangan lewat lampiran chat; cadangan harus dibuat sebelum penghapusan, bukan ekspor setelah show hilang.

## Catatan live dan permintaan izin tidak terlihat
- [x] Daftar admin menampilkan semua show secara default, dengan pilihan filter show; daftar langsung tersedia di Live & Buat Link. Satu permintaan asli sudah tersimpan dan sebelumnya tersembunyi oleh filter show monitor.
- [x] Uji grant unlock-live sah: klik kanan tercatat 1/3, PrintScreen 2/3, F12 3/3 memblokir perangkat uji. Permintaan dan laporan terbaca melalui /adpan pada HP/desktop; 13 tes lulus. Capture-phase dan keyup PrintScreen ditambahkan; capture sistem OS dan interaksi di iframe lintas-domain tetap tidak bisa dideteksi. Data uji dihapus tanpa menyentuh permintaan asli.

## Tombol peringatan dan privasi menu live
- [x] Hilangkan hitung mundur; uji menunggu 3 dan 63 detik tidak membuka player, klik Saya mengerti baru lanjut; tombol terlihat pada 414×681.
- [x] Menu pelanggaran hanya untuk admin terverifikasi dan hilang setelah keluar akun; 12 tes lulus, kebijakan baca server admin-only diperiksa. Browser menguji komponen bersama tanpa grant pembelian nyata; alur token berbayar belum diuji ulang.

## Optimasi database dan kredit operasional
- [x] Ukur biaya proyek, kesehatan database, query mahal, indeks, ukuran tabel, dan jadwal; riwayat job tidak diambil, dua eksekusi pembayaran dikonfirmasi melalui log fungsi.
- [x] Dua indeks wa_outbox memperbaiki pemindaian riwayat terbesar tanpa mengubah akses, retensi, retry, atau kecepatan konfirmasi.
- [x] Bandingkan rencana eksekusi, blok terbaca, dan hasil query sebelum/sesudah; hasil identik, penghematan kredit aktual menunggu catatan jam aktif pada beban representatif. Catat baseline di DATABASE_OPTIMIZATION.md.

## Penghematan pembayaran dan dokumen Website B
- [x] Nonaktifkan pembelian pengguna Telegram termasuk tombol lama dan pembuatan pesanan langsung Pakasir/DOKU; deploy tiga fungsi, uji penolakan 403 pada layanan aktif, pertahankan perintah admin dan pesanan lama. Percakapan bot nyata belum diuji tanpa koneksi Telegram baru.
- [x] Jadwal pemeriksaan Pakasir jobid 3 terverifikasi */5; tidak ada cron DOKU terpisah, tidak menambah pekerjaan ganda.
- [x] Dokumen Website B v8 Word dan teks berisi aturan Hanabira/IDN, HLS, akses, pembayaran, dan daftar uji; enam halaman diperiksa, 29 tes lulus. Dokumen tidak menerapkan source B secara otomatis.

## Perlindungan penonton live
- [x] Peringatan masuk, deteksi tindakan eksplisit tanpa deteksi ukuran layar/fokus, tiga peringatan, hentikan player sebelum peringatan.
- [x] Catatan privat identitas akses dan kontrol blokir/buka/reset di live chat admin; penolakan akses server tanpa memblokir pengguna lain token bersama.
- [x] Deploy dan uji tiga peringatan, blokir setelah muat ulang, daftar dan reset admin; tombol menonton dan perubahan ukuran tidak memicu pelanggaran.
- [x] Uji siaran aktif YouTube: player dilepas/dipulihkan, blokir admin pada 1/3 dan buka blokir berhasil; 14 tema terang/gelap desktop dan ponsel tanpa overflow. Perbaiki pemasangan observer chat setelah peringatan masuk.
- [ ] Terapkan tampilan di Website B — akses kode proyek B tidak tersedia pada checkout ini; screenshot/rekaman sistem OS tidak dapat dideteksi browser.

## Perintah Website A v3
- [x] Perbaiki DELETE reset massal, konsumsi token show, dan hitungan reseller; fungsi reset/purge lain sudah memiliki WHERE.
- [x] Samakan pencocokan sandi live/replay dan bulan WIB; sertakan show_id pada semua respons per-show; pertahankan batas akses dan retensi sandi yang ada tanpa memperpanjang token.
- [x] Pertahankan monitor admin di domain asal dan deploy unlock-live, verify-password, live-chat-send atomik terbaru.
- [x] 25 tes aturan lulus; halaman admin/kunci tanpa kesalahan runtime; database mengonfirmasi WHERE aman dan reset konsumsi token.
- [ ] Uji reset semua kategori, sandi nyata, dan badge monitor dengan admin — akun peminta belum mempunyai sesi; perlu masuk melalui preview, reset massal akan melepas perangkat penonton.
- [x] Publikasi Website A diminta untuk https://realtimestream.my.id; penyelesaian publikasi belum diverifikasi.
- [ ] Publish dan uji Website B — membutuhkan akses proyek terpisah; aturan server bersama sudah diperbarui.

## Token sebelum persetujuan dan sinkronisasi dua website
- [x] Terbitkan token saat gateway terkonfirmasi atau bukti terhubung diunggah; pencabutan saat ditolak dan pemulihan saat reset.
- [x] Perbaiki pesan salin sandi show/bundle/custom dan sediakan teks lengkap jika clipboard gagal.
- [x] Simpan keputusan melalui data bersama dan muat ulang otomatis panel bukti pada proyek ini.
- [x] Uji 17 aturan penyalinan/persetujuan, deploy enam fungsi, periksa halaman login admin tanpa error, dan siapkan token pesanan lama yang memenuhi syarat.
- [ ] Uji tombol salin dan akses Website B dengan admin masuk — sesi akun peminta tidak tersedia; perlu masuk melalui preview.
- [ ] Terapkan pembaruan tampilan otomatis pada proyek Website B — kode proyek lain tidak tersedia pada checkout ini; keputusan dan token sudah dibagikan melalui database yang sama.

## Persetujuan membership dan bukti manual
- [x] Tahan membership terkonfirmasi sampai disetujui admin; pertahankan akses WhatsApp.
- [x] Setujui, tolak, dan reset bukti manual, termasuk bukti tanpa pesanan terhubung.
- [x] Uji aturan, deploy enam fungsi, dan periksa halaman membership desktop/ponsel tanpa error.
- [ ] Uji pembayaran nyata dan keputusan admin dari halaman — akun peminta belum tersedia untuk sesi pengujian.

## Retensi token dan identitas chat
- [x] Simpan token hingga tujuh hari setelah kedaluwarsa tanpa memperpanjang akses; sembilan tes lulus.
- [x] Pulihkan 28 catatan token dua hari terakhir ke riwayat Token Factory tanpa mengaktifkan akses ulang.
- [x] Pulihkan show Homecoming dari cadangan sebagai selesai/tidak aktif, arsipkan 5.047 link historis, pulihkan 253 token admin/reseller/pembeli, dan pastikan seluruh 133 pembelian berbayar tercakup tanpa memperpanjang akses.
- [ ] Lengkapi identitas penerima token admin/reseller yang tidak tercatat — memerlukan catatan penerima asli; cadangan lama tidak menyimpan token rahasia sehingga 30 token lain dari cadangan tidak dapat dicocokkan secara pasti.
- [ ] Verifikasi tampilan Token Factory dengan admin masuk — sesi akun peminta tidak tersedia; halaman login tanpa error dan pemeriksaan data pemulihan sudah lulus.
- [x] Perbaiki pencatatan atomik dan tampilan identitas pengirim; pesan uji admin terkirim, dialog terbuka, metadata tercatat, pesan uji dihapus. Akun admin uji tidak memiliki profil/nomor/email profil.

## Grup pembeli show dan membership
- [x] Simpan grup membership dan pilihan grup reseller per token.
- [x] Tombol gabung grup setelah pembayaran dan di informasi akses Profil.
- [x] Sertakan grup pada pesan admin/reseller dan pengiriman pembelian.
- [x] Uji aturan grup dan periksa halaman publik tanpa error.
- [ ] Uji pembayaran dan Profil dengan akun aktif — menunggu user masuk di preview; sesi akun tidak tersedia.

- [x] Migrasi 1: tambah nilai 'moderator' ke enum app_role
- [x] Migrasi 2: kolom live_messages.sender_role + user_id, tabel live_message_senders (privat), fungsi admin_bulk_reset_devices, admin_get_chat_sender, admin_set_moderator, admin_list_moderators, mod_delete_message, mod_block_chat, mod_unblock_chat
- [x] Edge function live-chat-send (kirim pesan lewat server, catat pengirim privat, tolak browser diblokir)
- [x] LiveChat.tsx: kirim via live-chat-send, banner Admin/Moderator, aksi moderator (hapus/blokir), dialog info pengirim untuk admin
- [x] UserManagement.tsx: kartu Reset Massal Perangkat + daftar moderator
- [x] Verifikasi build + test, commit
- [x] File perintah untuk Website B (salin tampilan chat)

## DOKU menggantikan Pakasir
- [x] Verifikasi API QRIS DOKU dan persyaratan akun.
- [x] Ganti pembuatan QRIS, pemeriksaan pembayaran, webhook, dan polling untuk semua produk.
- [x] Pakasir dipulihkan dan tetap aktif sampai DOKU siap (permintaan user).
- [ ] Alihkan pembayaran ke DOKU — setelah DOKU aktif & teruji.
- [x] Deploy fungsi DOKU dan uji aturan verifikasi pembayaran.
- [ ] Hubungkan kredensial DOKU dan uji pembayaran nyata — menunggu aktivasi QRIS SNAP dan data merchant DOKU.
- [ ] Verifikasi notifikasi QRIS merchant secara langsung — menunggu panduan/konfigurasi notifikasi DOKU untuk akun ini.
- [x] Jelaskan asal data tambahan DOKU saat dashboard hanya menampilkan Client ID dan Secret Key.
