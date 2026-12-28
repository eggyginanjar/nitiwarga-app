<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase'
import { muatOrg, pilihOrg } from '../lib/org'

const router = useRouter()
const form = reactive({ type: 'rt', name: '', alamat: '', dueDay: 10, defaultDues: 50000, openingBalance: 0 })
const kirim = ref(false)
const galat = ref('')

async function simpan() {
  kirim.value = true
  galat.value = ''
  try {
    const { data } = await httpsCallable(functions, 'createOrg')({ ...form })
    await muatOrg()
    pilihOrg(data.orgId)
    router.push('/')
  } catch (e) {
    galat.value = e.message.replace(/\s*\[\d{3}\]$/, '') || 'Gagal menyimpan.'
  } finally {
    kirim.value = false
  }
}
</script>

<template>
  <h1>Buat RT / RW</h1>
  <form @submit.prevent="simpan">
    <label>Tingkat
      <select v-model="form.type"><option value="rt">RT</option><option value="rw">RW</option></select>
    </label>
    <label>Nama<input v-model.trim="form.name" required minlength="3" maxlength="60" placeholder="RT 03 RW 05 Melati" /></label>
    <label>Alamat<textarea v-model.trim="form.alamat" rows="3" maxlength="200" placeholder="Perumahan, kelurahan, kecamatan, kota" /></label>
    <template v-if="form.type === 'rt'">
      <label>Iuran per bulan (Rp)<input v-model.number="form.defaultDues" type="number" min="0" step="1" required /></label>
      <label>Jatuh tempo (tanggal)<input v-model.number="form.dueDay" type="number" min="1" max="28" required /></label>
    </template>
    <label>Saldo awal (Rp)<input v-model.number="form.openingBalance" type="number" min="0" step="1" required /></label>
    <button :disabled="kirim">{{ kirim ? 'Menyimpan…' : 'Simpan' }}</button>
  </form>
  <p v-if="galat" class="galat">{{ galat }}</p>
</template>
