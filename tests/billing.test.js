import { beforeAll, describe, expect, it } from 'vitest'
import { alokasikan, batalkanPembayaran, buatTagihan, catatPembayaran, periodeWIB } from '../functions/billing.js'
import { dbTes } from '../functions/test-db.js'
import { tautanWA } from '../src/lib/wa'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST

describe('hitungan', () => {
  it('membayar tagihan tertua dulu', () => {
    const t = [{ id: 'b', period: '2027-02', amount: 50, paidAmount: 0 }, { id: 'a', period: '2027-01', amount: 50, paidAmount: 0 }]
    const { hasil, sisa } = alokasikan(t, 70)
    expect(hasil.map((h) => [h.invoiceId, h.amount, h.lunas])).toEqual([['a', 50, true], ['b', 20, false]])
    expect(sisa).toBe(0)
  })
  it('periode mengikuti WIB', () => expect(periodeWIB(new Date('2026-12-31T18:00:00Z'))).toBe('2027-01'))
  it('nomor WA diubah ke 62', () => expect(tautanWA('0812-3456-7890', 'hai')).toBe('https://wa.me/6281234567890?text=hai'))
})

describe.skipIf(!emulator)('tagihan dan pembayaran', () => {
  let db
  const orgId = `bayar-${Date.now()}`
  const kini = new Date('2027-01-05T03:00:00Z')
  const bayar = (amount, paymentId) => ({ orgId, houseId: 'R_A_1', paymentId, amount, method: 'cash' })
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', plan: 'free' })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await db.doc(`orgs/${orgId}/houses/R_A_1`).set({ active: true, duesAmount: 50000 })
  })
  it('tagihan tidak terbit ganda', async () => {
    expect((await buatTagihan(db, 'budi', orgId, kini)).dibuat).toBe(1)
    expect((await buatTagihan(db, 'budi', orgId, kini)).dibuat).toBe(0)
  })
  it('bayar sebagian, lalu kiriman ulang diabaikan', async () => {
    await catatPembayaran(db, 'budi', bayar(20000, 'bayar-000001'), kini)
    expect((await catatPembayaran(db, 'budi', bayar(20000, 'bayar-000001'), kini)).sudahTercatat).toBe(true)
    expect((await db.doc(`orgs/${orgId}/invoices/R_A_1_2027-01`).get()).data()).toMatchObject({ paidAmount: 20000, status: 'partial' })
    expect((await db.doc(`orgs/${orgId}/summaries/2027-01`).get()).data().income).toBe(20000)
  })
  it('kelebihan bayar ditolak', async () => {
    await expect(catatPembayaran(db, 'budi', bayar(40000, 'bayar-000002'), kini)).rejects.toThrow('melebihi')
  })
  it('bukan pengurus ditolak', async () => {
    await expect(catatPembayaran(db, 'lain', bayar(1000, 'bayar-000003'), kini)).rejects.toThrow('bukan pengurus')
  })
  it('pembatalan mengembalikan tagihan dan kas, hanya sekali', async () => {
    const data = { orgId, paymentId: 'bayar-000001' }
    await batalkanPembayaran(db, 'budi', data)
    expect((await db.doc(`orgs/${orgId}/invoices/R_A_1_2027-01`).get()).data()).toMatchObject({ paidAmount: 0, status: 'unpaid' })
    expect((await db.doc(`orgs/${orgId}/summaries/2027-01`).get()).data().income).toBe(0)
    await expect(batalkanPembayaran(db, 'budi', data)).rejects.toThrow('tidak bisa dibatalkan')
  })
})
