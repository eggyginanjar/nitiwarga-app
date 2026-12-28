import { randomInt } from 'node:crypto'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { MAKS_ORG } from './orgs.js'
import { rapikanKode } from './rw.js'

export const PERAN = ['bendahara', 'sekretaris', 'ketua']
export const MAKS_PENGURUS = 10
const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const HARI_BERLAKU = 7
const sah = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128 && !v.includes('/')
const gagal = (pesan, kode = 'failed-precondition') => { throw new HttpsError(kode, pesan) }
const identitas = (token) => ({ name: String(token?.name ?? '').slice(0, 80), email: String(token?.email ?? '').slice(0, 120) })
const catat = (tx, orgRef, actor, action, target) =>
  tx.create(orgRef.collection('auditLogs').doc(), { actor, action, target, createdAt: FieldValue.serverTimestamp() })

export async function undangPengurus(db, uid, token, data, sekarang = new Date()) {
  const { orgId, role } = data ?? {}
  if (!sah(orgId) || !PERAN.includes(role)) gagal('Data tidak valid.', 'invalid-argument')
  const code = Array.from({ length: 10 }, () => HURUF[randomInt(HURUF.length)]).join('')
  const orgRef = db.collection('orgs').doc(orgId)
  return db.runTransaction(async (tx) => {
    const saya = (await tx.get(orgRef.collection('members').doc(uid))).data()
    if (saya?.role !== 'owner') gagal('Hanya penanggung jawab yang bisa mengundang.', 'permission-denied')
    // nama penanggung jawab disimpan agar dikenali pengurus lain
    tx.set(orgRef.collection('members').doc(uid), identitas(token), { merge: true })
    tx.create(db.collection('memberInvites').doc(code), {
      orgId, role, usedBy: null, createdBy: uid,
      expiresAt: Timestamp.fromMillis(sekarang.getTime() + HARI_BERLAKU * 86400000),
    })
    return { code, hari: HARI_BERLAKU }
  })
}

// preview: true hanya mengembalikan nama organisasi dan peran
export async function gabungPengurus(db, uid, token, data, sekarang = new Date()) {
  const code = rapikanKode(data?.code)
  if (code.length !== 10) gagal('Kode undangan harus 10 karakter.', 'invalid-argument')
  const undanganRef = db.collection('memberInvites').doc(code)
  return db.runTransaction(async (tx) => {
    const u = (await tx.get(undanganRef)).data()
    if (!u || u.usedBy || u.expiresAt.toMillis() < sekarang.getTime()) gagal('Kode tidak berlaku. Minta kode baru.', 'not-found')
    const orgRef = db.collection('orgs').doc(u.orgId)
    const org = (await tx.get(orgRef)).data()
    if (!org) gagal('RT/RW tidak ditemukan.', 'not-found')
    const anggota = (await tx.get(orgRef.collection('members'))).docs
    if (anggota.some((d) => d.id === uid)) gagal('Anda sudah menjadi pengurus di sini.')
    if (anggota.length >= MAKS_PENGURUS) gagal(`Maksimal ${MAKS_PENGURUS} pengurus.`, 'resource-exhausted')
    const hasil = { orgId: u.orgId, name: org.name, role: u.role }
    if (data?.preview) return hasil
    tx.create(orgRef.collection('members').doc(uid), { uid, role: u.role, ...identitas(token) })
    tx.update(undanganRef, { usedBy: uid })
    catat(tx, orgRef, uid, 'joinOrg', u.role)
    return hasil
  })
}

// action: role (ubah peran), remove (keluarkan / keluar sendiri), transfer (serah terima penanggung jawab)
export async function kelolaPengurus(db, uid, data) {
  const { orgId, targetUid, action, role } = data ?? {}
  if (!sah(orgId) || !sah(targetUid) || !['role', 'remove', 'transfer'].includes(action)) gagal('Data tidak valid.', 'invalid-argument')
  if (action === 'role' && !PERAN.includes(role)) gagal('Peran tidak valid.', 'invalid-argument')
  const orgRef = db.collection('orgs').doc(orgId)
  const sayaRef = orgRef.collection('members').doc(uid)
  const targetRef = orgRef.collection('members').doc(targetUid)

  return db.runTransaction(async (tx) => {
    const saya = (await tx.get(sayaRef)).data()
    const target = (await tx.get(targetRef)).data()
    if (!saya || !target) gagal('Pengurus tidak ditemukan.', 'not-found')
    const keluarSendiri = action === 'remove' && uid === targetUid
    if (saya.role !== 'owner' && !keluarSendiri) gagal('Hanya penanggung jawab yang bisa melakukan ini.', 'permission-denied')
    if (target.role === 'owner') gagal('Serahkan dulu tanggung jawab ke pengurus lain.')

    if (action === 'transfer') {
      const akun = db.collection('users').doc(targetUid)
      await tx.get(akun)
      const milik = await tx.get(db.collectionGroup('members').where('uid', '==', targetUid))
      if (milik.docs.filter((d) => d.data().role === 'owner').length >= MAKS_ORG) {
        gagal(`Penerima sudah memegang ${MAKS_ORG} RT/RW.`, 'resource-exhausted')
      }
      tx.set(akun, { lastOwnershipAt: FieldValue.serverTimestamp() }, { merge: true })
      tx.update(targetRef, { role: 'owner' })
      tx.update(sayaRef, { role: 'ketua' })
    } else if (action === 'role') {
      tx.update(targetRef, { role })
    } else {
      tx.delete(targetRef)
    }
    catat(tx, orgRef, uid, `${action}Member`, targetUid)
    return { ok: true }
  })
}
