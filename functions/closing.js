import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'

import { akhirPeriode, tanggalWIB } from './period.js'

// Periode boleh ditutup mulai tanggal tutup bukunya
export function bolehDitutup(period, closedUntil, sekarang = new Date(), hariTutup = 0) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period ?? '')) return 'Bulan tidak valid.'
  if (period <= (closedUntil ?? '')) return 'Bulan ini sudah ditutup.'
  const batas = akhirPeriode(period, hariTutup)
  if (tanggalWIB(sekarang) < batas) return `Periode ini baru bisa ditutup mulai ${batas.split('-').reverse().join('-')}.`
  return null
}

export async function tutupBulan(db, uid, data, sekarang = new Date()) {
  const { orgId, period } = data ?? {}
  if (typeof orgId !== 'string' || !orgId || orgId.includes('/')) throw new HttpsError('invalid-argument', 'RT tidak valid.')
  const orgRef = db.collection('orgs').doc(orgId)

  return db.runTransaction(async (tx) => {
    if (!(await tx.get(orgRef.collection('members').doc(uid))).exists) {
      throw new HttpsError('permission-denied', 'Anda bukan pengurus RT ini.')
    }
    const org = (await tx.get(orgRef)).data()
    if (org?.type !== 'rt') throw new HttpsError('failed-precondition', 'Tutup bulan hanya untuk RT.')
    const alasan = bolehDitutup(period, org.closedUntil, sekarang, org.cutoffDay ?? 0)
    if (alasan) throw new HttpsError('failed-precondition', alasan)

    const rekap = (await tx.get(orgRef.collection('summaries'))).docs.map((d) => ({ id: d.id, ...d.data() }))
    const keluaran = (await tx.get(orgRef.collection('expenses'))).docs.map((d) => d.data())
    const tagihan = (await tx.get(orgRef.collection('invoices').where('period', '==', period))).docs.map((d) => d.data())

    const jumlah = (daftar, kunci) => daftar.reduce((s, x) => s + (x[kunci] ?? 0), 0)
    const openingBalance = org.openingBalance
      + jumlah(rekap.filter((r) => r.id < period), 'income')
      - jumlah(keluaran.filter((e) => e.period < period), 'amount')
    const income = rekap.find((r) => r.id === period)?.income ?? 0
    const expense = jumlah(keluaran.filter((e) => e.period === period), 'amount')
    const paidCount = tagihan.filter((t) => t.status === 'paid').length
    const hasil = {
      openingBalance, income, expense,
      closingBalance: openingBalance + income - expense,
      paidCount, unpaidCount: tagihan.length - paidCount,
      cutoffDay: org.cutoffDay ?? 0,
    }

    const waktu = FieldValue.serverTimestamp()
    tx.set(orgRef.collection('summaries').doc(period), { ...hasil, closedAt: waktu, closedBy: uid }, { merge: true })
    tx.update(orgRef, { closedUntil: period })
    if (org.parentRwId) {
      // hanya angka rekap yang dikirim ke RW, tanpa nama atau data rumah
      tx.set(db.collection('orgs').doc(org.parentRwId).collection('rtReports').doc(`${orgId}_${period}`),
        { rtId: orgId, name: org.name, period, ...hasil, closedAt: waktu })
    }
    tx.create(orgRef.collection('auditLogs').doc(), { actor: uid, action: 'closeMonth', target: period, createdAt: waktu })
    return { period, terkirimKeRw: !!org.parentRwId }
  })
}
