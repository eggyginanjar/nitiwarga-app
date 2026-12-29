<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { doc, getDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { muatOrg } from '../lib/org'

const orgId = useRoute().params.orgId
const komponen = ref([])
const tersimpan = ref([])
const kasSetoran = ref('umum')
const terhubungRw = ref(false)
const kirim = ref(false)
const pesan = ref('')
const galat = ref('')

async function muat() {
  const org = (await getDoc(doc(db, 'orgs', orgId))).data()
  komponen.value = (org.komponen ?? []).map((k) => ({ ...k }))
  tersimpan.value = (org.komponen ?? []).map((k) => k.id)
  kasSetoran.value = org.kasSetoran ?? 'umum'
  terhubungRw.value = !!org.parentRwId
}
onMounted(() => muat().catch(() => { galat.value = 'Data tidak bisa dimuat.' }))

const tambah = () => komponen.value.push({ nama: '', nominal: 0, saldoAwal: 0, aktif: true })

async function simpan() {
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    await httpsCallable(functions, 'setComponents')({ orgId, komponen: komponen.value, kasSetoran: kasSetoran.value })
    await Promise.all([muat(), muatOrg()])
    pesan.value = 'Tersimpan. Buka Tagihan lalu tekan Buat tagihan bulan ini untuk memakainya.'
  } catch (e) {
    galat.value = e.message.replace(/\s*\[\d{3}\]$/, '') || 'Gagal menyimpan.'
  } finally {
    kirim.value = false
  }
}
</script>

<template>
  <h1>Komponen iuran</h1>
  <p>Setiap komponen punya kas sendiri. Uang yang sudah ada tetap di Kas Umum.</p>
  <form @submit.prevent="simpan">
    <div v-for="(k, i) in komponen" :key="k.id ?? i" class="kartu">
      <label>Nama<input v-model.trim="k.nama" required minlength="2" maxlength="30" placeholder="Keamanan" /></label>
      <label>Iuran per bulan (Rp)<input v-model.number="k.nominal" type="number" min="0" step="1" required /></label>
      <label>Saldo awal, dipindah dari Kas Umum (Rp)<input v-model.number="k.saldoAwal" type="number" min="0" step="1" required /></label>
      <label v-if="tersimpan.includes(k.id)" class="centang"><input v-model="k.aktif" type="checkbox" /> Masih ditagihkan</label>
      <button v-else type="button" class="sekunder" @click="komponen.splice(i, 1)">Batalkan</button>
    </div>
    <button v-if="komponen.length < 8" type="button" class="sekunder" @click="tambah">Tambah komponen</button>
    <label v-if="terhubungRw">Setoran ke RW diambil dari
      <select v-model="kasSetoran">
        <option value="umum">Kas Umum</option>
        <option v-for="k in komponen.filter((x) => x.id)" :key="k.id" :value="k.id">{{ k.nama }}</option>
      </select>
    </label>
    <button v-if="komponen.length" :disabled="kirim">{{ kirim ? 'Menyimpan…' : 'Simpan' }}</button>
  </form>
  <p v-if="pesan">{{ pesan }}</p>
  <p v-if="galat" class="galat">{{ galat }}</p>
</template>
