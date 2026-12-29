<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { readSheet } from 'read-excel-file/browser'
import { db, functions } from '../firebase'
import { bacaBaris } from '../lib/impor'
import { komponenRumah } from '../../functions/funds.js'

const orgId = useRoute().params.orgId
const rumah = ref([])
const pratinjau = ref(null)
const pesan = ref('')
const galat = ref('')
const kirim = ref(false)
const kosong = () => ({ block: '', number: '', residentName: '', phone: '', duesAmount: null, arrearsMonths: 0 })
const tambah = ref(null)
const ubah = reactive({ id: null, residentName: '', phone: '', duesAmount: 0, bebas: [] })
const komponen = ref([])
const iuran = (r) => (komponen.value.length ? komponenRumah(komponen.value, r).reduce((s, k) => s + k.nominal, 0) : r.duesAmount)
const ikut = (id, e) => {
  ubah.bebas = e.target.checked ? ubah.bebas.filter((x) => x !== id) : [...ubah.bebas, id]
}
const cari = ref('')

const tersaring = computed(() => rumah.value.filter((r) =>
  `${r.block} ${r.number} ${r.residentName}`.toLowerCase().includes(cari.value.trim().toLowerCase())))
const urut = computed(() => [...tersaring.value].sort((a, b) =>
  `${a.block} ${a.number}`.localeCompare(`${b.block} ${b.number}`, 'id', { numeric: true })))

async function muat() {
  try {
    const hasil = await getDocs(collection(db, 'orgs', orgId, 'houses'))
    rumah.value = hasil.docs.map((d) => ({ id: d.id, ...d.data() }))
    komponen.value = (await getDoc(doc(db, 'orgs', orgId))).data().komponen ?? []
  } catch {
    galat.value = 'Daftar rumah tidak bisa dimuat.'
  }
}
onMounted(muat)

async function pilihFile(e) {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  pesan.value = galat.value = ''
  pratinjau.value = null
  try {
    pratinjau.value = bacaBaris(await readSheet(file))
  } catch (err) {
    galat.value = err.message.startsWith('Kolom') ? err.message : 'File tidak bisa dibaca. Pastikan formatnya .xlsx.'
  }
}

async function impor() {
  kirim.value = true
  galat.value = ''
  try {
    const { data } = await httpsCallable(functions, 'importHouses')({ orgId, rows: pratinjau.value.rows })
    pesan.value = `${data.ditambah} rumah ditambahkan, ${data.dilewati} dilewati karena sudah ada.`
    pratinjau.value = null
    await muat()
  } catch (err) {
    galat.value = err.message || 'Impor gagal.'
  } finally {
    kirim.value = false
  }
}

async function jalankan(aksi, berhasil) {
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    pesan.value = (await aksi()) ?? berhasil
    await muat()
    return true
  } catch (err) {
    galat.value = err.message || 'Gagal menyimpan.'
    return false
  } finally {
    kirim.value = false
  }
}

async function simpanBaru() {
  const baris = { ...tambah.value }
  // kosong berarti memakai iuran default RT
  if (baris.duesAmount === '' || baris.duesAmount === null) delete baris.duesAmount
  const ok = await jalankan(async () => {
    const { data } = await httpsCallable(functions, 'importHouses')({ orgId, rows: [baris] })
    if (!data.ditambah) throw new Error('Rumah dengan blok dan nomor itu sudah ada.')
    return 'Rumah ditambahkan.'
  })
  if (ok) tambah.value = null
}

function bukaUbah(r) {
  Object.assign(ubah, { id: r.id, residentName: r.residentName, phone: r.phone, duesAmount: r.duesAmount, bebas: [...(r.bebas ?? [])] })
}

const simpanRumah = (id, isi, berhasil) => jalankan(() => updateDoc(doc(db, 'orgs', orgId, 'houses', id), isi), berhasil)

async function simpanUbah() {
  const { id, ...isi } = ubah
  if (await simpanRumah(id, isi, 'Perubahan disimpan.')) ubah.id = null
}

async function hapusWarga(r) {
  if (!confirm(`Hapus nama dan nomor HP warga rumah ${r.block} ${r.number}? Riwayat kas dan tunggakan rumah tetap ada.`)) return
  if (await simpanRumah(r.id, { residentName: '', phone: '' }, 'Data warga dihapus.')) ubah.id = null
}

async function kelola(r, action, tanya) {
  if (!confirm(`${tanya} rumah ${r.block} ${r.number}?`)) return
  const ok = await jalankan(async () => {
    await httpsCallable(functions, 'manageHouse')({ orgId, houseId: r.id, action })
  }, 'Tersimpan.')
  if (ok) ubah.id = null
}
</script>

