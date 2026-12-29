import { HttpsError } from 'firebase-functions/v2/https'
import { cekPeran, DATA_RUMAH } from './roles.js'
import { bukaToken, penghuni } from './receipt.js'
import { MAKS_FOTO } from './proofs.js'
import { tanggalWIB } from './period.js'

export const KATEGORI = ['Lampu/listrik', 'Kebersihan/sampah', 'Keamanan', 'Air', 'Jalan/saluran', 'Lainnya']
export const MAKS_TERBUKA = 3 // laporan belum selesai per rumah
const gagal = (pesan, kode = 'failed-precondition') => { throw new HttpsError(kode, pesan) }
const sah = (v) => typeof v === 'string' && /^[^/]{1,60}$/.test(v)

// Dipanggil tanpa login memakai token struk
export async function kirimLaporan(db, data, sekarang = new Date()) {
  const { category, image = '' } = data ?? {}
  const text = typeof data?.text === 'string' ? data.text.trim() : ''
  if (!KATEGORI.includes(category) || text.length < 10 || text.length > 500) gagal('Isi laporan 10 sampai 500 huruf.', 'invalid-argument')
  if (image !== '' && (typeof image !== 'string' || image.length > MAKS_FOTO || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image))) {
    gagal('Foto tidak valid atau terlalu besar.', 'invalid-argument')
  }
  const { orgId, houseId, rumah } = await bukaToken(db, data?.token, sekarang)
  const orgRef = db.collection('orgs').doc(orgId)
  const ref = orgRef.collection('reports').doc()

  return db.runTransaction(async (tx) => {
    const punya = (await tx.get(orgRef.collection('reports').where('houseId', '==', houseId))).docs
    if (punya.filter((d) => d.data().status !== 'done').length >= MAKS_TERBUKA) {
      gagal(`Masih ada ${MAKS_TERBUKA} laporan yang belum selesai. Tunggu ditangani dulu.`, 'resource-exhausted')
    }
    tx.create(ref, {
      houseId, penghuni: penghuni(rumah), category, text, image, status: 'new', reply: '',
      date: tanggalWIB(sekarang), createdMs: sekarang.getTime(),
    })
    return { ok: true }
  })
}

// status: progress atau done (foto dihapus saat selesai); delete untuk laporan iseng
export async function ubahLaporan(db, uid, data) {
  const { orgId, reportId, status, reply = '' } = data ?? {}
  if (!sah(orgId) || !sah(reportId) || !['progress', 'done', 'delete'].includes(status)
    || typeof reply !== 'string' || reply.length > 200) gagal('Data tidak valid.', 'invalid-argument')
  const orgRef = db.collection('orgs').doc(orgId)
  const ref = orgRef.collection('reports').doc(reportId)

  return db.runTransaction(async (tx) => {
    cekPeran(await tx.get(orgRef.collection('members').doc(uid)), DATA_RUMAH)
    if (!(await tx.get(ref)).exists) gagal('Laporan tidak ditemukan.', 'not-found')
    if (status === 'delete') tx.delete(ref)
    else tx.update(ref, { status, reply, ...(status === 'done' ? { image: '' } : {}) })
    return { ok: true }
  })
}
