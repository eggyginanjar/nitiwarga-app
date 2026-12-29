import { createRouter, createWebHistory } from 'vue-router'
import { auth } from './firebase'
import Masuk from './views/Masuk.vue'
import Beranda from './views/Beranda.vue'
import Setup from './views/Setup.vue'
import Rumah from './views/Rumah.vue'
import Tagihan from './views/Tagihan.vue'
import Pengeluaran from './views/Pengeluaran.vue'
import Laporan from './views/Laporan.vue'
import GabungRw from './views/GabungRw.vue'
import DasborRw from './views/DasborRw.vue'
import TutupBuku from './views/TutupBuku.vue'
import Setoran from './views/Setoran.vue'
import SetoranRw from './views/SetoranRw.vue'
import Privasi from './views/Privasi.vue'
import Lainnya from './views/Lainnya.vue'
import Pengurus from './views/Pengurus.vue'
import GabungPengurus from './views/GabungPengurus.vue'
import Profil from './views/Profil.vue'
import Komponen from './views/Komponen.vue'
import Struk from './views/Struk.vue'
import LaporanWarga from './views/LaporanWarga.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/masuk', component: Masuk, meta: { publik: true } },
    { path: '/privasi', component: Privasi, meta: { publik: true } },
    { path: '/', component: Beranda },
    { path: '/setup', component: Setup },
    { path: '/struk/:token', component: Struk, meta: { publik: true } },
    { path: '/lainnya', component: Lainnya },
    { path: '/gabung', component: GabungPengurus },
    { path: '/pengurus/:orgId', component: Pengurus },
    { path: '/profil/:orgId', component: Profil },
    { path: '/rt/:orgId/rumah', component: Rumah },
    { path: '/rt/:orgId/warga', component: LaporanWarga },
    { path: '/rt/:orgId/komponen', component: Komponen },
    { path: '/rt/:orgId/tagihan', component: Tagihan },
    { path: '/rt/:orgId/pengeluaran', component: Pengeluaran },
    { path: '/rt/:orgId/laporan', component: Laporan },
    { path: '/rt/:orgId/rw', component: GabungRw },
    { path: '/rw/:orgId', component: DasborRw },
    { path: '/atur/:orgId', component: TutupBuku },
    { path: '/rt/:orgId/setoran', component: Setoran },
    { path: '/rw/:orgId/setoran', component: SetoranRw },
    { path: '/rw/:orgId/pengeluaran', component: Pengeluaran },
  ],
})

router.beforeEach(async (to) => {
  await auth.authStateReady()
  if (!to.meta.publik && !auth.currentUser) return '/masuk'
  if (to.path === '/masuk' && auth.currentUser) return '/'
})
