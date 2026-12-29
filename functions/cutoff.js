import { HttpsError } from 'firebase-functions/v2/https'
import { periodeBuku, tanggalWIB } from './period.js'

// Menyimpan tanggal tutup buku lalu menyusun ulang transaksi yang periodenya belum ditutup
export async function terapkanTutupBuku(db, orgId, hariTutup) {
  const orgRef = db.collection('orgs').doc(orgId)
  await db.runTransaction(async (tx) => {
    const org = (await tx.get(orgRef)).data()
    const closed = org.closedUntil ?? ''
    const baca = async (nama) => (await tx.get(orgRef.collection(nama))).docs.map((d) => ({ id: d.id, ...d.data() }))
    const [keluaran, bayaran, rekap, setoran] =
      [await baca('expenses'), await baca('payments'), await baca('summaries'), await baca('contributions')]

    tx.update(orgRef, { cutoffDay: hariTutup })
    for (const e of keluaran) {
      if (e.period <= closed || !e.date) continue
      const period = periodeBuku(e.date, hariTutup, closed)
      if (period !== e.period) tx.update(orgRef.collection('expenses').doc(e.id), { period })
    }
    const masuk = new Map(rekap.filter((r) => r.id > closed).map((r) => [r.id, 0]))
    const perKas = new Map()
    const kunci = new Set(rekap.flatMap((r) => Object.keys(r.incomeBy ?? {})))
    for (const p of bayaran) {
      if (p.status !== 'approved' || p.period <= closed) continue
      const tanggal = p.date ?? (p.createdAt?.toDate ? tanggalWIB(p.createdAt.toDate()) : null)
      const period = tanggal ? periodeBuku(tanggal, hariTutup, closed) : p.period
      if (period !== p.period) tx.update(orgRef.collection('payments').doc(p.id), { period })
      masuk.set(period, (masuk.get(period) ?? 0) + p.amount)
      for (const [k, v] of Object.entries(p.split ?? {})) {
        kunci.add(k)
        const isi = perKas.get(period) ?? {}
        perKas.set(period, { ...isi, [k]: (isi[k] ?? 0) + v })
      }
    }
    // pemasukan RW dari setoran RT
    for (const s of setoran) {
      if (s.status !== 'confirmed' || s.period <= closed) continue
      const period = periodeBuku(s.date, hariTutup, closed)
      if (period !== s.period) tx.update(orgRef.collection('contributions').doc(s.id), { period })
      masuk.set(period, (masuk.get(period) ?? 0) + s.amount)
    }
    for (const [period, income] of masuk) {
      const incomeBy = Object.fromEntries([...kunci].map((k) => [k, perKas.get(period)?.[k] ?? 0]))
      tx.set(orgRef.collection('summaries').doc(period), { income, ...(kunci.size ? { incomeBy } : {}) }, { merge: true })
    }
  })
}

export async function aturTutupBuku(db, uid, data) {
  const { orgId, cutoffDay } = data ?? {}
  if (typeof orgId !== 'string' || !orgId || orgId.includes('/')) throw new HttpsError('invalid-argument', 'Data tidak valid.')
  if (!Number.isInteger(cutoffDay) || cutoffDay < 0 || cutoffDay > 28) {
    throw new HttpsError('invalid-argument', 'Pilih tanggal 1 sampai 28, atau akhir bulan.')
  }
  const orgRef = db.collection('orgs').doc(orgId)
  const org = await db.runTransaction(async (tx) => {
    const anggota = await tx.get(orgRef.collection('members').doc(uid))
    if (anggota.data()?.role !== 'owner') throw new HttpsError('permission-denied', 'Hanya pemilik yang bisa melakukan ini.')
    return (await tx.get(orgRef)).data()
  })
  if (org.type === 'rt' && org.parentRwId) {
    throw new HttpsError('failed-precondition', 'Tanggal tutup buku RT ini diatur oleh RW.')
  }
  await terapkanTutupBuku(db, orgId, cutoffDay)
  if (org.type === 'rw') {
    const rts = await orgRef.collection('rts').where('status', '==', 'active').get()
    for (const rt of rts.docs) await terapkanTutupBuku(db, rt.id, cutoffDay)
  }
  return { cutoffDay }
}
