import { cekPeran, UANG } from './roles.js'
import { HttpsError } from 'firebase-functions/v2/https'
import { periodeBuku, tanggalWIB } from './period.js'
import { kasBulan, UMUM } from './funds.js'

const tanggalSah = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

export async function catatPengeluaran(db, uid, data, sekarang = new Date()) {
  const { orgId, expenseId, date, category, amount, note = '', fund = UMUM } = data ?? {}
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
    cekPeran(await tx.get(orgRef.collection('members').doc(uid)), UANG)
    const lama = (await tx.get(ref)).data()
    if (lama) return { period: lama.period }
    const org = (await tx.get(orgRef)).data()
    const period = periodeBuku(date, org?.cutoffDay ?? 0, org?.closedUntil ?? '')
    // uang satu kas tidak boleh terpakai untuk kas lain
    if ((org?.komponen ?? []).length || fund !== UMUM) {
      const rekap = (await tx.get(orgRef.collection('summaries'))).docs.map((d) => ({ id: d.id, ...d.data() }))
      const keluaran = (await tx.get(orgRef.collection('expenses'))).docs.map((d) => d.data())
      const kas = kasBulan(org, rekap, keluaran).find((k) => k.id === fund)
      if (!kas) throw new HttpsError('invalid-argument', 'Sumber kas tidak dikenal.')
      if (amount > kas.akhir) {
        throw new HttpsError('failed-precondition', `Saldo ${kas.nama} tidak cukup. Sisa Rp ${kas.akhir.toLocaleString('id-ID')}.`)
      }
    }
    tx.create(ref, { date, period, category, amount, note, ...(fund === UMUM ? {} : { fund }) })
    return { period }
  })
}
