<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { doc, getDoc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { muatOrg, orgAktif } from '../lib/org'

const orgId = useRoute().params.orgId
const org = ref(null)
const alamat = ref('')
const pesan = ref('')
const galat = ref('')

onMounted(async () => {
  try {
    await muatOrg()
    org.value = (await getDoc(doc(db, 'orgs', orgId))).data()
    alamat.value = org.value.alamat ?? ''
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  }
})

async function simpan() {
  pesan.value = galat.value = ''
  try {
    await updateDoc(doc(db, 'orgs', orgId), { alamat: alamat.value })
    await muatOrg()
    pesan.value = 'Tersimpan.'
  } catch {
    galat.value = 'Gagal menyimpan.'
  }
}
</script>

<template>
  <h1>Profil</h1>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <form v-if="org" @submit.prevent="simpan">
    <div class="kartu"><strong>{{ org.name }}</strong></div>
    <label>Alamat
      <textarea v-model.trim="alamat" rows="3" maxlength="200" :readonly="orgAktif()?.peran !== 'owner'" placeholder="Perumahan, kelurahan, kecamatan, kota" />
    </label>
    <button v-if="orgAktif()?.peran === 'owner'">Simpan</button>
    <p v-if="pesan">{{ pesan }}</p>
  </form>
</template>
