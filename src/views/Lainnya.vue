<script setup>
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { signOut } from 'firebase/auth'
import {
  ArrowLeftStartOnRectangleIcon, ArrowsRightLeftIcon, BuildingOffice2Icon, CalendarDaysIcon, ChevronRightIcon, KeyIcon, MegaphoneIcon, Squares2X2Icon, UserGroupIcon,
  HomeModernIcon, LinkIcon, PlusCircleIcon, ShieldCheckIcon,
} from '@heroicons/vue/24/outline'
import { auth } from '../firebase'
import { bolehUang, kosongkanOrg, muatOrg, NAMA_PERAN, orgAktif } from '../lib/org'

const router = useRouter()
const org = computed(orgAktif)
onMounted(muatOrg)

const daftar = computed(() => {
  const o = org.value
  const hasil = []
  const pemilik = o?.peran === 'owner'
  if (o) {
    hasil.push({ nama: 'Pengurus', ket: NAMA_PERAN[o.peran], ke: `/pengurus/${o.id}`, ikon: UserGroupIcon })
    hasil.push({ nama: `Profil ${o.type.toUpperCase()}`, ket: o.alamat || 'Alamat belum diisi', ke: `/profil/${o.id}`, ikon: BuildingOffice2Icon })
  }
  if (o?.type === 'rt') {
    hasil.push({ nama: 'Daftar rumah', ket: 'Warga, iuran, dan rumah kosong', ke: `/rt/${o.id}/rumah`, ikon: HomeModernIcon })
    hasil.push({ nama: 'Laporan warga', ket: 'Lampu, sampah, keamanan, dan lainnya', ke: `/rt/${o.id}/warga`, ikon: MegaphoneIcon })
    if (bolehUang(o)) hasil.push({ nama: 'Komponen iuran', ket: 'Keamanan, sampah, kematian, dan lainnya', ke: `/rt/${o.id}/komponen`, ikon: Squares2X2Icon })
    if (o.parentRwId) hasil.push({ nama: 'Setoran ke RW', ket: o.parentRwName, ke: `/rt/${o.id}/setoran`, ikon: ArrowsRightLeftIcon })
    if (pemilik) hasil.push({ nama: 'Hubungan RW', ket: o.parentRwId ? 'Sudah terhubung' : 'Gabung dengan kode undangan', ke: `/rt/${o.id}/rw`, ikon: LinkIcon })
  }
  if (pemilik) hasil.push({ nama: 'Tanggal tutup buku', ket: 'Batas periode kas', ke: `/atur/${o.id}`, ikon: CalendarDaysIcon })
  hasil.push({ nama: 'Gabung sebagai pengurus', ket: 'Pakai kode undangan', ke: '/gabung', ikon: KeyIcon })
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
