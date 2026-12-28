<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { collection, doc, getDoc, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { hariIni, namaBulan, rupiah } from '../lib/kas'
import { hitungSetoran } from '../../functions/period.js'

const orgId = useRoute().params.orgId
const bulan = ref(hariIni().slice(0, 7))
const form = reactive({ amount: null, date: hariIni(), method: 'transfer' })
const org = ref(null)
const daftar = ref([])
const pesan = ref('')
const galat = ref('')
const kirim = ref(false)
let idBaru = crypto.randomUUID()
const STATUS = { pending: 'Menunggu konfirmasi RW', confirmed: 'Diterima', rejected: 'Ditolak', cancelled: 'Dibatalkan' }

const milikRw = computed(() => daftar.value.filter((s) => s.rwId === org.value.parentRwId))
const hitung = computed(() => hitungSetoran(milikRw.value, org.value.setoranTarif, bulan.value))
const riwayat = computed(() => milikRw.value.filter((s) => s.forPeriod === bulan.value).sort((a, b) => b.date.localeCompare(a.date)))
watch(() => org.value && hitung.value.kurang, (kurang) => { form.amount = kurang || null })

async function muat() {
  try {
    const data = (await getDoc(doc(db, 'orgs', orgId))).data()
    daftar.value = (await getDocs(collection(db, 'orgs', orgId, 'setoran'))).docs.map((d) => ({ id: d.id, ...d.data() }))
    org.value = data
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  }
}
onMounted(muat)

async function lapor() {
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    await httpsCallable(functions, 'submitContribution')({ orgId, setoranId: idBaru, forPeriod: bulan.value, ...form })
    idBaru = crypto.randomUUID()
    pesan.value = 'Terkirim. Menunggu konfirmasi RW.'
    await muat()
  } catch (e) {
    galat.value = e.message || 'Gagal mengirim.'
  } finally {
    kirim.value = false
  }
}
</script>

<template>
  <RouterLink to="/">← Beranda</RouterLink>
  <h1>Setoran ke RW</h1>
  <p v-if="pesan">{{ pesan }}</p>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <template v-if="org">
    <label>Iuran bulan<input v-model="bulan" type="month" required /></label>
    <div class="kartu">
      <div>Kewajiban: {{ rupiah(hitung.tagihan) }}</div>
      <div>Diterima RW: {{ rupiah(hitung.diterima) }}</div>
      <div>Menunggu konfirmasi: {{ rupiah(hitung.menunggu) }}</div>
      <h2>Kurang: {{ rupiah(hitung.kurang) }}</h2>
    </div>
    <p v-if="!hitung.tagihan">RW belum menentukan nominal untuk bulan ini.</p>
    <form v-else-if="hitung.kurang" class="kartu" @submit.prevent="lapor">
      <label>Nominal disetor (Rp)<input v-model.number="form.amount" type="number" min="1" :max="hitung.kurang" step="1" required /></label>
      <label>Tanggal setor<input v-model="form.date" type="date" :max="hariIni()" required /></label>
      <label>Cara<select v-model="form.method"><option value="transfer">Transfer</option><option value="cash">Tunai</option></select></label>
      <button :disabled="kirim">{{ kirim ? 'Mengirim…' : 'Sudah setor' }}</button>
    </form>
    <div v-for="s in riwayat" :key="s.id" class="kartu">
      <strong>{{ rupiah(s.amount) }}</strong> · {{ s.date }}
      <div>{{ namaBulan(s.forPeriod) }} · {{ STATUS[s.status] }}</div>
    </div>
  </template>
</template>
