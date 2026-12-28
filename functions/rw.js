import { randomInt } from 'node:crypto'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { terapkanTutupBuku } from './cutoff.js'

const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // tanpa 0 O 1 I
const HARI_BERLAKU = 7
const sah = (v) => typeof v === 'string' && v.length > 0 && v.length <= 100 && !v.includes('/')

export const rapikanKode = (v) => (typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : '')

async function cekPemilik(tx, orgRef, uid, type) {
  const anggota = await tx.get(orgRef.collection('members').doc(uid))
  if (anggota.data()?.role !== 'owner') throw new HttpsError('permission-denied', 'Hanya pemilik yang bisa melakukan ini.')
  const org = (await tx.get(orgRef)).data()
  if (org?.type !== type) throw new HttpsError('failed-precondition', `Tindakan ini hanya untuk ${type.toUpperCase()}.`)
  return org
}

export async function buatUndangan(db, uid, data, sekarang = new Date()) {
  const { orgId } = data ?? {}
  if (!sah(orgId)) throw new HttpsError('invalid-argument', 'RW tidak valid.')
  const code = Array.from({ length: 10 }, () => HURUF[randomInt(HURUF.length)]).join('')
  return db.runTransaction(async (tx) => {
    await cekPemilik(tx, db.collection('orgs').doc(orgId), uid, 'rw')
    tx.create(db.collection('rwInvites').doc(code), {
      rwId: orgId, usedBy: null, createdBy: uid,
      expiresAt: Timestamp.fromMillis(sekarang.getTime() + HARI_BERLAKU * 86400000),
    })
    return { code, hari: HARI_BERLAKU }
  })
}

// preview: true hanya mengembalikan nama RW, agar RT bisa memastikan sebelum setuju
export async function gabungRw(db, uid, data, sekarang = new Date()) {
  const { orgId, preview } = data ?? {}
  const code = rapikanKode(data?.code)
  if (!sah(orgId) || code.length !== 10) throw new HttpsError('invalid-argument', 'Kode undangan harus 10 karakter.')
  const rtRef = db.collection('orgs').doc(orgId)
  const undanganRef = db.collection('rwInvites').doc(code)

  const hasil = await db.runTransaction(async (tx) => {
    const rt = await cekPemilik(tx, rtRef, uid, 'rt')
    const u = (await tx.get(undanganRef)).data()
    if (!u || u.usedBy || u.expiresAt.toMillis() < sekarang.getTime()) {
      throw new HttpsError('not-found', 'Kode tidak berlaku. Minta kode baru ke pengurus RW.')
    }
    if (rt.parentRwId) throw new HttpsError('failed-precondition', 'RT ini sudah terhubung ke sebuah RW.')
    const rwRef = db.collection('orgs').doc(u.rwId)
    const rw = (await tx.get(rwRef)).data()
    if (rw?.type !== 'rw') throw new HttpsError('not-found', 'RW tidak ditemukan.')
    if (preview) return { rwName: rw.name, cutoffDay: rw.cutoffDay ?? 0 }

    tx.update(rtRef, { parentRwId: u.rwId, parentRwName: rw.name, setoranTarif: {} })
    tx.set(rwRef.collection('rts').doc(orgId), { name: rt.name, status: 'active', joinedAt: FieldValue.serverTimestamp() })
    tx.update(undanganRef, { usedBy: orgId })
    tx.create(rtRef.collection('auditLogs').doc(), {
      actor: uid, action: 'joinRw', target: rw.name, createdAt: FieldValue.serverTimestamp(),
    })
    return { rwName: rw.name, cutoffDay: rw.cutoffDay ?? 0 }
  })
  // RT yang bergabung mengikuti tanggal tutup buku RW
  if (!preview) await terapkanTutupBuku(db, orgId, hasil.cutoffDay)
  return hasil
}

export async function keluarRw(db, uid, data) {
  const { orgId } = data ?? {}
  if (!sah(orgId)) throw new HttpsError('invalid-argument', 'RT tidak valid.')
  const rtRef = db.collection('orgs').doc(orgId)

  return db.runTransaction(async (tx) => {
    const rt = await cekPemilik(tx, rtRef, uid, 'rt')
    if (!rt.parentRwId) throw new HttpsError('failed-precondition', 'RT ini belum terhubung ke RW.')
    tx.update(rtRef, { parentRwId: null, parentRwName: null, setoranTarif: {} })
    tx.set(db.collection('orgs').doc(rt.parentRwId).collection('rts').doc(orgId), { status: 'left' }, { merge: true })
    tx.create(rtRef.collection('auditLogs').doc(), {
      actor: uid, action: 'leaveRw', target: rt.parentRwName ?? rt.parentRwId, createdAt: FieldValue.serverTimestamp(),
    })
    return { ok: true }
  })
}
