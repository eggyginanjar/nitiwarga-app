<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { readSheet } from 'read-excel-file/browser'
import { db, functions } from '../firebase'
import { bacaBaris } from '../lib/impor'

const orgId = useRoute().params.orgId
const rumah = ref([])
const pratinjau = ref(null)
const pesan = ref('')
const galat = ref('')
const kirim = ref(false)

const urut = computed(() => [...rumah.value].sort((a, b) =>
  `${a.block} ${a.number}`.localeCompare(`${b.block} ${b.number}`, 'id', { numeric: true })))

async function muat() {
  try {
    const hasil = await getDocs(collection(db, 'orgs', orgId, 'houses'))
    rumah.value = hasil.docs.map((d) => ({ id: d.id, ...d.data() }))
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
</script>

<template>
  <RouterLink to="/">← Beranda</RouterLink>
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

  <p>{{ rumah.length }} rumah</p>
  <div v-for="r in urut" :key="r.id" class="kartu">
    <strong>{{ r.block }} {{ r.number }}</strong> {{ r.residentName }}
    <div>Iuran: Rp {{ r.duesAmount.toLocaleString('id-ID') }}</div>
  </div>
</template>
