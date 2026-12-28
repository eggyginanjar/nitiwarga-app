import { beforeAll, describe, expect, it } from 'vitest'
import { aturTutupBuku } from '../functions/cutoff.js'
import { catatPengeluaran } from '../functions/expenses.js'
import { awalPeriode, periodeBuku } from '../functions/period.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST

describe('periode buku', () => {
  it('sampai tanggal tutup buku masuk bulan itu', () => expect(periodeBuku('2026-12-25', 25)).toBe('2026-12'))
  it('setelahnya masuk bulan berikutnya', () => expect(periodeBuku('2026-12-28', 25)).toBe('2027-01'))
  it('setelah ditutup lebih awal, masuk bulan berikutnya', () => expect(periodeBuku('2026-12-25', 25, '2026-12')).toBe('2027-01'))
  it('akhir bulan', () => expect(periodeBuku('2026-12-31', 0)).toBe('2026-12'))
  it('awal periode', () => expect(awalPeriode('2027-01', 25)).toBe('2026-12-26'))
})

describe.skipIf(!emulator)('mengatur tanggal tutup buku', () => {
  let db
  const orgId = `buku-${Date.now()}`
  const kini = new Date('2026-12-28T03:00:00Z')
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', openingBalance: 0 })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await db.doc(`orgs/${orgId}/payments/p1`).set({ status: 'approved', amount: 700, date: '2026-12-28', period: '2026-12' })
    await db.doc(`orgs/${orgId}/summaries/2026-12`).set({ income: 700 })
  })
  it('transaksi terbuka disusun ulang, pengeluaran baru ikut aturan', async () => {
    await aturTutupBuku(db, 'budi', { orgId, cutoffDay: 25 })
    expect((await db.doc(`orgs/${orgId}/summaries/2026-12`).get()).data().income).toBe(0)
    expect((await db.doc(`orgs/${orgId}/summaries/2027-01`).get()).data().income).toBe(700)
    const data = { orgId, expenseId: 'keluar-000001', date: '2026-12-27', category: 'Kebersihan', amount: 100 }
    expect((await catatPengeluaran(db, 'budi', data, kini)).period).toBe('2027-01')
  })
})
