<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase'
import { muatOrg, NAMA_PERAN, pilihOrg } from '../lib/org'

const router = useRouter()
const code = ref('')
const calon = ref(null)
const kirim = ref(false)
const galat = ref('')

async function gabung(preview) {
  kirim.value = true
  galat.value = ''
  try {
    const { data } = await httpsCallable(functions, 'joinOrg')({ code: code.value, preview })
    if (preview) {
      calon.value = data
    } else {
      await muatOrg()
      pilihOrg(data.orgId)
      router.push('/')
    }
  } catch (e) {
    galat.value = e.message.replace(/\s*\[\d{3}\]$/, '') || 'Gagal.'
  } finally {
    kirim.value = false
  }
}
</script>

<template>
  <h1>Gabung sebagai pengurus</h1>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <form @submit.prevent="gabung(true)">
    <label>Kode undangan<input v-model.trim="code" required autocomplete="off" @input="calon = null" /></label>
    <button v-if="!calon" :disabled="kirim">Periksa kode</button>
    <div v-else class="kartu">
      Anda diundang ke <strong>{{ calon.name }}</strong> sebagai <strong>{{ NAMA_PERAN[calon.role] }}</strong>.
      <p>Nama dan email akun Google Anda akan terlihat oleh pengurus lain.</p>
      <button type="button" :disabled="kirim" @click="gabung(false)">Setuju dan gabung</button>
    </div>
  </form>
</template>
