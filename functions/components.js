import { randomInt } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { cekPeran, UANG } from './roles.js'
import { kasBulan, UMUM } from './funds.js'

export const MAKS_KOMPONEN = 8
const gagal = (pesan, kode = 'invalid-argument') => { throw new HttpsError(kode, pesan) }
const bulat = (v, max) => Number.isInteger(v) && v >= 0 && v <= max

export async function aturKomponen(db, uid, data) {
  const { orgId, komponen, kasSetoran = UMUM } = data ?? {}
  if (typeof orgId !== 'string' || !orgId || orgId.includes('/') || !Array.isArray(komponen)) gagal('Data tidak valid.')
  if (komponen.length > MAKS_KOMPONEN) gagal(`Maksimal ${MAKS_KOMPONEN} komponen.`)
  const baru = komponen.map((k) => {
    const nama = typeof k?.nama === 'string' ? k.nama.trim() : ''
    if (nama.length < 2 || nama.length > 30 || nama.toLowerCase() === 'kas umum') gagal('Nama komponen harus 2 sampai 30 huruf.')
    if (!bulat(k.nominal, 1e9) || !bulat(k.saldoAwal, 1e12)) gagal(`Nominal ${nama} tidak valid.`)
    const id = /^k[a-z0-9]{6}$/.test(k.id ?? '') ? k.id : `k${Array.from({ length: 6 }, () => randomInt(36).toString(36)).join('')}`
    return { id, nama, nominal: k.nominal, saldoAwal: k.saldoAwal, aktif: k.aktif !== false }
  })
  if (new Set(baru.map((k) => k.nama.toLowerCase())).size !== baru.length) gagal('Nama komponen tidak boleh sama.')
  if (new Set(baru.map((k) => k.id)).size !== baru.length) gagal('Data tidak valid.')
  const orgRef = db.collection('orgs').doc(orgId)

  return db.runTransaction(async (tx) => {
    cekPeran(await tx.get(orgRef.collection('members').doc(uid)), UANG)
    const org = (await tx.get(orgRef)).data()
    if (org?.type !== 'rt') gagal('Komponen iuran hanya untuk RT.', 'failed-precondition')
    // komponen lama tidak boleh hilang karena riwayat kasnya masih dipakai
    if ((org.komponen ?? []).some((k) => !baru.some((b) => b.id === k.id))) gagal('Komponen lama hanya bisa dinonaktifkan.', 'failed-precondition')
    const rekap = (await tx.get(orgRef.collection('summaries'))).docs.map((d) => ({ id: d.id, ...d.data() }))
    const keluaran = (await tx.get(orgRef.collection('expenses'))).docs.map((d) => d.data())
    const pindahan = (daftar) => (daftar ?? []).reduce((s, k) => s + k.saldoAwal, 0)
    const umum = kasBulan({ ...org, komponen: baru }, rekap, keluaran)[0].akhir
    if (pindahan(baru) > pindahan(org.komponen) && umum < 0) gagal('Saldo awal komponen melebihi isi Kas Umum.', 'failed-precondition')

    const setoran = baru.some((k) => k.id === kasSetoran) ? kasSetoran : UMUM
    tx.update(orgRef, { komponen: baru, kasSetoran: setoran })
    tx.create(orgRef.collection('auditLogs').doc(), {
      actor: uid, action: 'setComponents', target: baru.map((k) => `${k.nama} ${k.nominal} ${k.saldoAwal}`).join('; '),
      createdAt: FieldValue.serverTimestamp(),
    })
    return { ok: true }
  })
}
