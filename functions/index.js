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
import { buatOrg } from './orgs.js'
import { kirimLaporan, ubahLaporan } from './reports.js'
import { kirimBukti, periksaBukti } from './proofs.js'
import { buatTautanStruk, bacaStruk } from './receipt.js'
import { aturKomponen } from './components.js'
import { undangPengurus, gabungPengurus, kelolaPengurus } from './members.js'

initializeApp()
const db = getFirestore()

export const importHouses = onCall({ region: 'asia-southeast2', maxInstances: 5 }, (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Silakan masuk dulu.')
  return imporRumah(db, req.auth.uid, req.data?.orgId, req.data?.rows)
})

const wajibLogin = (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Silakan masuk dulu.')
  return req.auth.uid
}
const opsi = { region: 'asia-southeast2', maxInstances: 5 }

export const createOrg = onCall(opsi, (req) => buatOrg(db, wajibLogin(req), req.data))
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

export const inviteMember = onCall(opsi, (req) => undangPengurus(db, wajibLogin(req), req.auth.token, req.data))
export const joinOrg = onCall(opsi, (req) => gabungPengurus(db, wajibLogin(req), req.auth.token, req.data))
export const manageMember = onCall(opsi, (req) => kelolaPengurus(db, wajibLogin(req), req.data))

export const setComponents = onCall(opsi, (req) => aturKomponen(db, wajibLogin(req), req.data))

export const createReceiptLink = onCall(opsi, (req) => buatTautanStruk(db, wajibLogin(req), req.data))
// tanpa login: warga membuka struk lewat token
export const getReceipt = onCall(opsi, (req) => bacaStruk(db, req.data))

export const sendProof = onCall(opsi, (req) => kirimBukti(db, req.data))
export const reviewProof = onCall(opsi, (req) => periksaBukti(db, wajibLogin(req), req.data))

export const sendReport = onCall(opsi, (req) => kirimLaporan(db, req.data))
export const updateReport = onCall(opsi, (req) => ubahLaporan(db, wajibLogin(req), req.data))

export const generateInvoices = onSchedule(
  { schedule: '0 6 1 * *', timeZone: 'Asia/Jakarta', region: 'asia-southeast2' },
  async () => {
    const rt = await db.collection('orgs').where('type', '==', 'rt').get()
    for (const o of rt.docs) await buatTagihan(db, null, o.id)
  },
)
