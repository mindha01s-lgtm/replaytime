# Rencana: Bukti transaksi, daftar keamanan, reload, halaman gratis, saklar Server 2/3

## 1. Bukti transaksi dipisah
- Panel admin Bukti Transfer dibagi jadi dua tab: **Menunggu** dan **Riwayat (Disetujui/Ditolak)**, masing-masing dengan jumlahnya.
- Bukti hanya pindah ke Riwayat setelah admin menyetujui/menolak.

## 2. Telegram ikut bersih otomatis
- Saat bukti disetujui/ditolak dari website, pesan bukti di Telegram admin otomatis dihapus (atau diubah jadi "Sudah disetujui/ditolak" bila tidak bisa dihapus).
- Berlaku juga sebaliknya: keputusan dari Telegram menghapus pesan di chat admin lain.
- ID pesan Telegram disimpan per bukti agar bisa dihapus.

## 3. Daftar pelanggaran & permintaan izin
- Daftar pelanggaran (klik kanan, screenshot, dll.) dan permintaan izin otomatis hilang dari panel admin saat show berakhir (live dimatikan / show dipindah ke replay).
- Admin bisa menghapus satu atau semua secara manual (dengan konfirmasi).
- Jika user melanggar atau meminta izin lagi, ia muncul kembali sebagai entri baru. Status blokir yang sudah berlaku tidak ikut dihapus kecuali admin membuka blokir.

## 4. Browser tidak memuat ulang sendiri
- Penyebab yang ditemukan: penangkap error global memuat ulang halaman setiap kali file aplikasi lama gagal dimuat, tanpa batas — bisa berulang terus.
- Perbaikan: maksimal 1 kali muat ulang otomatis per sesi; setelah itu tampil tombol "Muat ulang" saja. Pembaruan versi aplikasi tidak memuat ulang saat sedang menonton.

## 5. Halaman gratis punya tombol server
- Halaman gratis mendapat pilihan server yang sama dengan halaman berbayar (Player Utama, IDN, Server 2, Server 3).
- Tanpa layar peringatan, tanpa permintaan izin, tanpa deteksi pelanggaran atau pemblokiran.

## 6. Saklar Server 2 & Server 3 (SForge)
- Di kontrol live admin ada dua saklar: **Tampilkan Server 2** dan **Tampilkan Server 3**, per show.
- Jika dimatikan, tombolnya tidak muncul di halaman live berbayar maupun gratis, dan server menolak memberikan linknya.

## 7. Website B
- Website B memakai data yang sama, jadi poin 1, 2, 3, 6 otomatis berlaku.
- Poin 4 dan 5 adalah tampilan; saya buatkan dokumen **Panduan_Update_Website_B_v9.md** untuk diunggah ke proyek Website B.

## Detail teknis
- Migration: `membership_payment_proofs.telegram_messages jsonb` (chat_id+message_id); `active_shows.server2_enabled`, `server3_enabled` boolean default true; `viewer_security.dismissed_at` + `viewer_capture_requests.dismissed_at`; RPC admin dismiss; trigger/aksi saat show off/convert menandai dismissed. Strike/request baru mengosongkan `dismissed_at`.
- `_shared/proof-actions.ts`: setelah keputusan panggil `deleteMessage` untuk semua pesan tersimpan; pengirim notifikasi menyimpan message_id.
- `ErrorBoundary.tsx` + `main.tsx`/`pwa.ts`: guard sessionStorage satu kali reload untuk stale chunk.
- `Free.tsx`: komponen pilihan server bersama tanpa LiveViewerGuard; `unlock-live`/free-token menghormati saklar server.
- `ShowLiveControl.tsx`: dua switch via manage-live.
- Tes: saklar server menyembunyikan link; dismiss lalu strike baru muncul lagi.
