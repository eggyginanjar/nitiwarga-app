import { randomBytes } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { cekPeran, UANG } from './roles.js'
import { catatPembayaran } from './billing.js'
import { bukaToken } from './receipt.js'
import { tanggalWIB } from './period.js'

export const MAKS_FOTO = 400_000 // panjang data URL, jauh di bawah batas dokumen Firestore 1 MB
const gagal = (pesan, kode = 'failed-precondition') => { throw new HttpsError(kode, pesan) }
const sah = (v) => typeof v === 'string' && /^[^/]{1,60}$/.test(v)

// Dipanggil tanpa login. Satu rumah hanya boleh punya satu bukti yang menunggu.
export async function kirimBukti(db, data, sekarang = new Date()) {
  const { amount, date, image } = data ?? {}
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1e9) gagal('Nominal tidak valid.', 'invalid-argument')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || date > tanggalWIB(sekarang)) gagal('Tanggal transfer tidak valid.', 'invalid-argument')
  if (typeof image !== 'string' || image.length > MAKS_FOTO || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image)) {
    gagal('Foto bukti tidak valid atau terlalu besar.', 'invalid-argument')
  }
  const { orgId, houseId } = await bukaToken(db, data?.token, sekarang)
  const orgRef = db.collection('orgs').doc(orgId)
  const ref = orgRef.collection('proofs').doc(houseId)

  return db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).data()?.status === 'pending') gagal('Bukti sebelumnya masih diperiksa pengurus.')
    const tagihan = (await tx.get(orgRef.collection('invoices').where('houseId', '==', houseId))).docs.map((d) => d.data())
    const sisa = tagihan.reduce((s, t) => s + t.amount - t.paidAmount, 0)
    if (amount > sisa) gagal('Nominal melebihi total tagihan.')
    tx.set(ref, {
      houseId, amount, date, image, status: 'pending', kode: randomBytes(9).toString('hex'),
      createdAt: FieldValue.serverTimestamp(),
    })
    return { ok: true }
  })
}

// action: approve (dicatat sebagai pembayaran transfer) atau reject. Foto dihapus setelah diperiksa.
export async function periksaBukti(db, uid, data, sekarang = new Date()) {
  const { orgId, houseId, action, reason = '' } = data ?? {}
  if (!sah(orgId) || !sah(houseId) || !['approve', 'reject'].includes(action) || typeof reason !== 'string' || reason.length > 120) {
    gagal('Data tidak valid.', 'invalid-argument')
  }
  const orgRef = db.collection('orgs').doc(orgId)
  const ref = orgRef.collection('proofs').doc(houseId)
  const bukti = await db.runTransaction(async (tx) => {
    cekPeran(await tx.get(orgRef.collection('members').doc(uid)), UANG)
    const b = (await tx.get(ref)).data()
    if (b?.status !== 'pending') gagal('Bukti ini sudah diperiksa.')
    return b
  })
  const paymentId = `bukti-${bukti.kode}`
  if (action === 'approve') {
    // paymentId tetap per bukti, jadi menekan dua kali tidak tercatat dua kali
    await catatPembayaran(db, uid, { orgId, houseId, paymentId, amount: bukti.amount, method: 'transfer' }, sekarang)
  }
  return db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data()
    if (b?.kode !== bukti.kode || b.status !== 'pending') return { ok: true }
    if (action === 'reject' && (await tx.get(orgRef.collection('payments').doc(paymentId))).exists) gagal('Bukti ini sudah diterima.')
    tx.update(ref, {
      status: action === 'approve' ? 'approved' : 'rejected', image: '', reason, reviewedBy: uid,
    })
    return { ok: true }
  })
}
