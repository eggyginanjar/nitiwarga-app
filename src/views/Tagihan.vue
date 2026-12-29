<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { nomorWA, tautanWA } from '../lib/wa'
import { barisStruk, pesanStruk } from '../lib/struk'
import { bagikanPdf } from '../lib/pdf'
import { bolehUang, muatOrg, orgAktif } from '../lib/org'
import { hariIni, saldoKas } from '../lib/kas'
import { kasBulan } from '../../functions/funds.js'

const orgId = useRoute().params.orgId
const org = ref(null)
const rumah = ref([])
const tagihan = ref([])
const rekap = ref([])
const pengeluaran = ref([])
const filter = ref('belum')
const form = reactive({ houseId: null, paymentId: '', amount: 0, method: 'cash' })
const memuat = ref(true)
const kirim = ref(false)
const pesan = ref('')
const galat = ref('')

const rupiah = (n) => 'Rp ' + n.toLocaleString('id-ID')
const bulan = (p) => new Date(`${p}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' })

const baris = computed(() => rumah.value.map((r) => {
  const kurang = tagihan.value.filter((t) => t.houseId === r.id && t.paidAmount < t.amount)
    .sort((a, b) => a.period.localeCompare(b.period))
  return { ...r, kurang, total: kurang.reduce((s, t) => s + t.amount - t.paidAmount, 0) }
}).filter((r) => r.active || r.total > 0).sort((a, b) => `${a.block} ${a.number}`.localeCompare(`${b.block} ${b.number}`, 'id', { numeric: true })))

const dikirimBulanIni = (r) => r.dikirim?.slice(0, 7) === hariIni().slice(0, 7)
const tanggalPendek = (t) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const tampil = computed(() => baris.value.filter((r) => {
  if (filter.value === 'lunas') return r.total === 0
  return r.total > 0 && (filter.value === 'belum' || !dikirimBulanIni(r))
}))
const saldo = computed(() => saldoKas(org.value?.openingBalance ?? 0, rekap.value, pengeluaran.value))
const kas = computed(() => (org.value?.komponen?.length ? kasBulan(org.value, rekap.value, pengeluaran.value) : []))
// sisa tagihan per komponen dari semua bulan yang belum lunas
function rincian(r) {
  const hasil = {}
  for (const t of r.kurang) {
    for (const i of t.items ?? []) {
      const sisa = i.amount - (t.paidItems?.[i.id] ?? 0)
      if (sisa > 0) hasil[i.nama] = (hasil[i.nama] ?? 0) + sisa
    }
  }
  return Object.entries(hasil).map(([nama, n]) => `${nama} ${rupiah(n)}`).join(', ')
}
const jumlahBelum = computed(() => baris.value.filter((r) => r.total > 0).length)

async function muat() {
  const ambil = async (nama) => (await getDocs(collection(db, 'orgs', orgId, nama))).docs.map((d) => ({ id: d.id, ...d.data() }))
  try {
    org.value = (await getDoc(doc(db, 'orgs', orgId))).data()
    ;[rumah.value, tagihan.value, rekap.value, pengeluaran.value] =
      await Promise.all([ambil('houses'), ambil('invoices'), ambil('summaries'), ambil('expenses')])
  } catch {
    galat.value = 'Data tidak bisa dimuat.'
  } finally {
    memuat.value = false
  }
}
const bukti = ref([])
async function muatBukti() {
  if (!bolehUang(orgAktif())) return
  const q = query(collection(db, 'orgs', orgId, 'proofs'), where('status', '==', 'pending'))
  bukti.value = (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }))
}
onMounted(async () => {
  await Promise.all([muat(), muatOrg()])
  await muatBukti().catch(() => { galat.value = 'Bukti transfer tidak bisa dimuat.' })
})
const namaRumah = (id) => {
  const r = rumah.value.find((x) => x.id === id)
  return r ? `${r.block} ${r.number} ${r.residentName}` : id
}
async function periksa(b, action) {
  let reason = ''
  if (action === 'reject') {
    reason = prompt('Alasan ditolak (terlihat oleh warga):', '')
    if (reason === null) return
  } else if (!confirm(`Sudah cek uang ${rupiah(b.amount)} masuk ke rekening? Akan dicatat sebagai pembayaran.`)) return
  await jalankan('reviewProof', { orgId, houseId: b.id, action, reason: reason.slice(0, 120) },
    () => (action === 'approve' ? 'Pembayaran tercatat.' : 'Bukti ditolak.'))
  await muatBukti()
}

async function jalankan(nama, data, sukses) {
  kirim.value = true
  pesan.value = galat.value = ''
  try {
    const hasil = await httpsCallable(functions, nama)(data)
    pesan.value = sukses(hasil.data)
    form.houseId = null
    await muat()
  } catch (e) {
    galat.value = e.message || 'Gagal. Coba lagi.'
  } finally {
    kirim.value = false
  }
}

const buat = () => jalankan('createInvoices', { orgId },
  (d) => (d.diperbarui ? `${d.dibuat} tagihan dibuat, ${d.diperbarui} diperbarui.` : d.dibuat ? `${d.dibuat} tagihan ${bulan(d.period)} dibuat.` : `Tagihan ${bulan(d.period)} sudah lengkap.`))

function bukaForm(r) {
  Object.assign(form, { houseId: r.id, paymentId: crypto.randomUUID(), amount: r.total, method: 'cash' })
}

const catat = () => jalankan('recordPayment', { orgId, ...form }, () => 'Pembayaran tercatat.')

// tombol WhatsApp berupa tautan biasa agar tidak diblokir peramban, jadi struk disiapkan dulu
const struk = ref(null)
async function siapkanStruk(r) {
  kirim.value = true
  pesan.value = galat.value = ''
  struk.value = null
  try {
    const { data } = await httpsCallable(functions, 'createReceiptLink')({ orgId, houseId: r.id })
    const isi = (await httpsCallable(functions, 'getReceipt')({ token: data.token })).data
    const url = `${location.origin}/struk/${data.token}`
    struk.value = { houseId: r.id, url, isi, wa: tautanWA(r.phone, pesanStruk(isi, url)) }
  } catch (e) {
    galat.value = e.message.replace(/\s*\[\d{3}\]$/, '') || 'Gagal membuat struk.'
  } finally {
    kirim.value = false
  }
}
const nomorBaru = ref('')
async function simpanNomor(r) {
  galat.value = ''
  if (!nomorWA(nomorBaru.value)) {
    galat.value = `Nomor HP rumah ${r.block} ${r.number} tidak dikenali. Contoh: 081234567890.`
    return
  }
  try {
    await updateDoc(doc(db, 'orgs', orgId, 'houses', r.id), { phone: nomorBaru.value })
    nomorBaru.value = ''
    await muat()
    // tautan dibuat ulang karena mengikuti nomor warga
    await siapkanStruk(rumah.value.find((x) => x.id === r.id))
  } catch {
    galat.value = 'Nomor tidak bisa disimpan.'
  }
}
// menandai saat tombol WhatsApp ditekan; aplikasi tidak bisa tahu pesannya benar-benar terkirim
async function tandaiDikirim(id) {
  const dikirim = hariIni()
  try {
    await updateDoc(doc(db, 'orgs', orgId, 'houses', id), { dikirim })
    const r = rumah.value.find((x) => x.id === id)
    if (r) r.dikirim = dikirim
  } catch {
    galat.value = 'Tanda sudah dikirim tidak bisa disimpan.'
  }
}
const unduh = () => bagikanPdf(barisStruk(struk.value.isi), `struk-${struk.value.isi.rumah.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`)
const salin = async () => {
  await navigator.clipboard.writeText(struk.value.url)
  pesan.value = 'Tautan disalin.'
}
</script>

<template>
  <h1>Tagihan</h1>
  <p v-if="memuat">Memuat…</p>
  <template v-else>
    <div class="kartu">
      Saldo kas <h2>{{ rupiah(saldo) }}</h2>
      <div v-for="k in kas" :key="k.id" class="rinci"><span>{{ k.nama }}</span><b>{{ rupiah(k.akhir) }}</b></div>
      {{ baris.length - jumlahBelum }} lunas · {{ jumlahBelum }} belum
    </div>
    <button :disabled="kirim" @click="buat">Buat tagihan bulan ini</button>
    <p v-if="pesan">{{ pesan }}</p>
    <p v-if="galat" class="galat">{{ galat }}</p>
    <div v-for="b in bukti" :key="b.id" class="kartu menunggu">
      <strong>Bukti transfer: {{ namaRumah(b.id) }}</strong>
      <div>{{ rupiah(b.amount) }} · transfer {{ b.date }}</div>
      <img :src="b.image" alt="Bukti transfer" class="bukti" />
      <button :disabled="kirim" @click="periksa(b, 'approve')">Terima</button>
      <button class="sekunder" :disabled="kirim" @click="periksa(b, 'reject')">Tolak</button>
    </div>
    <label>Tampilkan
      <select v-model="filter"><option value="belum">Belum lunas</option><option value="belum-dikirim">Belum lunas, belum dikirimi bulan ini</option><option value="lunas">Tidak ada tunggakan</option></select>
    </label>

    <div v-for="r in tampil" :key="r.id" class="kartu">
      <strong>{{ r.block }} {{ r.number }}</strong> {{ r.residentName }}<span v-if="!r.active"> (kosong)</span>
      <div v-if="dikirimBulanIni(r)" class="terkirim">✓ Sudah dikirim {{ tanggalPendek(r.dikirim) }}</div>
      <template v-if="r.total > 0">
        <div>{{ rupiah(r.total) }} · {{ r.kurang.map((t) => bulan(t.period)).join(', ') }}</div>
        <div v-if="rincian(r)" class="ket">{{ rincian(r) }}</div>
        <form v-if="form.houseId === r.id" @submit.prevent="catat">
          <label>Nominal (Rp)<input v-model.number="form.amount" type="number" min="1" :max="r.total" step="1" required /></label>
          <label>Cara bayar
            <select v-model="form.method"><option value="cash">Tunai</option><option value="transfer">Transfer</option></select>
          </label>
          <button :disabled="kirim">{{ kirim ? 'Menyimpan…' : 'Simpan pembayaran' }}</button>
          <button type="button" class="sekunder" @click="form.houseId = null">Batal</button>
        </form>
        <template v-else>
          <button @click="bukaForm(r)">Catat bayar</button>
        </template>
      </template>
      <template v-if="bolehUang(orgAktif())">
        <button v-if="struk?.houseId !== r.id" class="sekunder" :disabled="kirim" @click="(nomorBaru = '', siapkanStruk(r))">Struk / kirim WhatsApp</button>
        <div v-else class="pilihan">
          <a v-if="nomorWA(r.phone)" class="tombol" :href="struk.wa" target="_blank" rel="noopener" @click="tandaiDikirim(r.id)">Kirim ke {{ r.phone }}</a>
          <form v-else @submit.prevent="simpanNomor(r)">
            <label>Nomor HP belum ada atau tidak dikenali<input v-model.trim="nomorBaru" type="tel" maxlength="20" pattern="[0-9+ \-]*" placeholder="081234567890" required /></label>
            <button>Simpan nomor</button>
          </form>
          <button type="button" class="sekunder" @click="unduh">Bagikan / unduh PDF</button>
          <button type="button" class="sekunder" @click="salin">Salin tautan</button>
          <p class="ket">Tautan berlaku 60 hari. Siapa pun yang memegangnya bisa melihat struk rumah ini.</p>
        </div>
      </template>
    </div>
    <p v-if="!tampil.length">Tidak ada rumah di daftar ini.</p>
  </template>
</template>