<template>
  <h1>Daftar rumah</h1>

  <div class="kartu">
    <a href="/template-rumah.xlsx" download>Unduh template Excel</a>
    <label>Pilih file .xlsx<input type="file" accept=".xlsx" @change="pilihFile" /></label>
  </div>

  <p v-if="pesan">{{ pesan }}</p>
  <p v-if="galat" class="galat">{{ galat }}</p>

  <div v-if="pratinjau" class="kartu">
    <strong>{{ pratinjau.rows.length }} rumah siap diimpor</strong>
    <ul v-if="pratinjau.galat.length" class="galat">
      <li v-for="g in pratinjau.galat" :key="g">{{ g }}</li>
    </ul>
    <p v-if="pratinjau.galat.length">Perbaiki baris di atas, lalu pilih file lagi.</p>
    <ul>
      <li v-for="(r, i) in pratinjau.rows.slice(0, 5)" :key="i">{{ r.block }} {{ r.number }} · {{ r.residentName }}</li>
    </ul>
    <button :disabled="kirim || !pratinjau.rows.length || pratinjau.galat.length" @click="impor">
      {{ kirim ? 'Mengimpor…' : 'Impor' }}
    </button>
  </div>

  <button v-if="!tambah" @click="tambah = kosong()">Tambah satu rumah</button>
  <form v-else class="kartu" @submit.prevent="simpanBaru">
    <label>Blok<input v-model.trim="tambah.block" maxlength="10" pattern="[A-Za-z0-9 \-]*" /></label>
    <label>Nomor<input v-model.trim="tambah.number" required maxlength="10" pattern="[A-Za-z0-9 \-]+" /></label>
    <label>Nama warga<input v-model.trim="tambah.residentName" maxlength="60" /></label>
    <label>Nomor HP<input v-model.trim="tambah.phone" type="tel" maxlength="20" pattern="[0-9+ \-]*" /></label>
    <label v-if="!komponen.length">Iuran per bulan (Rp)<input v-model.number="tambah.duesAmount" type="number" min="0" step="1" placeholder="Kosongkan untuk iuran default" /></label>
    <label>Tunggakan (bulan)<input v-model.number="tambah.arrearsMonths" type="number" min="0" max="12" step="1" required /></label>
    <button :disabled="kirim">Simpan rumah</button>
    <button type="button" class="sekunder" @click="tambah = null">Batal</button>
  </form>

  <p>{{ rumah.filter((r) => r.active).length }} rumah aktif dari {{ rumah.length }}</p>
  <label>Cari<input v-model="cari" type="search" placeholder="Blok, nomor, atau nama" /></label>
  <div v-for="r in urut" :key="r.id" class="kartu">
    <strong>{{ r.block }} {{ r.number }}</strong> {{ r.residentName }}<span v-if="!r.active"> (kosong)</span>
    <div>Iuran: Rp {{ iuran(r).toLocaleString('id-ID') }}</div>
    <button v-if="ubah.id !== r.id" class="sekunder" @click="bukaUbah(r)">Ubah</button>
    <form v-else @submit.prevent="simpanUbah">
      <label>Nama warga<input v-model.trim="ubah.residentName" maxlength="60" /></label>
      <label>Nomor HP<input v-model.trim="ubah.phone" type="tel" maxlength="20" pattern="[0-9+ \-]*" /></label>
      <fieldset v-if="komponen.length">
        <legend>Ikut iuran</legend>
        <label v-for="k in komponen.filter((x) => x.aktif !== false)" :key="k.id" class="centang">
          <input type="checkbox" :checked="!ubah.bebas.includes(k.id)" @change="ikut(k.id, $event)" />
          {{ k.nama }} (Rp {{ k.nominal.toLocaleString('id-ID') }})
        </label>
      </fieldset>
      <label v-else>Iuran per bulan (Rp)<input v-model.number="ubah.duesAmount" type="number" min="0" step="1" required /></label>
      <p>Iuran baru berlaku untuk tagihan yang dibuat sesudah ini.</p>
      <button :disabled="kirim">Simpan</button>
      <button type="button" class="sekunder" @click="ubah.id = null">Batal</button>
      <button v-if="r.active" type="button" class="sekunder" :disabled="kirim" @click="kelola(r, 'deactivate', 'Tandai kosong')">Tandai rumah kosong</button>
      <button v-else type="button" class="sekunder" :disabled="kirim" @click="kelola(r, 'activate', 'Aktifkan lagi')">Aktifkan lagi</button>
      <button type="button" class="sekunder" :disabled="kirim" @click="hapusWarga(r)">Hapus data warga</button>
      <button type="button" class="sekunder" :disabled="kirim" @click="kelola(r, 'delete', 'Hapus permanen')">Hapus rumah (salah input)</button>
    </form>
  </div>
</template>
