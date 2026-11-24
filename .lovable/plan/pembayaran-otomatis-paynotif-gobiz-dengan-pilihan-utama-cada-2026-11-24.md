# Pembayaran otomatis PayNotif + GoBiz dengan pilihan Utama/Cadangan

## Tujuan
Admin bisa memilih jalur pembayaran **Utama** dan **Cadangan** dari panel admin. Jika jalur utama gagal membuat QRIS, website otomatis memakai jalur cadangan yang tersedia. Pakasir tetap bisa dipilih; DOKU tetap terpisah sampai diaktifkan.

Pilihan jalur: **Pakasir**, **GoBiz (akun GoPay Merchant via GoBiz, QRIS GoPay Merchant — bukan GoPay pribadi)**, **PayNotif (notifikasi HP Android)**.

## Cara kerja untuk pembeli
1. Pembeli klik Beli (show, replay, bundle, membership, top-up koin).
2. Website membuat QRIS dengan nominal unik (mis. Rp15.204) agar tiap pesanan bisa dikenali.
3. Website memeriksa pembayaran tiap beberapa detik:
   - GoBiz: membaca mutasi GoBiz.
   - PayNotif: membaca notifikasi masuk dari HP Android.
4. Nominal cocok → pesanan lunas → alur yang sama seperti sekarang (persetujuan admin, token, top-up koin wajib disetujui).

## Panel admin (menu Pengaturan Pembayaran)
- Pilih **Utama** dan **Cadangan** (tidak boleh sama).
- Status tiap jalur: Terhubung / Sesi habis / Belum diatur, plus tombol **Uji**.
- GoBiz: tombol **Kirim OTP** → isi OTP → tersambung; tombol login ulang bila sesi habis. Isi QRIS statis GoBiz.
- PayNotif: isi QRIS statis yang dipantau HP; tampil waktu notifikasi terakhir (deteksi HP mati).
- Riwayat singkat: jalur mana yang dipakai tiap pesanan dan kapan cadangan dipakai.

## Aturan pengalihan otomatis
- Utama gagal (sesi habis, layanan mati, waktu habis 8 detik) → cadangan.
- PayNotif dianggap tidak tersedia bila tidak ada notifikasi/heartbeat dalam waktu yang ditentukan.
- Keduanya gagal → pembeli melihat pesan "Pembayaran sedang gangguan, coba lagi atau hubungi admin"; admin diberi tahu lewat Telegram.
- Pesanan yang sudah dibuat tetap diperiksa di jalur aslinya (tidak berpindah di tengah).

## Risiko yang perlu disadari
- GoBiz dan PayNotif bukan layanan resmi; sesi GoBiz bisa logout dan akun bisa dibatasi Gojek.
- PayNotif butuh HP Android menyala 24 jam.
- Kunci/token disimpan terkunci di backend, tidak pernah tampil ke pembeli.

## Data yang saya perlukan dari Anda (diminta lewat formulir aman saat pengerjaan)
- PayNotif: API key akun PayNotif.
- GoBiz: nomor akun GoBiz yang terdaftar sebagai GoPay Merchant (OTP dimasukkan dari panel admin). Mutasi dibaca dari merchant GoPay tersebut.
- QRIS statis untuk masing-masing jalur.

## Detail teknis
- `site_settings`: `payment_primary`, `payment_backup`.
- Tabel baru `payment_gateway_state` (service-role saja): token GoBiz terenkripsi/tersimpan server, status, last_ok_at, last_error; tabel `payment_unique_amounts` untuk mengunci nominal unik per pesanan (kedaluwarsa 15 menit, tanpa tabrakan).
- `_shared/qris-dynamic.ts`: suntik nominal ke QRIS statis (EMVCo tag 54 + CRC16-CCITT), dengan tes.
- `_shared/gateways/{pakasir,gobiz,paynotif}.ts` dengan antarmuka sama `createCharge`/`checkPaid`; `_shared/payment-router.ts` memilih utama→cadangan dan mencatat `orders.payment_provider`.
- Fungsi pembelian yang ada (create-pakasir-order, create-coin-topup, create-membership-order, bundle) memanggil router; check-pakasir-status & poll-pending-orders memeriksa sesuai provider pesanan. Cron polling yang ada dipakai ulang (tidak menambah poller baru).
- Fungsi admin baru `payment-gateway-admin` (cek role admin): set utama/cadangan, OTP GoBiz, uji jalur.
- Komponen admin `PaymentGatewayAdmin.tsx` di bagian Pengaturan.
- Tes: QRIS CRC, nominal unik, logika fallback, pencocokan mutasi.
- Pakasir tetap default sampai admin mengganti.
