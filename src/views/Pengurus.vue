<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { collection, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { auth, db, functions } from '../firebase'
import { muatOrg, NAMA_PERAN } from '../lib/org'

const orgId = useRoute().params.orgId
const router = useRouter()
const saya = auth.currentUser.uid
const daftar = ref([])
const peranBaru = ref('bendahara')
const kode = ref('')
const kirim = ref(false)
const galat = ref('')
const pemilik = computed(() => daftar.value.find((m) => m.id === saya)?.role === 'owner')
const nama = (m) => m.name || m.email || (m.id === saya ? auth.currentUser.email : 'Penanggung jawab')

const muat = async () => {
  daftar.value = (await getDocs(collection(db, 'orgs', orgId, 'members'))).docs.map((d) => ({ id: d.id, ...d.data() }))
}
onMounted(() => muat().catch(() => { galat.value = 'Data tidak bisa dimuat.' }))

async function jalankan(aksi) {
  kirim.value = true
  galat.value = ''
  try {
    await aksi()
  } catch (e) {
    galat.value = e.message.replace(/\s*\[\d{3}\]$/, '') || 'Gagal.'
    await muat().catch(() => {})
  } finally {
    kirim.value = false
  }
}
const panggil = async (fn, data) => (await httpsCallable(functions, fn)({ orgId, ...data })).data

const undang = () => jalankan(async () => {
  kode.value = (await panggil('inviteMember', { role: peranBaru.value })).code
  await muat()
})
const salin = () => navigator.clipboard.writeText(kode.value)
const ubah = (m, e) => jalankan(async () => {
  await panggil('manageMember', { targetUid: m.id, action: 'role', role: e.target.value })
  await muat()
})
const serahkan = (m) => jalankan(async () => {
  if (!confirm(`Jadikan ${nama(m)} penanggung jawab? Peran Anda berubah menjadi Ketua (hanya melihat).`)) return
  await panggil('manageMember', { targetUid: m.id, action: 'transfer' })
  await Promise.all([muat(), muatOrg()])
})
const keluarkan = (m) => jalankan(async () => {
  const diri = m.id === saya
  if (!confirm(diri ? 'Keluar dari kepengurusan ini?' : `Keluarkan ${nama(m)}?`)) return
  await panggil('manageMember', { targetUid: m.id, action: 'remove' })
  if (diri) {
    await muatOrg()
    router.push('/')
  } else {
    await muat()
  }
})
</script>

<template>
  <h1>Pengurus</h1>
  <p v-if="galat" class="galat">{{ galat }}</p>

  <div v-for="m in daftar" :key="m.id" class="kartu">
    <strong>{{ nama(m) }}</strong><span v-if="m.id === saya"> (Anda)</span>
    <div v-if="m.name && m.email" class="ket">{{ m.email }}</div>
    <label v-if="pemilik && m.role !== 'owner'">Peran
      <select :value="m.role" :disabled="kirim" @change="ubah(m, $event)">
        <option value="bendahara">Bendahara</option>
        <option value="sekretaris">Sekretaris</option>
        <option value="ketua">Ketua</option>
      </select>
    </label>
    <div v-else>{{ NAMA_PERAN[m.role] }}</div>
    <button v-if="pemilik && m.id !== saya" class="sekunder" :disabled="kirim" @click="serahkan(m)">Serahkan tanggung jawab</button>
    <button v-if="m.role !== 'owner' && (pemilik || m.id === saya)" class="sekunder" :disabled="kirim" @click="keluarkan(m)">
      {{ m.id === saya ? 'Keluar dari kepengurusan' : 'Keluarkan' }}
    </button>
  </div>

  <template v-if="pemilik">
    <h2>Undang pengurus</h2>
    <label>Peran
      <select v-model="peranBaru" @change="kode = ''">
        <option value="bendahara">Bendahara (catat uang dan data rumah)</option>
        <option value="sekretaris">Sekretaris (data rumah)</option>
        <option value="ketua">Ketua (hanya melihat)</option>
      </select>
    </label>
    <button :disabled="kirim" @click="undang">Buat kode undangan</button>
    <div v-if="kode" class="kartu">
      Kode untuk satu orang, berlaku 7 hari:
      <h2>{{ kode }}</h2>
      <p>Penerima masuk ke NitiWarga dengan akun Google sendiri, lalu buka Gabung sebagai pengurus.</p>
      <button class="sekunder" @click="salin">Salin kode</button>
    </div>
  </template>
</template>
