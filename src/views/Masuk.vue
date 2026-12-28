<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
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
  <h1>NitiWarga</h1>
  <p>Urusan warga, tertata.</p>
  <button @click="masuk">Masuk dengan Google</button>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <p><RouterLink to="/privasi">Kebijakan privasi</RouterLink></p>
</template>
