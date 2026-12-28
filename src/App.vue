<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowsRightLeftIcon, BanknotesIcon, ChartBarIcon, DocumentChartBarIcon,
  EllipsisHorizontalCircleIcon, HomeIcon, ReceiptPercentIcon,
} from '@heroicons/vue/24/outline'
import { muatOrg, negara, orgAktif, pilihOrg } from './lib/org'

const route = useRoute()
const router = useRouter()
const kerangka = computed(() => route.meta.publik !== true)
const aktif = computed(orgAktif)

watch(() => route.fullPath, async () => {
  if (!kerangka.value || !route.matched.length) return
  if (!negara.dimuat) await muatOrg()
  if (route.params.orgId) pilihOrg(route.params.orgId)
}, { immediate: true })

const menu = computed(() => {
  const o = aktif.value
  if (!o) return []
  const lain = { nama: 'Lainnya', ke: '/lainnya', ikon: EllipsisHorizontalCircleIcon }
  if (o.type === 'rw') {
    return [
      { nama: 'Beranda', ke: '/', ikon: HomeIcon },
      { nama: 'Rekap RT', ke: `/rw/${o.id}`, ikon: ChartBarIcon },
      { nama: 'Setoran', ke: `/rw/${o.id}/setoran`, ikon: ArrowsRightLeftIcon },
      { nama: 'Kas keluar', ke: `/rw/${o.id}/pengeluaran`, ikon: BanknotesIcon },
      lain,
    ]
  }
  return [
    { nama: 'Beranda', ke: '/', ikon: HomeIcon },
    { nama: 'Tagihan', ke: `/rt/${o.id}/tagihan`, ikon: ReceiptPercentIcon },
    { nama: 'Kas keluar', ke: `/rt/${o.id}/pengeluaran`, ikon: BanknotesIcon },
    { nama: 'Laporan', ke: `/rt/${o.id}/laporan`, ikon: DocumentChartBarIcon },
    lain,
  ]
})

function ganti(e) {
  pilihOrg(e.target.value)
  router.push('/')
}
</script>

<template>
  <header v-if="kerangka && aktif" class="atas">
    <span class="lencana">{{ aktif.type.toUpperCase() }}</span>
    <select v-if="negara.daftar.length > 1" :value="aktif.id" aria-label="Pilih RT atau RW" @change="ganti">
      <option v-for="o in negara.daftar" :key="o.id" :value="o.id">{{ o.name }}</option>
    </select>
    <strong v-else>{{ aktif.name }}</strong>
  </header>

  <main class="wadah" :class="{ bernavigasi: kerangka && aktif }">
    <p v-if="kerangka && aktif?.peran === 'ketua'" class="catatan">Anda masuk sebagai Ketua: hanya bisa melihat.</p>
    <p v-else-if="kerangka && aktif?.peran === 'sekretaris'" class="catatan">Anda masuk sebagai Sekretaris: uang dicatat oleh bendahara.</p>
    <RouterView :key="route.fullPath" />
  </main>

  <nav v-if="kerangka && menu.length" class="bawah" aria-label="Menu utama">
    <RouterLink v-for="m in menu" :key="m.ke" :to="m.ke">
      <component :is="m.ikon" class="ikon" />
      <span>{{ m.nama }}</span>
    </RouterLink>
  </nav>
</template>
