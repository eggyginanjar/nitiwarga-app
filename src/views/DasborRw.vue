<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, doc, getDoc, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { hariIni, namaBulan, rupiah } from '../lib/kas'
import { rekapRw, teksRekapRw } from '../lib/rw'
import { periodeBuku } from '../../functions/period.js'

const orgId = useRoute().params.orgId
const period = ref(hariIni().slice(0, 7))
const data = ref(null)
const kode = ref('')
const pesan = ref('')
const galat = ref('')
const kirim = ref(false)

const rekap = computed(() => rekapRw(period.value, data.value.rts, data.value.rtReports))

async function muat() {
  const ambil = async (nama) => (await getDocs(collection(db, 'orgs', orgId, nama))).docs.map((d) => ({ id: d.id, ...d.data() }))
  galat.value = ''
  try {
    const org = (await getDoc(doc(db, 'orgs', orgId))).data()
    const [rts, rtReports] = await Promise.all(['rts', 'rtReports'].map(ambil))
    if (!data.value) period.value = periodeBuku(hariIni(), org.cutoffDay ?? 0)
    data.value = { org, rts, rtReports }
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  }
}
onMounted(muat)

async function undang() {
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    kode.value = (await httpsCallable(functions, 'createRwInvite')({ orgId })).data.code
  } catch (e) {
    galat.value = e.message || 'Gagal membuat kode.'
  } finally {
    kirim.value = false
  }
}

async function salin(teks) {
  await navigator.clipboard.writeText(teks)
  pesan.value = 'Disalin.'
}
</script>

<template>
  <RouterLink to="/">← Beranda</RouterLink>
  <h1>Dasbor RW</h1>
  <p v-if="pesan">{{ pesan }}</p>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <template v-if="data">
    <button :disabled="kirim" @click="undang">Undang RT</button>
    <div v-if="kode" class="kartu">
      Kode untuk satu RT, berlaku 7 hari:
      <h2>{{ kode }}</h2>
      <button class="sekunder" @click="salin(kode)">Salin kode</button>
    </div>

    <label>Bulan<input v-model="period" type="month" required /></label>
    <button class="sekunder" @click="muat">Muat ulang</button>
    <template v-if="period">
      <p v-if="!rekap.baris.length">Belum ada RT yang bergabung.</p>
      <template v-else>
        <div class="kartu">
          <strong>{{ namaBulan(period) }}</strong> · {{ rekap.sudah }} dari {{ rekap.baris.length }} RT tutup bulan
          <div>Pemasukan: {{ rupiah(rekap.total.income) }}</div>
          <div>Pengeluaran: {{ rupiah(rekap.total.expense) }}</div>
          <h2>Saldo gabungan: {{ rupiah(rekap.total.closingBalance) }}</h2>
        </div>
        <div v-for="b in rekap.baris" :key="b.id" class="kartu">
          <strong>{{ b.name }}</strong>
          <template v-if="b.laporan">
            <div>Saldo: {{ rupiah(b.laporan.closingBalance) }}</div>
            <div>Masuk {{ rupiah(b.laporan.income) }} · Keluar {{ rupiah(b.laporan.expense) }}</div>
            <div>{{ b.laporan.paidCount }} dari {{ b.laporan.paidCount + b.laporan.unpaidCount }} rumah lunas</div>
          </template>
          <div v-else>Belum tutup bulan</div>
        </div>
        <button @click="salin(teksRekapRw(data.org.name, period, rekap))">Salin rekap untuk WhatsApp</button>
      </template>
    </template>
  </template>
</template>
