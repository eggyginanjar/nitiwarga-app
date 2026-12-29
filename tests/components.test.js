import { beforeAll, describe, expect, it } from 'vitest'
import { bagiKeKomponen, kasBulan } from '../functions/funds.js'
import { aturKomponen } from '../functions/components.js'
import { batalkanPembayaran, buatTagihan, catatPembayaran } from '../functions/billing.js'
import { catatPengeluaran } from '../functions/expenses.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST

describe('pembagian komponen', () => {
  it('mengisi berurutan dan melanjutkan sisa', () => {
    const tagihan = { items: [{ id: 'a', amount: 10 }, { id: 'b', amount: 20 }], paidItems: { a: 4 } }
    expect(bagiKeKomponen(tagihan, 11)).toEqual({ split: { a: 6, b: 5 }, paidItems: { a: 10, b: 5 } })
  })
  it('jumlah semua kas sama dengan saldo', () => {
    const org = { openingBalance: 100, komponen: [{ id: 'k', nama: 'K', saldoAwal: 40 }] }
    const kas = kasBulan(org, [{ id: '2027-01', income: 50, incomeBy: { k: 30 } }], [{ period: '2027-01', amount: 10, fund: 'k' }])
    expect(kas.map((k) => k.akhir)).toEqual([80, 60])
  })
})

describe.skipIf(!emulator)('kas per komponen', () => {
  let db, aman, mati
  const orgId = `komponen-${Date.now()}`
  const kini = new Date('2027-01-05T03:00:00Z')
  const bayar = (amount, paymentId) => ({ orgId, houseId: 'R_A_1', paymentId, amount, method: 'cash' })
  const keluar = (amount, fund, expenseId) => ({ orgId, expenseId, date: '2027-01-05', category: 'Lainnya', amount, note: '', fund })
  const org = async () => (await db.doc(`orgs/${orgId}`).get()).data()
  const rekap = async () => (await db.doc(`orgs/${orgId}/summaries/2027-01`).get()).data()

  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', plan: 'free', openingBalance: 100000 })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await db.doc(`orgs/${orgId}/houses/R_A_1`).set({ active: true, duesAmount: 50000 })
    await aturKomponen(db, 'budi', { orgId, komponen: [
      { nama: 'Keamanan', nominal: 25000, saldoAwal: 0 }, { nama: 'Kematian', nominal: 5000, saldoAwal: 20000 },
    ] })
    ;[aman, mati] = (await org()).komponen.map((k) => k.id)
  })
  it('tagihan berisi rincian komponen', async () => {
    await buatTagihan(db, 'budi', orgId, kini)
    const t = (await db.doc(`orgs/${orgId}/invoices/R_A_1_2027-01`).get()).data()
    expect(t.amount).toBe(30000)
    expect(t.items.map((i) => i.amount)).toEqual([25000, 5000])
  })
  it('pembayaran masuk ke kas masing-masing', async () => {
    await catatPembayaran(db, 'budi', bayar(27000, 'bayar-komp-01'), kini)
    expect((await rekap()).incomeBy).toEqual({ [aman]: 25000, [mati]: 2000 })
  })
  it('kas kematian tidak bisa dipakai melebihi saldonya', async () => {
    await expect(catatPengeluaran(db, 'budi', keluar(23000, mati, 'keluar-komp-01'), kini)).rejects.toThrow('tidak cukup')
    await catatPengeluaran(db, 'budi', keluar(22000, mati, 'keluar-komp-02'), kini)
  })
  it('kas umum tidak boleh memakai uang komponen', async () => {
    await expect(catatPengeluaran(db, 'budi', keluar(90000, 'umum', 'keluar-komp-03'), kini)).rejects.toThrow('Kas Umum')
  })
  it('batal bayar mengembalikan tiap kas', async () => {
    await batalkanPembayaran(db, 'budi', { orgId, paymentId: 'bayar-komp-01' })
    expect((await rekap()).incomeBy).toEqual({ [aman]: 0, [mati]: 0 })
  })
  it('komponen lama tidak bisa dihapus', async () => {
    await expect(aturKomponen(db, 'budi', { orgId, komponen: [] })).rejects.toThrow('dinonaktifkan')
  })
})
