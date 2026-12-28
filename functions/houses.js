import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'

export const BATAS_RUMAH = { free: 30, pro: 150, rw: 150 }
export const MAKS_TUNGGAKAN = 12

const teks = (v) => (typeof v === 'string' ? v.trim() : '')
const bulat = (v, min, max) => Number.isInteger(v) && v >= min && v <= max

export function idRumah(block, number) {
  return `R_${block}_${number}`.toUpperCase().replace(/\s+/g, '')
}

export function rapikanBaris(baris, iuranDefault) {
  const block = teks(baris?.block)
  const number = teks(baris?.number)
  const residentName = teks(baris?.residentName)
  const phone = teks(baris?.phone)
  const duesAmount = baris?.duesAmount ?? iuranDefault
  const arrearsMonths = baris?.arrearsMonths ?? 0
  const valid =
    /^[A-Za-z0-9 -]{0,10}$/.test(block) &&
    /^[A-Za-z0-9 -]{1,10}$/.test(number) &&
    residentName.length <= 60 &&
    /^[0-9+ -]{0,20}$/.test(phone) &&
    bulat(duesAmount, 0, 1e9) &&
    bulat(arrearsMonths, 0, MAKS_TUNGGAKAN)
  return valid ? { block, number, residentName, phone, duesAmount, arrearsMonths } : null
}

// n bulan sebelum bulan berjalan menurut WIB, urut dari yang terlama
export function periodeSebelumnya(n, sekarang = new Date()) {
  const wib = new Date(sekarang.getTime() + 7 * 3600 * 1000)
  return Array.from({ length: n }, (_, i) =>
    new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth() - (n - i), 1)).toISOString().slice(0, 7))
}

export async function imporRumah(db, uid, orgId, baris, sekarang = new Date()) {
  if (!teks(orgId) || orgId.includes('/')) throw new HttpsError('invalid-argument', 'RT tidak valid.')
  if (!Array.isArray(baris) || baris.length < 1 || baris.length > 150) {
    throw new HttpsError('invalid-argument', 'Isi 1 sampai 150 rumah.')
  }
  const orgRef = db.collection('orgs').doc(orgId)

  return db.runTransaction(async (tx) => {
    const anggota = await tx.get(orgRef.collection('members').doc(uid))
    if (!anggota.exists) throw new HttpsError('permission-denied', 'Anda bukan pengurus RT ini.')
    const org = (await tx.get(orgRef)).data()
    if (org?.type !== 'rt') throw new HttpsError('failed-precondition', 'Impor rumah hanya untuk RT.')

    const ada = await tx.get(orgRef.collection('houses'))
    const sudah = new Set(ada.docs.map((d) => d.id))
    const baru = new Map()
    let dilewati = 0
    baris.forEach((b, i) => {
      const r = rapikanBaris(b, org.defaultDues)
      if (!r) throw new HttpsError('invalid-argument', `Data rumah ke-${i + 1} tidak valid.`)
      const id = idRumah(r.block, r.number)
      if (sudah.has(id) || baru.has(id)) dilewati++
      else baru.set(id, r)
    })

    const batas = BATAS_RUMAH[org.plan] ?? BATAS_RUMAH.free
    const aktif = ada.docs.filter((d) => d.data().active).length
    if (aktif + baru.size > batas) {
      throw new HttpsError('resource-exhausted', `Paket ini maksimal ${batas} rumah. Sudah ada ${aktif}, akan ditambah ${baru.size}.`)
    }

    for (const [id, r] of baru) {
      const { arrearsMonths, ...rumah } = r
      tx.create(orgRef.collection('houses').doc(id), { ...rumah, active: true, linkToken: null })
      if (rumah.duesAmount > 0) {
        for (const period of periodeSebelumnya(arrearsMonths, sekarang)) {
          tx.create(orgRef.collection('invoices').doc(`${id}_${period}`), {
            houseId: id, period, amount: rumah.duesAmount, paidAmount: 0, status: 'unpaid',
          })
        }
      }
    }
    if (baru.size) {
      tx.create(orgRef.collection('auditLogs').doc(), {
        actor: uid, action: 'importHouses', target: `${baru.size} rumah`, createdAt: FieldValue.serverTimestamp(),
      })
    }
    return { ditambah: baru.size, dilewati }
  })
}
