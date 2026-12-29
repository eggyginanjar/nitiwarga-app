<script setup>
import * as kontak from '../lib/kontak'

const { EMAIL_PRIVASI, PENANGGUNG_JAWAB } = kontak
// opsional: tambahkan export const ALAMAT = '...' di src/lib/kontak.js
const ALAMAT = kontak['ALAMAT']
</script>

<template>
  <RouterLink to="/">← Kembali</RouterLink>
  <h1>Kebijakan privasi</h1>
  <p>Berlaku sejak 28 Desember 2026.</p>

  <h2>Siapa kami</h2>
  <p>NitiWarga adalah aplikasi pencatatan kas RT dan RW, dikelola oleh {{ PENANGGUNG_JAWAB }}. Hubungi kami di {{ EMAIL_PRIVASI }}.<template v-if="ALAMAT"> Alamat: {{ ALAMAT }}.</template></p>
  <p>Untuk data warga, pengurus RT adalah pengendali data: merekalah yang menentukan data apa yang dimasukkan, dan bertanggung jawab memberi tahu warga. NitiWarga bertindak sebagai prosesor yang mengolah data itu atas instruksi pengurus. Untuk data akun pengurus, NitiWarga adalah pengendalinya.</p>
  <p>Kebijakan ini mengacu pada UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi dan peraturan pelaksanaannya.</p>

  <h2>Data yang disimpan</h2>
  <ul>
    <li>Pengurus: nama, alamat email, dan foto profil dari akun Google yang dipakai masuk.</li>
    <li>Rumah: blok, nomor, nama warga, nomor HP, dan nominal iuran.</li>
    <li>Keuangan: tagihan, pembayaran, pengeluaran, setoran, dan laporan bulanan.</li>
    <li>Bukti transfer yang dikirim warga: foto, nominal, dan tanggal. Foto dihapus setelah diperiksa pengurus; foto yang belum diperiksa tersimpan sampai diperiksa.</li>
    <li>Laporan warga: jenis, isi, foto bila disertakan, dan balasan pengurus. Terlihat oleh semua pengurus RT; foto dihapus saat laporan selesai.</li>
    <li>Catatan aktivitas: tindakan penting pengurus beserta waktunya.</li>
  </ul>
  <p>Kami tidak meminta NIK, nomor KK, atau data rekening warga. Jangan menuliskannya di kolom nama atau keterangan.</p>

  <h2>Untuk apa</h2>
  <p>Untuk mencatat iuran, membuat tagihan dan pengingat, serta menyusun laporan kas. Data tidak dijual dan tidak dipakai untuk iklan.</p>

  <h2>Dasar pemrosesan</h2>
  <ul>
    <li>Akun pengurus: menjalankan layanan yang Anda minta saat mendaftar.</li>
    <li>Data warga dan rumah: dasar yang ditetapkan pengurus RT, misalnya persetujuan warga atau kepentingan sah untuk mengelola iuran.</li>
    <li>Catatan keuangan: pertanggungjawaban kas kepada warga.</li>
    <li>Catatan aktivitas: kepentingan sah untuk keamanan dan penelusuran kesalahan.</li>
  </ul>

  <h2>Pembayaran</h2>
  <p>NitiWarga tidak menerima, menyimpan, atau meneruskan uang. Pembayaran dilakukan langsung antara warga dan pengurus, lalu dicatat di aplikasi.</p>

  <h2>Siapa yang bisa melihat</h2>
  <ul>
    <li>Pengurus RT melihat data RT-nya sendiri.</li>
    <li>Pengurus RW hanya melihat nama RT, angka rekap, dan setoran. Nama warga dan tunggakan per rumah tidak dikirim.</li>
    <li>Pengelola aplikasi dapat mengakses data bila diperlukan untuk perawatan atau membantu pengguna.</li>
  </ul>
  <p>Saat pengurus mengirim struk lewat WhatsApp, nomor dan isi pesan diteruskan ke WhatsApp. Struk dibuka lewat tautan acak yang berlaku 60 hari, berisi nomor rumah, nama warga, tagihan, dan pembayaran; siapa pun yang memegang tautan itu bisa melihatnya. Laporan yang disalin atau dibagikan pengurus berada di luar kendali aplikasi.</p>

  <p>Data tiap RT dan RW dipisahkan, dan tidak bisa dicari oleh umum. Data hanya dibagikan kepada penyedia infrastruktur, bila diwajibkan hukum, atau dengan persetujuan Anda.</p>

  <h2>Penyimpanan di perangkat</h2>
  <p>Aplikasi menyimpan sesi masuk dan berkas aplikasi di peramban agar tetap masuk dan bisa dipasang di HP. Kami tidak memakai cookie iklan atau analitik. Layanan masuk Google mengikuti kebijakan Google.</p>

  <h2>Tempat penyimpanan</h2>
  <p>Data disimpan di layanan Google Firebase. Database dan proses server berada di Jakarta. Data akun masuk dikelola Google dan dapat diproses di luar Indonesia.</p>

  <h2>Berapa lama</h2>
  <p>Data disimpan selama RT atau RW memakai aplikasi. Pengurus dapat menghapus nama dan nomor HP warga yang pindah lewat menu Daftar rumah. Catatan keuangan tetap disimpan agar laporan kas tidak berubah.</p>
  <p>Untuk menghapus akun pengurus atau seluruh data RT atau RW, pemilik mengirim permintaan ke {{ EMAIL_PRIVASI }} dari email yang dipakai masuk.</p>

  <h2>Hak Anda</h2>
  <p>Anda dapat meminta melihat, memperbaiki, atau menghapus data pribadi, menarik persetujuan, membatasi pemrosesan, atau menyampaikan keberatan. Permintaan ditanggapi dalam batas waktu yang diatur UU Pelindungan Data Pribadi. Warga bisa menghubungi pengurus RT, atau kami di {{ EMAIL_PRIVASI }}.</p>

  <h2>Keamanan</h2>
  <p>Akses dibatasi menurut keanggotaan dan koneksi memakai enkripsi. Bila terjadi kebocoran data, kami memberi tahu pihak yang terdampak sesuai ketentuan perundang-undangan.</p>

  <h2>Data anak</h2>
  <p>Aplikasi ini ditujukan untuk pengurus yang sudah dewasa. Data anak tidak diperlukan, jadi jangan memasukkannya.</p>

  <h2>Perubahan</h2>
  <p>Perubahan kebijakan ini ditampilkan di halaman ini beserta tanggal berlakunya.</p>
</template>
