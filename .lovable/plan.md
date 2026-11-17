# Peringatan live singkat + Monitor Live untuk reseller

## 1. Layar peringatan sebelum live
- Teks dipendekkan jadi 3 poin singkat:
  - Jangan screenshot, rekam layar, klik kanan, atau buka inspeksi.
  - Tiap pelanggaran = 1 peringatan. 3 peringatan = perangkat diblokir.
  - Butuh merekam? Ajukan izin ke admin lewat tombol di bawah.
- Cukup satu tombol "Saya mengerti" tanpa centang apa pun. Tombol aktif setelah hitung mundur 3 detik (tampil di tombol), agar peringatan sempat terbaca. Setelah diklik, penonton langsung masuk ke live.
- Video live tidak dimuat sebelum tombol itu ditekan (sudah begitu sekarang, tetap dipertahankan).
- Layar peringatan muncul setiap kali penonton membuka halaman live.
- Tombol ajukan izin tetap ada di bawahnya.

## 2. Menu "Monitor Live" di panel reseller
- Menu baru di panel reseller. Isinya pilihan show dan tampilan live yang sama persis dengan penonton: player, sumber, jumlah penonton, dan live chat.
- Reseller tidak perlu token. Akses dicek di server memakai login reseller (nomor + PIN) yang sedang aktif. Reseller yang dinonaktifkan atau PIN-nya salah tidak bisa membuka live.
- Tidak ada layar peringatan, dan pelanggaran tidak dihitung untuk monitor reseller (sama seperti monitor admin).
- Watermark menampilkan nama reseller.

## 3. Komentar reseller dengan label Moderator
- Di monitor reseller ada kolom username bebas. Setiap reseller mengisi namanya sendiri, dan nama itu tersimpan di perangkat masing-masing.
- Komentar dari monitor reseller tampil dengan label **Moderator** yang sama seperti moderator sekarang.
- Label hanya muncul kalau komentar dikirim lewat monitor di panel reseller itu sendiri. Server memverifikasi nomor + PIN reseller di setiap kiriman. Komentar dari halaman live biasa, walaupun dari perangkat yang sama, tampil sebagai penonton biasa tanpa label.
- Dari monitor reseller, reseller bisa **menghapus chat, memblokir, dan membuka blokir penonton biasa**. Pesan dan akun admin, moderator, atau reseller lain tidak bisa disentuh. Hak ini hanya aktif di monitor reseller dan diperiksa server di setiap tindakan.
- Admin tetap bisa melihat siapa pengirimnya (nama dan nomor reseller) di info pengirim seperti biasa.

## Detail teknis
- LiveViewerGuard: teks ringkas, satu tombol dengan countdown 3 detik (tanpa checkbox). `onReady` tidak berubah.
- Reseller.tsx: tab "Monitor Live" berisi pilihan show dan iframe `/live?show=<id>&reseller_monitor=1`. Kredensial reseller dikirim ke iframe lewat postMessage dari origin yang sama (tidak ditaruh di URL), lalu disimpan di sessionStorage iframe.
- unlock-live: opsi `reseller_monitor` dengan `reseller_phone`/`reseller_pin`, diverifikasi lewat RPC `reseller_login` plus check_login_lock/record_login_attempt yang sudah ada. Hasilnya sama seperti cabang admin_monitor (grant ditandai `rmon`).
- viewer-security: grant `rmon` = exempt.
- live-chat-send: opsi `reseller_monitor` + phone/pin diverifikasi ulang di setiap kiriman. Hasilnya sender_role 'moderator' dan created_by `reseller:<label>`, sender privat menyimpan nomor reseller. Tanpa verifikasi sah, peran tetap 'user'. Edge function baru `reseller-chat-mod` (delete/block/unblock) memverifikasi phone+PIN di setiap panggilan dan hanya menyentuh pesan atau browser dengan sender_role 'user'. LiveChat menampilkan tombol moderasi di mode reseller_monitor.
- Live.tsx/LiveChat: mode reseller_monitor menampilkan input username dan meneruskan kredensial ke live-chat-send.
- Tes: kiriman dengan PIN salah atau tanpa flag tidak mendapat label Moderator. Reseller tidak bisa menghapus atau memblokir pesan admin atau moderator.
