<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { doc, getDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { hariIni, namaBulan, rentang } from '../lib/kas'
import { periodeBuku } from '../../functions/period.js'

const orgId = useRoute().params.orgId
const org = ref(null)
const hari = ref(0)
const kirim = ref(false)
const pesan = ref('')
const galat = ref('')

const ikutRw = computed(() => org.value.type === 'rt' && !!org.value.parentRwId)
const berjalan = computed(() => periodeBuku(hariIni(), hari.value, org.value.closedUntil ?? ''))

onMounted(async () => {
  try {
    org.value = (await getDoc(doc(db, 'orgs', orgId))).data()
    hari.value = org.value.cutoffDay ?? 0
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  }
})

async function simpan() {
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    await httpsCallable(functions, 'setCutoff')({ orgId, cutoffDay: hari.value })
    pesan.value = 'Tersimpan.'
  } catch (e) {
    galat.value = e.message || 'Gagal menyimpan.'
  } finally {
    kirim.value = false
  }
}
</script>

<template>
  <RouterLink to="/">← Beranda</RouterLink>
  <h1>Tanggal tutup buku</h1>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <form v-if="org" @submit.prevent="simpan">
    <p v-if="ikutRw">Diatur oleh {{ org.parentRwName }}.</p>
    <label>Tutup buku setiap
      <select v-model.number="hari" :disabled="ikutRw">
        <option :value="0">Akhir bulan</option>
        <option v-for="n in 28" :key="n" :value="n">Tanggal {{ n }}</option>
      </select>
    </label>
    <div class="kartu">Periode berjalan: <strong>{{ namaBulan(berjalan) }}</strong><div>{{ rentang(berjalan, hari) }}</div></div>
    <p>Transaksi setelah tanggal tutup buku masuk ke periode berikutnya. Periode yang sudah ditutup tidak berubah.</p>
    <p v-if="org.type === 'rw'">Semua RT yang bergabung mengikuti tanggal ini.</p>
    <button v-if="!ikutRw" :disabled="kirim">{{ kirim ? 'Menyimpan…' : 'Simpan' }}</button>
    <p v-if="pesan">{{ pesan }}</p>
  </form>
</template>
