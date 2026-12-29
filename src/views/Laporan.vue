<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, doc, getDoc, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { hariIni, laporanBulan, namaBulan, rentang, rupiah, teksLaporan } from '../lib/kas'
import { buatGambar } from '../lib/gambar'
import { kasBulan } from '../../functions/funds.js'
import { periodeBuku } from '../../functions/period.js'

const orgId = useRoute().params.orgId
const period = ref(hariIni().slice(0, 7))
const data = ref(null)
const pesan = ref('')
const galat = ref('')
const kirim = ref(false)

const laporan = computed(() => laporanBulan(period.value, data.value.org.openingBalance, data.value.summaries, data.value.expenses))
const kas = computed(() => (data.value.org.komponen?.length
  ? kasBulan(data.value.org, data.value.summaries, data.value.expenses, period.value) : []))
const ditutup = computed(() => period.value <= (data.value.org.closedUntil ?? ''))
const tagihan = computed(() => data.value.invoices.filter((t) => t.period === period.value))
// bulan yang sudah ditutup memakai angka saat ditutup
const snapshot = computed(() => data.value.summaries.find((r) => r.id === period.value && r.closedAt))
const hariTutup = computed(() => snapshot.value?.cutoffDay ?? data.value.org.cutoffDay ?? 0)
const lunas = computed(() => snapshot.value?.paidCount ?? tagihan.value.filter((t) => t.status === 'paid').length)
const total = computed(() => snapshot.value ? snapshot.value.paidCount + snapshot.value.unpaidCount : tagihan.value.length)
const teks = computed(() => teksLaporan(data.value.org.name, period.value, laporan.value, lunas.value, total.value, hariTutup.value, kas.value))
const rumah = (id) => {
  const r = data.value.houses.find((h) => h.id === id)
  return r ? `${r.block} ${r.number}` : id
}
const pembayaran = computed(() => data.value.payments.filter((p) => p.period === period.value && p.status === 'approved'))

async function muat() {
  const ambil = async (nama) => (await getDocs(collection(db, 'orgs', orgId, nama))).docs.map((d) => ({ id: d.id, ...d.data() }))
  try {
    const org = (await getDoc(doc(db, 'orgs', orgId))).data()
    const [summaries, expenses, invoices, payments, houses] =
      await Promise.all(['summaries', 'expenses', 'invoices', 'payments', 'houses'].map(ambil))
    // buka periode buku yang sedang berjalan
    if (!data.value) period.value = periodeBuku(hariIni(), org.cutoffDay ?? 0, org.closedUntil ?? '')
    data.value = { org, summaries, expenses, invoices, payments, houses }
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  }
}
onMounted(muat)

async function salin() {
  await navigator.clipboard.writeText(teks.value)
  pesan.value = 'Teks disalin. Tempel di grup WhatsApp.'
}

async function bagikan() {
  const file = new File([await buatGambar(teks.value)], `laporan-${period.value}.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {})
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  URL.revokeObjectURL(a.href)
}

async function tutup() {
  const tanya = `Tutup ${namaBulan(period.value)}? Bulan ini dan sebelumnya akan dikunci dan tidak bisa dibuka lagi.`
    + (data.value.org.parentRwId ? ` Angka rekap dikirim ke ${data.value.org.parentRwName}.` : '')
  if (!confirm(tanya)) return
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    const { data: hasil } = await httpsCallable(functions, 'closeMonth')({ orgId, period: period.value })
    pesan.value = hasil.terkirimKeRw ? 'Bulan ditutup dan rekap dikirim ke RW.' : 'Bulan ditutup.'
    await muat()
  } catch (e) {
    galat.value = e.message || 'Gagal menutup bulan.'
  } finally {
    kirim.value = false
  }
}

async function batalkan(p) {
  if (!confirm(`Batalkan pembayaran ${rumah(p.houseId)} ${rupiah(p.amount)}?`)) return
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    await httpsCallable(functions, 'cancelPayment')({ orgId, paymentId: p.id })
    pesan.value = 'Pembayaran dibatalkan.'
    await muat()
  } catch (e) {
    galat.value = e.message || 'Gagal membatalkan.'
  } finally {
    kirim.value = false
  }
}
</script>

<template>
  <h1>Laporan</h1>
  <p v-if="pesan">{{ pesan }}</p>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <template v-if="data">
    <label>Bulan<input v-model="period" type="month" required /></label>
    <template v-if="period">
      <div class="kartu">
        <strong>{{ namaBulan(period) }}</strong>
        <div>{{ rentang(period, hariTutup) }}</div>
        <div>Saldo awal: {{ rupiah(laporan.awal) }}</div>
        <div>Pemasukan: {{ rupiah(laporan.masuk) }}</div>
        <div>Pengeluaran: {{ rupiah(laporan.keluar) }}</div>
        <h2>Saldo akhir: {{ rupiah(laporan.akhir) }}</h2>
        <div>{{ lunas }} dari {{ total }} rumah lunas</div>
        <div v-if="ditutup"><strong>Sudah ditutup</strong></div>
      </div>
      <div v-if="kas.length" class="kartu">
        <strong>Saldo per kas</strong>
        <div v-for="k in kas" :key="k.id" class="rinci">
          <span>{{ k.nama }}<small>masuk {{ rupiah(k.masuk) }} · keluar {{ rupiah(k.keluar) }}</small></span>
          <b>{{ rupiah(k.akhir) }}</b>
        </div>
      </div>
      <button @click="salin">Salin teks untuk WhatsApp</button>
      <button class="sekunder" @click="bagikan">Bagikan / unduh gambar</button>
      <button v-if="!ditutup" class="sekunder" :disabled="kirim" @click="tutup">Tutup bulan</button>

      <h2>Pembayaran diterima</h2>
      <p>Daftar ini hanya untuk pengurus dan tidak ikut dibagikan.</p>
      <div v-for="p in pembayaran" :key="p.id" class="kartu">
        <strong>{{ rumah(p.houseId) }}</strong> · {{ rupiah(p.amount) }} · {{ p.method === 'cash' ? 'Tunai' : 'Transfer' }}
        <button v-if="!ditutup" class="sekunder" :disabled="kirim" @click="batalkan(p)">Batalkan</button>
      </div>
      <p v-if="!pembayaran.length">Belum ada pembayaran.</p>
    </template>
  </template>
</template>
