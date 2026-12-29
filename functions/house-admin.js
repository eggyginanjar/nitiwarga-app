import { cekPeran, DATA_RUMAH } from './roles.js'
import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { BATAS_RUMAH } from './houses.js'

const sah = (v) => typeof v === 'string' && v.length > 0 && v.length <= 60 && !v.includes('/')

// action: deactivate (rumah kosong), activate, delete (hanya jika belum pernah ada pembayaran)
export async function kelolaRumah(db, uid, data) {
  const { orgId, houseId, action } = data ?? {}
  if (!sah(orgId) || !sah(houseId) || !['deactivate', 'activate', 'delete'].includes(action)) {
    throw new HttpsError('invalid-argument', 'Data tidak valid.')
  }
  const orgRef = db.collection('orgs').doc(orgId)
  const rumahRef = orgRef.collection('houses').doc(houseId)

  return db.runTransaction(async (tx) => {
    cekPeran(await tx.get(orgRef.collection('members').doc(uid)), DATA_RUMAH)
    const rumah = (await tx.get(rumahRef)).data()
    if (!rumah) throw new HttpsError('not-found', 'Rumah tidak ditemukan.')

    if (action === 'activate' && !rumah.active) {
      const org = (await tx.get(orgRef)).data()
      const batas = BATAS_RUMAH[org.plan] ?? BATAS_RUMAH.free
      const aktif = (await tx.get(orgRef.collection('houses'))).docs.filter((d) => d.data().active).length
      if (aktif >= batas) throw new HttpsError('resource-exhausted', `Paket ini maksimal ${batas} rumah.`)
    }

    if (action === 'delete') {
      const bayar = await tx.get(orgRef.collection('payments').where('houseId', '==', houseId))
      if (bayar.docs.length) {
        throw new HttpsError('failed-precondition', 'Rumah ini punya riwayat pembayaran. Tandai kosong saja.')
      }
      const tagihan = await tx.get(orgRef.collection('invoices').where('houseId', '==', houseId))
      const laporan = await tx.get(orgRef.collection('reports').where('houseId', '==', houseId))
      for (const t of tagihan.docs) tx.delete(orgRef.collection('invoices').doc(t.id))
      for (const l of laporan.docs) tx.delete(orgRef.collection('reports').doc(l.id))
      tx.delete(orgRef.collection('proofs').doc(houseId))
      tx.delete(rumahRef)
    } else {
      tx.update(rumahRef, { active: action === 'activate' })
    }
    tx.create(orgRef.collection('auditLogs').doc(), {
      actor: uid, action: `${action}House`, target: houseId, createdAt: FieldValue.serverTimestamp(),
    })
    return { ok: true }
  })
}
