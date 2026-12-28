<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { doc, getDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'

const orgId = useRoute().params.orgId
const org = ref(null)
const code = ref('')
const calon = ref('')
const hariRw = ref(0)
const kirim = ref(false)
const galat = ref('')

const muat = async () => { org.value = (await getDoc(doc(db, 'orgs', orgId))).data() }
onMounted(() => muat().catch(() => { galat.value = 'Data tidak bisa dimuat.' }))

async function jalankan(aksi) {
  kirim.value = true
  galat.value = ''
  try {
    await aksi()
  } catch (e) {
    galat.value = e.message || 'Gagal.'
  } finally {
    kirim.value = false
  }
}

const panggil = async (nama, data) => (await httpsCallable(functions, nama)({ orgId, ...data })).data

const periksa = () => jalankan(async () => {
  const hasil = await panggil('joinRw', { code: code.value, preview: true })
  calon.value = hasil.rwName
  hariRw.value = hasil.cutoffDay
})
const setuju = () => jalankan(async () => {
  await panggil('joinRw', { code: code.value })
  calon.value = code.value = ''
  await muat()
})
const keluar = () => jalankan(async () => {
  if (!confirm(`Keluar dari ${org.value.parentRwName}? Rekap berikutnya tidak lagi dikirim.`)) return
  await panggil('leaveRw')
  await muat()
})
</script>

<template>
  <RouterLink to="/">← Beranda</RouterLink>
  <h1>Hubungan RW</h1>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <template v-if="org?.parentRwId">
    <div class="kartu">Terhubung ke <strong>{{ org.parentRwName }}</strong></div>
    <button class="sekunder" :disabled="kirim" @click="keluar">Keluar dari RW</button>
  </template>
  <form v-else-if="org" @submit.prevent="periksa">
    <label>Kode undangan dari RW<input v-model.trim="code" required autocomplete="off" @input="calon = ''" /></label>
    <button v-if="!calon" :disabled="kirim">Periksa kode</button>
    <div v-else class="kartu">
      Undangan dari <strong>{{ calon }}</strong>
      <p>RW akan melihat saldo, pemasukan, pengeluaran, dan jumlah rumah lunas setiap kali Anda menutup bulan. Nama warga dan tunggakan per rumah tidak dikirim.</p>
      <p>Tanggal tutup buku mengikuti RW: <strong>{{ hariRw ? `tanggal ${hariRw}` : 'akhir bulan' }}</strong>.</p>
      <button type="button" :disabled="kirim" @click="setuju">Setuju dan gabung</button>
    </div>
  </form>
</template>
