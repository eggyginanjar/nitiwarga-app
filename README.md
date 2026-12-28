# NitiWarga

Urusan warga, tertata. PWA Vue 3 + Firebase.

## Yang sudah ada
- Login Google, buat RT/RW (Cloud Function `createOrg`), daftar organisasi
- Manifest PWA dan service worker
- Security Rules Firestore dan Storage beserta tesnya

## Belum ada
Impor rumah, tagihan, pembayaran, pengeluaran (layar), tutup bulan, dasbor RW, halaman warga.

## Status pengujian
`npm run build` berhasil. **Tes Security Rules dan Cloud Function belum pernah dijalankan**
(emulator tidak bisa diunduh di lingkungan pembuatan). Jalankan sebelum melanjutkan.

## Menjalankan
Butuh Node 22 dan Java 21.

    npm install
    npm --prefix functions install
    npm test              # tes Security Rules
    npm run emulators     # terminal 1
    npm run dev           # terminal 2

## Deploy
Buat proyek Firebase (paket Blaze, pasang peringatan anggaran), aktifkan login Google,
salin `.env.example` ke `.env.production` lalu isi.

    npm run build
    npx firebase deploy --project ID_PROYEK

## Berbeda dari dokumen rancangan
Rumah baru hanya bisa dibuat lewat server, agar batas paket tidak bisa dilewati.
Pengeluaran menyimpan field `period` (YYYY-MM) untuk penguncian bulan.
