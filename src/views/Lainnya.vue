<script setup>
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { signOut } from 'firebase/auth'
import {
  ArrowLeftStartOnRectangleIcon, ArrowsRightLeftIcon, CalendarDaysIcon, ChevronRightIcon,
  HomeModernIcon, LinkIcon, PlusCircleIcon, ShieldCheckIcon,
} from '@heroicons/vue/24/outline'
import { auth } from '../firebase'
import { kosongkanOrg, muatOrg, orgAktif } from '../lib/org'

const router = useRouter()
const org = computed(orgAktif)
onMounted(muatOrg)

const daftar = computed(() => {
  const o = org.value
  const hasil = []
  if (o?.type === 'rt') {
    hasil.push({ nama: 'Daftar rumah', ket: 'Warga, iuran, dan rumah kosong', ke: `/rt/${o.id}/rumah`, ikon: HomeModernIcon })
    if (o.parentRwId) hasil.push({ nama: 'Setoran ke RW', ket: o.parentRwName, ke: `/rt/${o.id}/setoran`, ikon: ArrowsRightLeftIcon })
    hasil.push({ nama: 'Hubungan RW', ket: o.parentRwId ? 'Sudah terhubung' : 'Gabung dengan kode undangan', ke: `/rt/${o.id}/rw`, ikon: LinkIcon })
  }
  if (o) hasil.push({ nama: 'Tanggal tutup buku', ket: 'Batas periode kas', ke: `/atur/${o.id}`, ikon: CalendarDaysIcon })
  hasil.push({ nama: 'Tambah RT / RW', ke: '/setup', ikon: PlusCircleIcon })
  hasil.push({ nama: 'Kebijakan privasi', ke: '/privasi', ikon: ShieldCheckIcon })
  return hasil
})

async function keluar() {
  await signOut(auth)
  kosongkanOrg()
  router.push('/masuk')
}
</script>

<template>
  <h1>Lainnya</h1>
  <RouterLink v-for="m in daftar" :key="m.ke" :to="m.ke" class="baris">
    <component :is="m.ikon" class="ikon" />
    <span>{{ m.nama }}<small v-if="m.ket">{{ m.ket }}</small></span>
    <ChevronRightIcon class="ikon panah" />
  </RouterLink>
  <button class="sekunder" @click="keluar"><ArrowLeftStartOnRectangleIcon class="ikon" /> Keluar</button>
  <p class="redup">{{ auth.currentUser?.email }}</p>
</template>
