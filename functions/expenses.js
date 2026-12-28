import { HttpsError } from 'firebase-functions/v2/https'
import { periodeBuku, tanggalWIB } from './period.js'

const tanggalSah = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

export async function catatPengeluaran(db, uid, data, sekarang = new Date()) {
  const { orgId, expenseId, date, category, amount, note = '' } = data ?? {}
  if (typeof orgId !== 'string' || !orgId || orgId.includes('/') || !/^[A-Za-z0-9-]{10,40}$/.test(expenseId ?? '')) {
    throw new HttpsError('invalid-argument', 'Data tidak valid.')
  }
  if (!tanggalSah(date) || date > tanggalWIB(sekarang)) throw new HttpsError('invalid-argument', 'Tanggal tidak valid atau belum terjadi.')
  if (typeof category !== 'string' || !category || category.length > 40 || typeof note !== 'string' || note.length > 200
    || !Number.isInteger(amount) || amount <= 0 || amount > 1e9) {
    throw new HttpsError('invalid-argument', 'Isian pengeluaran tidak valid.')
  }
  const orgRef = db.collection('orgs').doc(orgId)
  const ref = orgRef.collection('expenses').doc(expenseId)

  return db.runTransaction(async (tx) => {
    if (!(await tx.get(orgRef.collection('members').doc(uid))).exists) {
      throw new HttpsError('permission-denied', 'Anda bukan pengurus organisasi ini.')
    }
    const lama = (await tx.get(ref)).data()
    if (lama) return { period: lama.period }
    const org = (await tx.get(orgRef)).data()
    const period = periodeBuku(date, org?.cutoffDay ?? 0, org?.closedUntil ?? '')
    tx.create(ref, { date, period, category, amount, note })
    return { period }
  })
}
