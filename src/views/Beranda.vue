<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { signOut } from 'firebase/auth'
import { collection, collectionGroup, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { ringkasanRumah, rupiah, saldoKas } from '../lib/kas'

const router = useRouter()
const daftar = ref([])
const ringkas = ref({})
const memuat = ref(true)
const galat = ref('')

const isi = async (ref) => (await getDocs(ref)).docs.map((d) => ({ id: d.id, ...d.data() }))

async function muatRingkasan(org) {
  const sub = (nama) => collection(db, 'orgs', org.id, nama)
  try {
    const [rekap, keluar] = await Promise.all([isi(sub('summaries')), isi(sub('expenses'))])
    const hasil = { saldo: saldoKas(org.openingBalance, rekap, keluar) }
    if (org.type === 'rt') {
      const [rumah, terbuka] = await Promise.all([
        isi(sub('houses')),
        isi(query(sub('invoices'), where('status', 'in', ['unpaid', 'partial']))),
      ])
      Object.assign(hasil, { jumlahRumah: rumah.length, ...ringkasanRumah(rumah, terbuka) })
    } else {
      hasil.menunggu = (await isi(query(sub('contributions'), where('status', '==', 'pending')))).length
    }
    ringkas.value[org.id] = hasil
  } catch {
    ringkas.value[org.id] = { gagal: true }
  }
}

onMounted(async () => {
  try {
    const q = query(collectionGroup(db, 'members'), where('uid', '==', auth.currentUser.uid))
    const anggota = await getDocs(q)
    const orgs = await Promise.all(anggota.docs.map((m) => getDoc(doc(db, 'orgs', m.ref.parent.parent.id))))
    daftar.value = orgs.map((o) => ({ id: o.id, ...o.data() }))
    daftar.value.forEach(muatRingkasan)
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  } finally {
    memuat.value = false
  }
})

const buka = (path) => router.push(path)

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
      <p v-if="!ringkas[org.id]">Menghitung…</p>
      <p v-else-if="ringkas[org.id].gagal" class="galat">Ringkasan tidak bisa dimuat.</p>
      <template v-else>
        <div class="angka">{{ rupiah(ringkas[org.id].saldo) }}</div>
        <div>Saldo kas</div>
        <div v-if="org.type === 'rt'">{{ ringkas[org.id].lunas }} rumah lunas · {{ ringkas[org.id].belum }} belum</div>
        <div v-else>{{ ringkas[org.id].menunggu }} setoran menunggu konfirmasi</div>
      </template>

      <template v-if="org.type === 'rt'">
        <button v-if="ringkas[org.id]?.jumlahRumah === 0" @click="buka(`/rt/${org.id}/rumah`)">Mulai: tambah daftar rumah</button>
        <button v-else @click="buka(`/rt/${org.id}/tagihan`)">Catat pembayaran</button>
        <div class="menu">
          <button class="sekunder" @click="buka(`/rt/${org.id}/rumah`)">Daftar rumah</button>
          <button class="sekunder" @click="buka(`/rt/${org.id}/pengeluaran`)">Pengeluaran</button>
          <button class="sekunder" @click="buka(`/rt/${org.id}/laporan`)">Laporan</button>
          <button v-if="org.parentRwId" class="sekunder" @click="buka(`/rt/${org.id}/setoran`)">Setoran ke RW</button>
          <button class="sekunder" @click="buka(`/rt/${org.id}/rw`)">{{ org.parentRwId ? 'Hubungan RW' : 'Gabung ke RW' }}</button>
          <button class="sekunder" @click="buka(`/atur/${org.id}`)">Tutup buku</button>
        </div>
      </template>

      <template v-else>
        <button @click="buka(`/rw/${org.id}`)">Dasbor RW</button>
        <div class="menu">
          <button class="sekunder" @click="buka(`/rw/${org.id}/setoran`)">Setoran RT</button>
          <button class="sekunder" @click="buka(`/rw/${org.id}/pengeluaran`)">Pengeluaran</button>
          <button class="sekunder" @click="buka(`/atur/${org.id}`)">Tutup buku</button>
        </div>
      </template>
    </div>
    <button class="sekunder" @click="buka('/setup')">Buat RT / RW</button>
  </template>
  <button class="sekunder" @click="keluar">Keluar</button>
  <p><RouterLink to="/privasi">Kebijakan privasi</RouterLink></p>
</template>
