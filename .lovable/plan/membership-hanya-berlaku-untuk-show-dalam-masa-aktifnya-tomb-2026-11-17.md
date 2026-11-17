# Membership hanya berlaku untuk show dalam masa aktifnya + tombol Gabung Grup

## Aturan
- Show **tercakup** membership bila tanggal+jam show (WIB) berada di antara tanggal mulai dan tanggal berakhir membership.
- Show di luar masa itu (mis. bulan berikutnya): tombol **Tonton Show** dari membership tidak muncul; yang tampil tombol **Beli** (QRIS/koin) seperti user biasa. Pembelian/token show tetap berlaku normal.
- Bila show tercakup dan punya link grup, member melihat tombol **Gabung Grup** di kartu show, di Profil (per membership), dan di halaman live.

## Yang diubah
1. **Server (wajib, agar tidak bisa diakali):** pengecekan membership di halaman live menolak show yang di luar masa membership, dengan pesan "Show ini tidak termasuk masa membership Anda, silakan beli show". Saat ini server hanya mengecek membership belum kedaluwarsa, sehingga show bulan depan bisa ikut terbuka.
2. **Kartu show:** cek tanggal show terhadap masa membership; jika di luar masa, sembunyikan tombol tonton membership dan tampilkan tombol beli. Jika di dalam masa dan ada link grup, tampilkan **Gabung Grup**.
3. **Data masa membership:** membership yang hanya tersimpan di perangkat (tanpa login) belum memiliki tanggal; ambil tanggal mulai/berakhir dari server saat verifikasi supaya kartu bisa menilai dengan benar. Jika tanggal belum diketahui, tombol tonton membership tidak ditampilkan (aman).
4. **Profil & halaman live:** tombol Gabung Grup untuk member memakai link grup show yang sedang/akan tayang dalam masa membership (mengikuti aturan override grup yang sudah ada).
5. **Tes:** aturan "show di dalam masa = tercakup, show sesudah tanggal berakhir / sebelum tanggal mulai = tidak tercakup", termasuk batas pergantian hari WIB.

## Detail teknis
- Helper bersama `isShowWithinMembership(showDate, showTime, startsAt, expiresAt)` (WIB +07:00) di `src/lib` dan salinan di `supabase/functions/_shared`.
- `unlock-live`: pada jalur `mtoken` + `show_id`, bandingkan show dengan `membership_tokens.starts_at/expires_at`; juga batasi pemilihan "show terbaru/akan datang" agar hanya dalam masa membership. Tambahkan `starts_at/expires_at` ke respons `membershipInfo`.
- `ActiveShowCard`: `membershipToken` hanya dipakai bila tercakup; tombol grup memakai helper group-link yang sudah ada.
- Deploy `unlock-live`, jalankan tes, cek tampilan HP/desktop.
