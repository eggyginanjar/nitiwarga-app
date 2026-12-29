<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { httpsCallable } from 'firebase/functions'
import { ArrowDownTrayIcon } from '@heroicons/vue/24/outline'
import { functions } from '../firebase'
import { namaBulan, rupiah } from '../lib/kas'
import { barisStruk, caraBayar, tanggal } from '../lib/struk'
import { bagikanPdf } from '../lib/pdf'

const token = useRoute().params.token
const s = ref(null)
const galat = ref('')

onMounted(async () => {
  try {
    s.value = (await httpsCallable(functions, 'getReceipt')({ token })).data
  } catch (e) {
    galat.value = e.message.replace(/\s*\[\d{3}\]$/, '') || 'Struk tidak bisa dimuat.'
  }
})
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

    <div v-if="s.pembayaran.length" class="kartu">
      <strong>Pembayaran terakhir</strong>
      <template v-for="(p, n) in s.pembayaran" :key="n">
        <div class="rinci"><span>{{ tanggal(p.date) }}<small>{{ caraBayar(p.method) }}</small></span><b>{{ rupiah(p.amount) }}</b></div>
        <div v-for="i in p.rincian" :key="i.nama" class="rinci ket"><span>{{ i.nama }}</span><span>{{ rupiah(i.amount) }}</span></div>
      </template>
    </div>

    <button @click="unduh"><ArrowDownTrayIcon class="ikon" /> Unduh PDF</button>
    <p class="redup">NitiWarga tidak menerima pembayaran. Bayar langsung ke pengurus RT.</p>
  </template>
</template>
