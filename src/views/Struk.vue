<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { httpsCallable } from 'firebase/functions'
import { ArrowDownTrayIcon } from '@heroicons/vue/24/outline'
import { functions } from '../firebase'
import { hariIni, namaBulan, rupiah } from '../lib/kas'
import { barisStruk, caraBayar, tanggal } from '../lib/struk'
import { bagikanPdf } from '../lib/pdf'
import { kecilkanFoto } from '../lib/foto'

const token = useRoute().params.token
const s = ref(null)
const galat = ref('')

const bersih = (e) => e.message.replace(/\s*\[\d{3}\]$/, '')
const form = reactive({ amount: 0, date: hariIni(), image: '' })
const kirim = ref(false)
const salah = ref('')

async function muat() {
  s.value = (await httpsCallable(functions, 'getReceipt')({ token })).data
  form.amount = s.value.total
}
onMounted(() => muat().catch((e) => { galat.value = bersih(e) || 'Struk tidak bisa dimuat.' }))

async function pilihFoto(e) {
  salah.value = form.image = ''
  const file = e.target.files[0]
  if (!file) return
  try {
    form.image = await kecilkanFoto(file)
  } catch {
    salah.value = 'Foto tidak bisa dibaca. Coba tangkapan layar (screenshot) buktinya.'
  }
}

async function kirimBukti() {
  if (!form.image) {
    salah.value = 'Pilih foto bukti dulu.'
    return
  }
  kirim.value = true
  salah.value = ''
  try {
    await httpsCallable(functions, 'sendProof')({ token, ...form })
    form.image = ''
    await muat()
  } catch (e) {
    salah.value = bersih(e) || 'Gagal mengirim.'
  } finally {
    kirim.value = false
  }
}
const KATEGORI = ['Lampu/listrik', 'Kebersihan/sampah', 'Keamanan', 'Air', 'Jalan/saluran', 'Lainnya']
const STATUS = { new: 'Diterima', progress: 'Diproses', done: 'Selesai' }
const lapor = reactive({ category: KATEGORI[0], text: '', image: '' })
const galatLapor = ref('')
const terkirim = ref(false)

async function pilihFotoLaporan(e) {
  galatLapor.value = lapor.image = ''
  const file = e.target.files[0]
  if (!file) return
  try {
    lapor.image = await kecilkanFoto(file)
  } catch {
    galatLapor.value = 'Foto tidak bisa dibaca.'
  }
}

async function kirimLaporan() {
  kirim.value = true
  galatLapor.value = ''
  terkirim.value = false
  try {
    await httpsCallable(functions, 'sendReport')({ token, ...lapor })
    Object.assign(lapor, { text: '', image: '' })
    terkirim.value = true
    await muat()
  } catch (e) {
    galatLapor.value = bersih(e) || 'Gagal mengirim.'
  } finally {
    kirim.value = false
  }
}
const unduh = () => bagikanPdf(barisStruk(s.value), `struk-${s.value.rumah.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`)
</script>

