# Matikan WhatsApp Fonnte, cek ulang blokir, dan izin rekam/screenshot

## 1. Matikan pengiriman WhatsApp (Fonnte)
- Satu saklar pusat "WhatsApp nonaktif" (pengaturan situs, default MATI). Semua jalur kirim (setelah bayar, kirim ulang, membership, bot, pemeriksaan 5 menit) langsung lewati pengiriman tanpa mencatat gagal.
- Pemeriksaan pembayaran 5 menit tetap jalan untuk mengonfirmasi pembayaran, tetapi tidak lagi mencoba ulang WhatsApp untuk ~1.554 pesanan lunas lama.
- Token, link, profil, dan salin token admin tetap berfungsi seperti biasa — pembeli tetap melihat link di website.
- Hapus semua antrean lama: seluruh riwayat pesan WhatsApp (~135 ribu baris) dan klaim kirim. Pesanan dan token tidak dihapus.
- Login/daftar tidak lagi memeriksa nomor ke Fonnte (sudah dilewati saat terputus).
- Bisa dinyalakan kembali dari panel admin bila nanti diperlukan.

## 2. Cek ulang pemblokiran agar penonton normal aman
Kondisi sekarang yang sudah aman: hanya klik kanan mouse, tombol screenshot/inspeksi yang benar-benar ditekan; tekan lama di HP tidak dihitung; token bersama (lebih dari 1 perangkat) tidak memblokir perangkat lain.
Perbaikan tambahan:
- Blokir berlaku per perangkat; blokir seluruh akun hanya bila admin memilihnya secara manual (bukan otomatis dari 3 peringatan), agar keluarga/perangkat lain dengan akun sama tidak ikut terblokir.
- Jika pemeriksaan status gagal/lambat, penonton tetap bisa menonton (tidak dianggap terblokir).
- Tes otomatis: penonton biasa (menonton, ganti ukuran layar, fullscreen, ketik di chat, tekan lama HP) tidak mendapat peringatan; token bersama tidak memblokir perangkat lain.

## 3. Permintaan izin rekam / screenshot / klik kanan
Pada layar "Peringatan sebelum menonton" ditambah tombol "Ajukan izin merekam/screenshot":
- Pilih kebutuhan (centang): Rekam layar, Screenshot, Klik kanan.
- Kolom alasan (wajib, maks 500 karakter).
- Setelah dikirim, tampil status "Menunggu persetujuan admin"; penonton tetap bisa menonton normal sambil menunggu.
- Satu permintaan aktif per perangkat per show.

Di panel admin, menu yang sama dengan pemblokiran (di samping live chat) mendapat tab "Permintaan Izin":
- Menampilkan kebutuhan, alasan, waktu, serta info token: link token, jenis token, nama/email/nomor, show, perangkat.
- Tombol Setujui / Tolak; daftar refresh tiap 5 detik.

## 4. Halaman live khusus yang diizinkan
- Jika disetujui, layar penonton otomatis dialihkan (dalam ~5 detik) ke halaman live izin (`/live` mode izin) untuk show yang sama.
- Di halaman ini deteksi klik kanan/screenshot/rekam dimatikan, jadi tidak ada peringatan atau blokir.
- Watermark token tetap tampil seperti di live biasa (tidak bisa dimatikan).
- Izin hanya berlaku untuk perangkat dan show tersebut, sampai show selesai atau admin mencabutnya; tanpa izin, membuka halaman ini kembali ke live biasa.
- Akses ke video tetap diperiksa server seperti biasa (token/sandi tetap wajib).

## Catatan
- Rekaman/screenshot dari sistem HP atau aplikasi lain memang tidak selalu terdeteksi.
- Website B memakai backend yang sama, jadi saklar WhatsApp dan izin juga berlaku; tampilannya di B perlu disalin dari panduan.

## Detail teknis
- site_settings `wa_enabled`='false'; helper `_shared/wa-enabled.ts` dipakai di semua 11 fungsi pemanggil api.fonnte.com + wa-check; poll-pending-orders lewati cabang WA saat nonaktif. Deploy ulang fungsi terkait.
- Data: DELETE wa_outbox, wa_send_claims (lewat query data, bukan migrasi); indeks 0022 tetap.
- Migrasi: tabel `viewer_capture_requests` (browser_id, show_id, token info privat, kinds text[], reason, status pending/approved/rejected/revoked, decided_by, timestamps), RLS tanpa akses publik, GRANT service_role; RPC admin list/decide dengan has_role.
- viewer-security edge: aksi `request`, `request_status`; `report` ditolak (no strike) bila ada izin approved untuk browser+show. Blok otomatis strike 3 hanya browser_id; user_id hanya admin manual. `viewerBlocked` default token tidak dikenal = tidak memblokir.
- LiveViewerGuard: form permintaan + polling status; prop `capturePermitted` menonaktifkan listener; Live.tsx membaca `?capture=1` dan memverifikasi ke server sebelum mematikan guard. LiveWatermark tetap dirender.
- ViewerSecurityAdmin: tab Permintaan Izin. Tes vitest untuk aturan izin dan blokir.
