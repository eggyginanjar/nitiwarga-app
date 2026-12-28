<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, deleteDoc, doc, getDoc, getDocs } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { hariIni, namaBulan, rupiah } from '../lib/kas'

const orgId = useRoute().params.orgId
const koleksi = collection(db, 'orgs', orgId, 'expenses')
const kategori = ['Keamanan', 'Kebersihan', 'Perbaikan', 'Kegiatan', 'Sosial', 'Lainnya']
const form = reactive({ date: hariIni(), category: 'Kebersihan', amount: null, note: '' })
const daftar = ref([])
const terkunci = ref('')
const kirim = ref(false)
const galat = ref('')
const pesan = ref('')
let idBaru = crypto.randomUUID()

const urut = computed(() => [...daftar.value].sort((a, b) => b.date.localeCompare(a.date)))

async function muat() {
  try {
    terkunci.value = (await getDoc(doc(db, 'orgs', orgId))).data().closedUntil ?? ''
    daftar.value = (await getDocs(koleksi)).docs.map((d) => ({ id: d.id, ...d.data() }))
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  }
}
onMounted(muat)

async function simpan() {
  kirim.value = true
  galat.value = pesan.value = ''
  try {
    const { data } = await httpsCallable(functions, 'recordExpense')({ orgId, expenseId: idBaru, ...form })
    pesan.value = `Tersimpan di buku ${namaBulan(data.period)}.`
    idBaru = crypto.randomUUID()
    Object.assign(form, { amount: null, note: '' })
    await muat()
  } catch (e) {
    galat.value = e.message || 'Gagal menyimpan.'
  } finally {
    kirim.value = false
  }
}

async function hapus(e) {
  if (!confirm(`Hapus pengeluaran ${e.category} ${rupiah(e.amount)}?`)) return
  galat.value = ''
  try {
    await deleteDoc(doc(koleksi, e.id))
    await muat()
  } catch {
    galat.value = 'Tidak bisa dihapus.'
  }
}
</script>

<template>
  <RouterLink to="/">← Beranda</RouterLink>
  <h1>Pengeluaran</h1>
  <form class="kartu" @submit.prevent="simpan">
    <label>Tanggal<input v-model="form.date" type="date" :max="hariIni()" required /></label>
    <label>Kategori<select v-model="form.category"><option v-for="k in kategori" :key="k">{{ k }}</option></select></label>
    <label>Nominal (Rp)<input v-model.number="form.amount" type="number" min="1" step="1" required /></label>
    <label>Keterangan<input v-model.trim="form.note" maxlength="200" /></label>
    <button :disabled="kirim">{{ kirim ? 'Menyimpan…' : 'Simpan pengeluaran' }}</button>
  </form>
  <p v-if="pesan">{{ pesan }}</p>
  <p v-if="galat" class="galat">{{ galat }}</p>
  <div v-for="e in urut" :key="e.id" class="kartu">
    <strong>{{ e.category }}</strong> · {{ rupiah(e.amount) }}
    <div>{{ e.date }} {{ e.note }}</div>
    <div>Buku {{ namaBulan(e.period) }}</div>
    <button v-if="!e.source && e.period > terkunci" class="sekunder" @click="hapus(e)">Hapus</button>
  </div>
</template>
