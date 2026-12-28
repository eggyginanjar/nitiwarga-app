import { reactive } from 'vue'
import { collectionGroup, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { auth, db } from '../firebase'

const KUNCI = 'nitiwarga-aktif'
const baca = () => { try { return localStorage.getItem(KUNCI) } catch { return null } }

export const negara = reactive({ daftar: [], aktifId: baca(), dimuat: false, galat: '' })

export const NAMA_PERAN = { owner: 'Penanggung jawab', bendahara: 'Bendahara', sekretaris: 'Sekretaris', ketua: 'Ketua' }
export const bolehUang = (o) => ['owner', 'bendahara'].includes(o?.peran)

export const orgAktif = () => negara.daftar.find((o) => o.id === negara.aktifId) ?? negara.daftar[0] ?? null

export function pilihOrg(id) {
  negara.aktifId = id
  try { localStorage.setItem(KUNCI, id) } catch { /* pilihan tidak diingat */ }
}

export async function muatOrg() {
  negara.galat = ''
  try {
    const q = query(collectionGroup(db, 'members'), where('uid', '==', auth.currentUser.uid))
    const anggota = await getDocs(q)
    const orgs = await Promise.all(anggota.docs.map((m) => getDoc(doc(db, 'orgs', m.ref.parent.parent.id))))
    const peran = Object.fromEntries(anggota.docs.map((m) => [m.ref.parent.parent.id, m.data().role]))
    negara.daftar = orgs.map((o) => ({ id: o.id, ...o.data(), peran: peran[o.id] }))
      .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'id', { numeric: true }))
  } catch {
    negara.galat = 'Data tidak bisa dimuat.'
  } finally {
    negara.dimuat = true
  }
}

export function kosongkanOrg() {
  Object.assign(negara, { daftar: [], dimuat: false, galat: '' })
}
