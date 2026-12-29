<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { collection, getDocs, query, where } from 'firebase/firestore'
import {
  ArrowRightIcon, ArrowsRightLeftIcon, BanknotesIcon, ChartBarIcon, ClockIcon,
  DocumentChartBarIcon, HomeModernIcon, MegaphoneIcon, PlusIcon, ReceiptPercentIcon,
} from '@heroicons/vue/24/outline'
import { db } from '../firebase'
import { ringkasanRumah, rupiah, saldoKas } from '../lib/kas'
import { kasBulan } from '../../functions/funds.js'
import { bolehUang, muatOrg, negara, orgAktif } from '../lib/org'

const router = useRouter()
const org = computed(orgAktif)
const data = ref(null)
const galat = ref('')
const MAKS_KOTAK = 60

const isi = async (ref) => (await getDocs(ref)).docs.map((d) => ({ id: d.id, ...d.data() }))

async function muatRingkasan(o) {
  data.value = null
  galat.value = ''
  if (!o) return
  const sub = (nama) => collection(db, 'orgs', o.id, nama)
  try {
    const [rekap, keluar] = await Promise.all([isi(sub('summaries')), isi(sub('expenses'))])
    const hasil = { saldo: saldoKas(o.openingBalance, rekap, keluar), kas: o.komponen?.length ? kasBulan(o, rekap, keluar) : [] }
    if (o.type === 'rt') {
      const [rumah, terbuka] = await Promise.all([
        isi(sub('houses')),
        isi(query(sub('invoices'), where('status', 'in', ['unpaid', 'partial']))),
      ])
      Object.assign(hasil, { jumlahRumah: rumah.length, ...ringkasanRumah(rumah, terbuka) })
      hasil.laporanBaru = (await isi(query(sub('reports'), where('status', '==', 'new')))).length
      if (bolehUang(o)) hasil.bukti = (await isi(query(sub('proofs'), where('status', '==', 'pending')))).length
    } else {
      hasil.menunggu = (await isi(query(sub('contributions'), where('status', '==', 'pending')))).length
      hasil.jumlahRt = (await isi(sub('rts'))).filter((r) => r.status === 'active').length
    }
    if (org.value?.id === o.id) data.value = hasil
  } catch {
    galat.value = 'Ringkasan tidak bisa dimuat.'
  }
}

onMounted(muatOrg)
watch(() => org.value?.id, () => muatRingkasan(org.value), { immediate: true })

const aksi = computed(() => semuaAksi(org.value).filter((a) => bolehUang(org.value) || !a.nama.startsWith('Catat')))

function semuaAksi(o) {
  if (o.type === 'rw') {
    return [
      { nama: 'Rekap RT', ke: `/rw/${o.id}`, ikon: ChartBarIcon },
      { nama: 'Setoran RT', ke: `/rw/${o.id}/setoran`, ikon: ArrowsRightLeftIcon },
      { nama: 'Catat keluar', ke: `/rw/${o.id}/pengeluaran`, ikon: BanknotesIcon },
    ]
  }
  return [
    { nama: 'Catat bayar', ke: `/rt/${o.id}/tagihan`, ikon: ReceiptPercentIcon },
    { nama: 'Catat keluar', ke: `/rt/${o.id}/pengeluaran`, ikon: BanknotesIcon },
    { nama: 'Laporan', ke: `/rt/${o.id}/laporan`, ikon: DocumentChartBarIcon },
    { nama: 'Rumah', ke: `/rt/${o.id}/rumah`, ikon: HomeModernIcon },
  ]
}
</script>

<template>
  <p v-if="negara.galat || galat" class="galat">{{ negara.galat || galat }}</p>
  <p v-if="!negara.dimuat">Memuat…</p>

  <div v-else-if="!org" class="kartu kosong">
    <HomeModernIcon class="ikon-besar" />
    <h1>Selamat datang</h1>
    <p>Buat RT atau RW untuk mulai mencatat kas.</p>
    <button @click="router.push('/setup')"><PlusIcon class="ikon" /> Buat RT / RW</button>
    <button class="sekunder" @click="router.push('/gabung')">Saya punya kode pengurus</button>
    <p class="redup"><RouterLink to="/lainnya">Keluar dan menu lainnya</RouterLink></p>
  </div>

  <template v-else>
    <section class="utama">
      <div class="label-utama">Saldo kas {{ org.name }}</div>
      <div v-if="org.alamat" class="label-utama">{{ org.alamat }}</div>
      <div class="saldo">{{ data ? rupiah(data.saldo) : 'Menghitung…' }}</div>

      <template v-if="data && org.type === 'rt' && data.lunas + data.belum > 0">
        <div v-if="data.lunas + data.belum <= MAKS_KOTAK" class="peta" aria-hidden="true">
          <i v-for="n in data.lunas + data.belum" :key="n" :class="{ isi: n <= data.lunas }" />
        </div>
        <div v-else class="batang" aria-hidden="true"><i :style="{ width: `${(100 * data.lunas) / (data.lunas + data.belum)}%` }" /></div>
        <div>{{ data.lunas }} rumah lunas · {{ data.belum }} belum</div>
      </template>
      <div v-else-if="data && org.type === 'rw'">{{ data.jumlahRt }} RT bergabung</div>
    </section>

    <div v-if="data?.kas.length" class="kartu">
      <div v-for="k in data.kas" :key="k.id" class="rinci"><span>{{ k.nama }}</span><b>{{ rupiah(k.akhir) }}</b></div>
    </div>

    <button v-if="data?.jumlahRumah === 0" @click="router.push(`/rt/${org.id}/rumah`)">
      <PlusIcon class="ikon" /> Mulai: tambah daftar rumah
    </button>

    <RouterLink v-if="data?.menunggu" :to="`/rw/${org.id}/setoran`" class="pemberitahuan">
      <ClockIcon class="ikon" />
      <span>{{ data.menunggu }} setoran menunggu konfirmasi</span>
      <ArrowRightIcon class="ikon" />
    </RouterLink>

    <RouterLink v-if="data?.bukti" :to="`/rt/${org.id}/tagihan`" class="pemberitahuan">
      <ClockIcon class="ikon" />
      <span>{{ data.bukti }} bukti transfer perlu diperiksa</span>
      <ArrowRightIcon class="ikon" />
    </RouterLink>

    <RouterLink v-if="data?.laporanBaru" :to="`/rt/${org.id}/warga`" class="pemberitahuan">
      <MegaphoneIcon class="ikon" />
      <span>{{ data.laporanBaru }} laporan warga baru</span>
      <ArrowRightIcon class="ikon" />
    </RouterLink>

    <div class="aksi">
      <RouterLink v-for="a in aksi" :key="a.ke" :to="a.ke">
        <span class="bulat"><component :is="a.ikon" class="ikon" /></span>
        {{ a.nama }}
      </RouterLink>
    </div>

    <RouterLink v-if="org.type === 'rt' && org.parentRwId" :to="`/rt/${org.id}/setoran`" class="baris">
      <ArrowsRightLeftIcon class="ikon" />
      <span>Setoran ke {{ org.parentRwName }}</span>
      <ArrowRightIcon class="ikon panah" />
    </RouterLink>
  </template>
</template>
