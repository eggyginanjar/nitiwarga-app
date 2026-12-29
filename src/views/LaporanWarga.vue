<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { muatOrg, orgAktif } from '../lib/org'
import { tautanWA, nomorWA } from '../lib/wa'

const orgId = useRoute().params.orgId
const STATUS = { new: 'Baru', progress: 'Diproses', done: 'Selesai' }
const daftar = ref([])
const rumah = ref({})
const filter = ref('terbuka')
const balasan = ref({})
const memuat = ref(true)
const kirim = ref(false)
const galat = ref('')
const boleh = computed(() => ['owner', 'bendahara', 'sekretaris'].includes(orgAktif()?.peran))
const tampil = computed(() => daftar.value.filter((l) => (filter.value === 'terbuka' ? l.status !== 'done' : l.status === 'done'))
  .sort((a, b) => b.createdMs - a.createdMs))

async function muat() {
  const ambil = async (nama) => (await getDocs(collection(db, 'orgs', orgId, nama))).docs.map((d) => ({ id: d.id, ...d.data() }))
  const [laporan, rumahRt] = await Promise.all([ambil('reports'), ambil('houses')])
  daftar.value = laporan
  rumah.value = Object.fromEntries(rumahRt.map((r) => [r.id, r]))
  balasan.value = Object.fromEntries(laporan.map((l) => [l.id, l.reply]))
}
onMounted(async () => {
  try {
    await Promise.all([muat(), muatOrg()])
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  } finally {
    memuat.value = false
  }
})

async function ubah(l, status) {
  if (status === 'delete' && !confirm('Hapus laporan ini?')) return
  kirim.value = true
  galat.value = ''
  try {
    await httpsCallable(functions, 'updateReport')({ orgId, reportId: l.id, status, reply: balasan.value[l.id] ?? '' })
    await muat()
  } catch (e) {
    galat.value = e.message.replace(/\s*\[\d{3}\]$/, '') || 'Gagal.'
  } finally {
    kirim.value = false
  }
}
const namaRumah = (id) => {
  const r = rumah.value[id]
  return r ? `${r.block} ${r.number} ${r.residentName}` : 'Rumah dihapus'
}
const kabari = (l) => tautanWA(rumah.value[l.houseId].phone,
  `Laporan Anda (${l.category}) berstatus ${STATUS[l.status]}.${l.reply ? ` ${l.reply}` : ''}`)
</script>

<template>
  <h1>Laporan warga</h1>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <p v-if="memuat">Memuat…</p>
  <template v-else>
    <label>Tampilkan
      <select v-model="filter"><option value="terbuka">Belum selesai</option><option value="selesai">Selesai</option></select>
    </label>
    <div v-for="l in tampil" :key="l.id" class="kartu">
      <span class="status" :class="l.status">{{ STATUS[l.status] }}</span>
      <strong>{{ l.category }}</strong>
      <div class="ket">{{ namaRumah(l.houseId) }} · {{ l.date }}</div>
      <p>{{ l.text }}</p>
      <img v-if="l.image" :src="l.image" alt="Foto laporan" class="bukti" />
      <template v-if="boleh">
        <label>Balasan untuk warga<input v-model.trim="balasan[l.id]" maxlength="200" placeholder="Petugas datang besok pagi" /></label>
        <button v-if="l.status === 'new'" :disabled="kirim" @click="ubah(l, 'progress')">Tandai diproses</button>
        <button v-if="l.status !== 'done'" class="sekunder" :disabled="kirim" @click="ubah(l, 'done')">Tandai selesai</button>
        <button class="sekunder" :disabled="kirim" @click="ubah(l, 'delete')">Hapus</button>
        <p v-if="l.status !== 'new' && nomorWA(rumah[l.houseId]?.phone)"><a :href="kabari(l)" target="_blank" rel="noopener">Kabari lewat WhatsApp</a></p>
      </template>
      <div v-else-if="l.reply" class="ket">Balasan: {{ l.reply }}</div>
    </div>
    <p v-if="!tampil.length">Belum ada laporan di daftar ini.</p>
  </template>
</template>
