import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'

export const MAKS_ORG = 3 // jumlah RT/RW yang boleh dimiliki satu akun

const bilanganBulat = (v, min, max) => Number.isInteger(v) && v >= min && v <= max

export async function buatOrg(db, uid, data) {
  const { type, name, dueDay, defaultDues, openingBalance } = data ?? {}
  const nama = typeof name === 'string' ? name.trim() : ''
  const alamat = typeof data?.alamat === 'string' ? data.alamat.trim().slice(0, 200) : ''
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
  const akun = db.collection('users').doc(uid)
  await db.runTransaction(async (tx) => {
    // membaca lalu menulis dokumen akun membuat dua permintaan bersamaan diproses bergantian
    await tx.get(akun)
    const keanggotaan = await tx.get(db.collectionGroup('members').where('uid', '==', uid))
    if (keanggotaan.docs.filter((d) => d.data().role === 'owner').length >= MAKS_ORG) {
      throw new HttpsError('resource-exhausted', `Satu akun maksimal memiliki ${MAKS_ORG} RT/RW.`)
    }
    const waktu = FieldValue.serverTimestamp()
    tx.set(akun, { lastOrgCreatedAt: waktu }, { merge: true })
    tx.create(org, {
      type,
      name: nama,
      alamat,
      plan: 'free',
      openingBalance,
      ...(type === 'rt' ? { dueDay, defaultDues, parentRwId: null } : {}),
      createdAt: waktu,
    })
    tx.create(org.collection('members').doc(uid), { uid, role: 'owner' })
  })
  return { orgId: org.id }
}
