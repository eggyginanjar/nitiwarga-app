<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { hariIni, namaBulan, rupiah } from '../lib/kas'
import { hitungSetoran } from '../../functions/period.js'

const orgId = useRoute().params.orgId
const bulan = ref(hariIni().slice(0, 7))
const data = ref(null)
const nominal = reactive({})
const pesan = ref('')
const galat = ref('')
const kirim = ref(false)

const baris = computed(() => data.value.rts
  .filter((r) => r.status === 'active')
  .sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }))
  .map((r) => {
    const milik = data.value.contributions.filter((s) => s.rtId === r.id)
    return { ...r, ...hitungSetoran(milik, r.tarif, bulan.value), daftar: milik.filter((s) => s.forPeriod === bulan.value) }
  }))
// yang menunggu ditampilkan semua bulan, agar tidak ada yang terlewat
const menunggu = computed(() => data.value.contributions.filter((s) => s.status === 'pending'))

async function muat() {
  const ambil = async (nama) => (await getDocs(collection(db, 'orgs', orgId, nama))).docs.map((d) => ({ id: d.id, ...d.data() }))
  try {
    const [rts, contributions] = await Promise.all(['rts', 'contributions'].map(ambil))
    data.value = { rts, contributions }
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  }
}
onMounted(muat)

async function panggil(nama, isi, berhasil) {
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    await httpsCallable(functions, nama)({ orgId, ...isi })
    pesan.value = berhasil
    await muat()
  } catch (e) {
    galat.value = e.message || 'Gagal.'
  } finally {
    kirim.value = false
  }
}

const simpanNominal = (r) =>
  panggil('setContributionDue', { rtId: r.id, amount: nominal[r.id], from: bulan.value }, `Nominal ${r.name} disimpan.`)

function putuskan(s, action, tanya) {
  if (!confirm(`${tanya} ${s.rtName} ${rupiah(s.amount)}?`)) return
  panggil('reviewContribution', { contributionId: s.id, action }, 'Tersimpan.')
}
</script>

<template>
  <RouterLink :to="`/rw/${orgId}`">← Dasbor RW</RouterLink>
  <h1>Setoran RT</h1>
  <p v-if="pesan">{{ pesan }}</p>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <template v-if="data">
    <template v-if="menunggu.length">
      <h2>Menunggu konfirmasi</h2>
      <div v-for="s in menunggu" :key="s.id" class="kartu">
        <strong>{{ s.rtName }}</strong> · {{ rupiah(s.amount) }}
        <div>{{ s.date }} · {{ s.method === 'cash' ? 'Tunai' : 'Transfer' }} · iuran {{ namaBulan(s.forPeriod) }}</div>
        <button :disabled="kirim" @click="putuskan(s, 'confirm', 'Uang sudah diterima dari')">Konfirmasi</button>
        <button class="sekunder" :disabled="kirim" @click="putuskan(s, 'reject', 'Tolak setoran')">Tolak</button>
      </div>
    </template>

    <label>Iuran bulan<input v-model="bulan" type="month" required /></label>
    <p v-if="!baris.length">Belum ada RT yang bergabung.</p>
    <div v-for="r in baris" :key="r.id" class="kartu">
      <strong>{{ r.name }}</strong>
      <div>Kewajiban {{ rupiah(r.tagihan) }} · Diterima {{ rupiah(r.diterima) }} · Kurang {{ rupiah(r.kurang) }}</div>
      <form @submit.prevent="simpanNominal(r)">
        <label>Nominal mulai {{ namaBulan(bulan) }} (Rp)
          <input v-model.number="nominal[r.id]" type="number" min="0" step="1" required :placeholder="String(r.tagihan)" />
        </label>
        <button class="sekunder" :disabled="kirim">Simpan nominal</button>
      </form>
      <div v-for="s in r.daftar.filter((x) => x.status === 'confirmed')" :key="s.id">
        {{ s.date }} · {{ rupiah(s.amount) }}
        <button class="sekunder" :disabled="kirim" @click="putuskan(s, 'cancel', 'Batalkan konfirmasi')">Batalkan konfirmasi</button>
      </div>
    </div>
  </template>
</template>