<template>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <p v-else-if="!s">Memuat…</p>
  <template v-else>
    <h1>{{ s.nama }}</h1>
    <div v-if="s.alamat" class="ket">{{ s.alamat }}</div>
    <p>Rumah <strong>{{ s.rumah }}</strong> {{ s.warga }}<br /><span class="ket">Keadaan per {{ tanggal(s.tanggal) }}</span></p>

    <div class="kartu">
      <strong>{{ s.total ? 'Tagihan belum lunas' : 'Tidak ada tunggakan' }}</strong>
      <template v-for="t in s.tagihan" :key="t.period">
        <div class="rinci"><span>{{ namaBulan(t.period) }}</span><b>{{ rupiah(t.sisa) }}</b></div>
        <div v-for="i in t.rincian" :key="i.nama" class="rinci ket"><span>{{ i.nama }}</span><span>{{ rupiah(i.sisa) }}</span></div>
      </template>
      <div v-if="s.total" class="rinci total"><span>Total</span><b>{{ rupiah(s.total) }}</b></div>
    </div>

    <div v-if="s.infoBayar && s.total" class="kartu">
      <strong>Cara membayar</strong>
      <div class="baris-teks">{{ s.infoBayar }}</div>
    </div>

    <div v-if="s.bukti?.status === 'pending'" class="kartu">
      <strong>Bukti {{ rupiah(s.bukti.amount) }} sedang diperiksa</strong>
      <div class="ket">Buka tautan ini lagi nanti untuk melihat hasilnya.</div>
    </div>
    <template v-else>
      <p v-if="s.bukti?.status === 'rejected'" class="galat">Bukti {{ rupiah(s.bukti.amount) }} ditolak{{ s.bukti.reason ? `: ${s.bukti.reason}` : '.' }}</p>
      <form v-if="s.total" class="kartu" @submit.prevent="kirimBukti">
        <strong>Sudah transfer? Kirim buktinya</strong>
        <label>Nominal (Rp)<input v-model.number="form.amount" type="number" min="1" :max="s.total" step="1" required /></label>
        <label>Tanggal transfer<input v-model="form.date" type="date" :max="hariIni()" required /></label>
        <label>Foto bukti<input type="file" accept="image/*" @change="pilihFoto" /></label>
        <img v-if="form.image" :src="form.image" alt="Pratinjau bukti" class="bukti" />
        <p v-if="salah" class="galat">{{ salah }}</p>
        <button :disabled="kirim">{{ kirim ? 'Mengirim…' : 'Kirim bukti' }}</button>
        <p class="ket">Foto hanya dilihat pengurus keuangan RT dan dihapus setelah diperiksa.</p>
      </form>
    </template>

    <div v-if="s.pembayaran.length" class="kartu">
      <strong>Pembayaran terakhir</strong>
      <template v-for="(p, n) in s.pembayaran" :key="n">
        <div class="rinci"><span>{{ tanggal(p.date) }}<small>{{ caraBayar(p.method) }}</small></span><b>{{ rupiah(p.amount) }}</b></div>
        <div v-for="i in p.rincian" :key="i.nama" class="rinci ket"><span>{{ i.nama }}</span><span>{{ rupiah(i.amount) }}</span></div>
      </template>
    </div>

    <form class="kartu" @submit.prevent="kirimLaporan">
      <strong>Lapor ke pengurus RT</strong>
      <label>Jenis<select v-model="lapor.category"><option v-for="k in KATEGORI" :key="k">{{ k }}</option></select></label>
      <label>Apa yang terjadi?<textarea v-model.trim="lapor.text" rows="3" minlength="10" maxlength="500" required placeholder="Lampu jalan depan rumah A 5 mati sejak kemarin" /></label>
      <label>Foto (boleh kosong)<input :key="terkirim" type="file" accept="image/*" @change="pilihFotoLaporan" /></label>
      <img v-if="lapor.image" :src="lapor.image" alt="Pratinjau foto" class="bukti" />
      <p v-if="galatLapor" class="galat">{{ galatLapor }}</p>
      <p v-if="terkirim">Laporan terkirim.</p>
      <button :disabled="kirim">Kirim laporan</button>
    </form>
    <div v-for="(l, n) in s.laporan" :key="n" class="kartu">
      <span class="status" :class="l.status">{{ STATUS[l.status] }}</span>
      <strong>{{ l.category }}</strong> · {{ tanggal(l.date) }}
      <div>{{ l.text }}</div>
      <div v-if="l.reply" class="ket">Balasan pengurus: {{ l.reply }}</div>
    </div>

    <button @click="unduh"><ArrowDownTrayIcon class="ikon" /> Unduh PDF</button>
    <p class="redup">Keadaan darurat? Hubungi 112 atau petugas setempat, jangan lewat formulir ini.</p>
    <p class="redup">NitiWarga tidak menerima pembayaran. Bayar langsung ke pengurus RT.</p>
  </template>
</template>
