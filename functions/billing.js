import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { periodeBuku, tanggalWIB } from './period.js'

const sah = (v) => typeof v === 'string' && /^[^/]{1,60}$/.test(v)

export function periodeWIB(sekarang = new Date()) {
  return new Date(sekarang.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 7)
}

// Membayar tagihan tertua lebih dulu
export function alokasikan(tagihan, nominal) {
  let sisa = nominal
  const hasil = []
  for (const t of [...tagihan].sort((a, b) => a.period.localeCompare(b.period))) {
    const kurang = t.amount - t.paidAmount
    if (sisa <= 0 || kurang <= 0) continue
    const bayar = Math.min(kurang, sisa)
    sisa -= bayar
    hasil.push({ invoiceId: t.id, period: t.period, amount: bayar, lunas: bayar === kurang, paidAmount: t.paidAmount + bayar })
  }
  return { hasil, sisa }
}

async function cekAnggota(tx, orgRef, uid) {
  if (!(await tx.get(orgRef.collection('members').doc(uid))).exists) {
    throw new HttpsError('permission-denied', 'Anda bukan pengurus RT ini.')
  }
}

// uid null berarti dijalankan oleh jadwal server
export async function buatTagihan(db, uid, orgId, sekarang = new Date()) {
  if (!sah(orgId)) throw new HttpsError('invalid-argument', 'RT tidak valid.')
  const orgRef = db.collection('orgs').doc(orgId)
  const period = periodeWIB(sekarang)
  return db.runTransaction(async (tx) => {
    if (uid) await cekAnggota(tx, orgRef, uid)
    const org = (await tx.get(orgRef)).data()
    if (org?.type !== 'rt') throw new HttpsError('failed-precondition', 'Tagihan hanya untuk RT.')
    const rumah = await tx.get(orgRef.collection('houses'))
    const ada = await tx.get(orgRef.collection('invoices').where('period', '==', period))
    const sudah = new Set(ada.docs.map((d) => d.data().houseId))
    let dibuat = 0
    for (const d of rumah.docs) {
      const r = d.data()
      if (!r.active || !(r.duesAmount > 0) || sudah.has(d.id)) continue
      tx.create(orgRef.collection('invoices').doc(`${d.id}_${period}`), {
        houseId: d.id, period, amount: r.duesAmount, paidAmount: 0, status: 'unpaid',
      })
      dibuat++
    }
    return { period, dibuat }
  })
}

export async function catatPembayaran(db, uid, data, sekarang = new Date()) {
  const { orgId, houseId, paymentId, amount, method } = data ?? {}
  if (!sah(orgId) || !sah(houseId) || !/^[A-Za-z0-9-]{10,40}$/.test(paymentId ?? '')) {
    throw new HttpsError('invalid-argument', 'Data tidak valid.')
  }
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1e9 || !['cash', 'transfer'].includes(method)) {
    throw new HttpsError('invalid-argument', 'Nominal atau metode tidak valid.')
  }
  const orgRef = db.collection('orgs').doc(orgId)
  const bayarRef = orgRef.collection('payments').doc(paymentId)
  const date = tanggalWIB(sekarang)

  return db.runTransaction(async (tx) => {
    await cekAnggota(tx, orgRef, uid)
    // tombol yang terkirim dua kali tidak boleh tercatat dua kali
    if ((await tx.get(bayarRef)).exists) return { sudahTercatat: true }
    // setelah tutup buku, pembayaran otomatis masuk periode berikutnya
    const org = (await tx.get(orgRef)).data()
    const period = periodeBuku(date, org?.cutoffDay ?? 0, org?.closedUntil ?? '')
    const rekapRef = orgRef.collection('summaries').doc(period)
    const snap = await tx.get(orgRef.collection('invoices').where('houseId', '==', houseId))
    const { hasil, sisa } = alokasikan(snap.docs.map((d) => ({ id: d.id, ...d.data() })), amount)
    if (sisa > 0) throw new HttpsError('failed-precondition', 'Nominal melebihi total tagihan.')

    for (const a of hasil) {
      tx.update(orgRef.collection('invoices').doc(a.invoiceId), {
        paidAmount: a.paidAmount, status: a.lunas ? 'paid' : 'partial',
      })
    }
    tx.create(bayarRef, {
      houseId, amount, method, date, period, status: 'approved', reviewedBy: uid,
      allocations: hasil.map(({ invoiceId, period, amount }) => ({ invoiceId, period, amount })),
      createdAt: FieldValue.serverTimestamp(),
    })
    tx.set(rekapRef, { income: FieldValue.increment(amount) }, { merge: true })
    tx.create(orgRef.collection('auditLogs').doc(), {
      actor: uid, action: 'recordPayment', target: `${houseId} ${amount}`, createdAt: FieldValue.serverTimestamp(),
    })
    return { sudahTercatat: false, period }
  })
}

export async function batalkanPembayaran(db, uid, data) {
  const { orgId, paymentId } = data ?? {}
  if (!sah(orgId) || !sah(paymentId)) throw new HttpsError('invalid-argument', 'Data tidak valid.')
  const orgRef = db.collection('orgs').doc(orgId)
  const bayarRef = orgRef.collection('payments').doc(paymentId)

  return db.runTransaction(async (tx) => {
    await cekAnggota(tx, orgRef, uid)
    const p = (await tx.get(bayarRef)).data()
    if (p?.status !== 'approved') throw new HttpsError('failed-precondition', 'Pembayaran tidak bisa dibatalkan.')
    const period = p.period ?? periodeWIB(p.createdAt.toDate())
    const rekapRef = orgRef.collection('summaries').doc(period)
    const closedUntil = (await tx.get(orgRef)).data()?.closedUntil ?? ''
    if (period <= closedUntil) {
      throw new HttpsError('failed-precondition', 'Bulan pembayaran ini sudah ditutup.')
    }
    // semua dibaca dulu, baru ditulis (syarat transaksi Firestore)
    const tagihan = []
    for (const a of p.allocations) {
      const ref = orgRef.collection('invoices').doc(a.invoiceId)
      tagihan.push({ ref, a, t: (await tx.get(ref)).data() })
    }
    for (const { ref, a, t } of tagihan) {
      const paidAmount = Math.max(0, t.paidAmount - a.amount)
      tx.update(ref, { paidAmount, status: paidAmount === 0 ? 'unpaid' : paidAmount < t.amount ? 'partial' : 'paid' })
    }
    tx.update(bayarRef, { status: 'cancelled', cancelledBy: uid })
    tx.set(rekapRef, { income: FieldValue.increment(-p.amount) }, { merge: true })
    tx.create(orgRef.collection('auditLogs').doc(), {
      actor: uid, action: 'cancelPayment', target: `${p.houseId} ${p.amount}`, createdAt: FieldValue.serverTimestamp(),
    })
    return { period }
  })
}
