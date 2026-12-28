<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { signOut } from 'firebase/auth'
import { collectionGroup, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { auth, db } from '../firebase'

const router = useRouter()
const daftar = ref([])
const memuat = ref(true)
const galat = ref('')
const rupiah = (n) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)

onMounted(async () => {
  try {
    const q = query(collectionGroup(db, 'members'), where('uid', '==', auth.currentUser.uid))
    const anggota = await getDocs(q)
    const orgs = await Promise.all(anggota.docs.map((m) => getDoc(doc(db, 'orgs', m.ref.parent.parent.id))))
    daftar.value = orgs.map((o) => ({ id: o.id, ...o.data() }))
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  } finally {
    memuat.value = false
  }
})

async function keluar() {
  await signOut(auth)
  router.push('/masuk')
}
</script>

<template>
  <h1>Beranda</h1>
  <p v-if="memuat">Memuat…</p>
  <p v-else-if="galat" class="galat">{{ galat }}</p>
  <template v-else>
    <p v-if="!daftar.length">Belum ada RT atau RW.</p>
    <div v-for="org in daftar" :key="org.id" class="kartu">
      <strong>{{ org.name }}</strong> ({{ org.type.toUpperCase() }})
      <div>Saldo awal: {{ rupiah(org.openingBalance) }}</div>
      <button v-if="org.type === 'rt'" @click="router.push(`/rt/${org.id}/rumah`)">Daftar rumah</button>
      <button v-if="org.type === 'rt'" @click="router.push(`/rt/${org.id}/tagihan`)">Tagihan dan pembayaran</button>
      <button v-if="org.type === 'rt'" @click="router.push(`/rt/${org.id}/pengeluaran`)">Pengeluaran</button>
      <button v-if="org.type === 'rt'" @click="router.push(`/rt/${org.id}/laporan`)">Laporan</button>
      <button v-if="org.type === 'rt' && org.parentRwId" @click="router.push(`/rt/${org.id}/setoran`)">Setoran ke RW</button>
      <button v-if="org.type === 'rt'" class="sekunder" @click="router.push(`/rt/${org.id}/rw`)">
        {{ org.parentRwId ? `Terhubung ke ${org.parentRwName}` : 'Gabung ke RW' }}
      </button>
      <button v-if="org.type === 'rw'" @click="router.push(`/rw/${org.id}`)">Dasbor RW</button>
      <button class="sekunder" @click="router.push(`/atur/${org.id}`)">Tanggal tutup buku</button>
    </div>
    <button @click="router.push('/setup')">Buat RT / RW</button>
  </template>
  <button class="sekunder" @click="keluar">Keluar</button>
</template>
