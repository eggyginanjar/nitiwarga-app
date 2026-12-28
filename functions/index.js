import { initializeApp } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { imporRumah } from './houses.js'
import { buatTagihan, catatPembayaran, batalkanPembayaran } from './billing.js'
import { tutupBulan } from './closing.js'
import { buatUndangan, gabungRw, keluarRw } from './rw.js'
import { catatPengeluaran } from './expenses.js'
import { aturTutupBuku } from './cutoff.js'
import { aturSetoran, laporSetoran, putuskanSetoran } from './setoran.js'
import { kelolaRumah } from './house-admin.js'

initializeApp()
const db = getFirestore()

const bilanganBulat = (v, min, max) => Number.isInteger(v) && v >= min && v <= max

export const createOrg = onCall({ region: 'asia-southeast2', maxInstances: 5 }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Silakan masuk dulu.')

  const { type, name, dueDay, defaultDues, openingBalance } = req.data ?? {}
  const nama = typeof name === 'string' ? name.trim() : ''
  if (!['rt', 'rw'].includes(type) || nama.length < 3 || nama.length > 60) {
    throw new HttpsError('invalid-argument', 'Tingkat atau nama tidak valid.')
  }
  if (!bilanganBulat(openingBalance, 0, 1e12)) {
    throw new HttpsError('invalid-argument', 'Saldo awal tidak valid.')
  }
  if (type === 'rt' && (!bilanganBulat(dueDay, 1, 28) || !bilanganBulat(defaultDues, 0, 1e9))) {
    throw new HttpsError('invalid-argument', 'Iuran atau jatuh tempo tidak valid.')
  }

  const org = db.collection('orgs').doc()
  const batch = db.batch()
  batch.set(org, {
    type,
    name: nama,
    plan: 'free',
    openingBalance,
    ...(type === 'rt' ? { dueDay, defaultDues, parentRwId: null } : {}),
    createdAt: FieldValue.serverTimestamp(),
  })
  batch.set(org.collection('members').doc(req.auth.uid), { uid: req.auth.uid, role: 'owner' })
  await batch.commit()
  return { orgId: org.id }
})

export const importHouses = onCall({ region: 'asia-southeast2', maxInstances: 5 }, (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Silakan masuk dulu.')
  return imporRumah(db, req.auth.uid, req.data?.orgId, req.data?.rows)
})

const wajibLogin = (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Silakan masuk dulu.')
  return req.auth.uid
}
const opsi = { region: 'asia-southeast2', maxInstances: 5 }

export const createInvoices = onCall(opsi, (req) => buatTagihan(db, wajibLogin(req), req.data?.orgId))
export const recordPayment = onCall(opsi, (req) => catatPembayaran(db, wajibLogin(req), req.data))

export const cancelPayment = onCall(opsi, (req) => batalkanPembayaran(db, wajibLogin(req), req.data))

export const closeMonth = onCall(opsi, (req) => tutupBulan(db, wajibLogin(req), req.data))
export const createRwInvite = onCall(opsi, (req) => buatUndangan(db, wajibLogin(req), req.data))
export const joinRw = onCall(opsi, (req) => gabungRw(db, wajibLogin(req), req.data))
export const leaveRw = onCall(opsi, (req) => keluarRw(db, wajibLogin(req), req.data))

export const recordExpense = onCall(opsi, (req) => catatPengeluaran(db, wajibLogin(req), req.data))
export const setCutoff = onCall(opsi, (req) => aturTutupBuku(db, wajibLogin(req), req.data))

export const setContributionDue = onCall(opsi, (req) => aturSetoran(db, wajibLogin(req), req.data))
export const submitContribution = onCall(opsi, (req) => laporSetoran(db, wajibLogin(req), req.data))
export const reviewContribution = onCall(opsi, (req) => putuskanSetoran(db, wajibLogin(req), req.data))

export const manageHouse = onCall(opsi, (req) => kelolaRumah(db, wajibLogin(req), req.data))

export const generateInvoices = onSchedule(
  { schedule: '0 6 1 * *', timeZone: 'Asia/Jakarta', region: 'asia-southeast2' },
  async () => {
    const rt = await db.collection('orgs').where('type', '==', 'rt').get()
    for (const o of rt.docs) await buatTagihan(db, null, o.id)
  },
)
