<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { HomeModernIcon } from '@heroicons/vue/24/outline'
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth'
import { auth } from '../firebase'

const router = useRouter()
const galat = ref('')

async function masuk() {
  galat.value = ''
  try {
    await signInWithPopup(auth, new GoogleAuthProvider())
    router.push('/')
  } catch {
    galat.value = 'Gagal masuk. Coba lagi.'
  }
}
</script>

<template>
  <div class="kartu kosong">
    <HomeModernIcon class="ikon-besar" />
    <h1>NitiWarga</h1>
    <p>Urusan warga, tertata.</p>
    <button @click="masuk">Masuk dengan Google</button>
    <p v-if="galat" class="galat">{{ galat }}</p>
  </div>
  <p class="redup"><RouterLink to="/privasi">Kebijakan privasi</RouterLink></p>
</template>
