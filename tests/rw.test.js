import { beforeAll, describe, expect, it } from 'vitest'
import { bolehDitutup, tutupBulan } from '../functions/closing.js'
import { buatUndangan, gabungRw, keluarRw, rapikanKode } from '../functions/rw.js'
import { dbTes } from '../functions/test-db.js'
import { rekapRw } from '../src/lib/rw'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST
const kini = new Date('2027-02-03T03:00:00Z')

describe('aturan tutup bulan', () => {
  it('bulan lalu boleh', () => expect(bolehDitutup('2027-01', '', kini)).toBeNull())
  it('sebelum tanggal tutup buku ditolak', () => expect(bolehDitutup('2027-02', '', kini, 25)).toMatch('25-02-2027'))
  it('mulai tanggal tutup buku boleh', () => expect(bolehDitutup('2027-02', '', kini, 3)).toBeNull())
  it('bulan yang sudah ditutup ditolak', () => expect(bolehDitutup('2026-12', '2027-01', kini)).toMatch('sudah ditutup'))
  it('kode dirapikan', () => expect(rapikanKode(' abcde-fgh23 ')).toBe('ABCDEFGH23'))
  it('total RW hanya dari RT yang sudah tutup bulan', () => {
    const rts = [{ id: 'a', name: 'RT 2', status: 'active' }, { id: 'b', name: 'RT 1', status: 'active' }, { id: 'c', name: 'RT 3', status: 'left' }]
    const r = rekapRw('2027-01', rts, [{ rtId: 'a', period: '2027-01', closingBalance: 10, income: 5, expense: 1, paidCount: 1, unpaidCount: 0 }])
    expect([r.baris.map((b) => b.name), r.sudah, r.total.closingBalance]).toEqual([['RT 1', 'RT 2'], 1, 10])
  })
})

describe.skipIf(!emulator)('RW dan tutup bulan', () => {
  let db, code
  const rt = `rt-${Date.now()}`
  const rw = `rw-${Date.now()}`
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${rt}`).set({ type: 'rt', name: 'RT 01', openingBalance: 1000, parentRwId: null })
    await db.doc(`orgs/${rt}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await db.doc(`orgs/${rw}`).set({ type: 'rw', name: 'RW 05' })
    await db.doc(`orgs/${rw}/members/wati`).set({ uid: 'wati', role: 'owner' })
    await db.doc(`orgs/${rt}/summaries/2027-01`).set({ income: 500 })
    await db.doc(`orgs/${rt}/payments/p1`).set({ status: 'approved', amount: 500, date: '2027-01-10', period: '2027-01' })
    await db.doc(`orgs/${rt}/expenses/e1`).set({ date: '2027-01-08', period: '2027-01', amount: 200 })
    await db.doc(`orgs/${rt}/invoices/h1_2027-01`).set({ period: '2027-01', status: 'paid' })
    await db.doc(`orgs/${rt}/invoices/h2_2027-01`).set({ period: '2027-01', status: 'unpaid' })
  })
  it('bukan pemilik RW tidak bisa mengundang', async () => {
    await expect(buatUndangan(db, 'budi', { orgId: rw })).rejects.toThrow('pemilik')
  })
  it('RT bergabung dengan kode, kode hanya sekali pakai', async () => {
    code = (await buatUndangan(db, 'wati', { orgId: rw }, kini)).code
    expect(await gabungRw(db, 'budi', { orgId: rt, code, preview: true }, kini)).toEqual({ rwName: 'RW 05', cutoffDay: 0 })
    await gabungRw(db, 'budi', { orgId: rt, code }, kini)
    await expect(gabungRw(db, 'budi', { orgId: rt, code }, kini)).rejects.toThrow('tidak berlaku')
  })
  it('tutup bulan mengunci dan mengirim angka saja ke RW', async () => {
    await tutupBulan(db, 'budi', { orgId: rt, period: '2027-01' }, kini)
    const laporan = (await db.doc(`orgs/${rw}/rtReports/${rt}_2027-01`).get()).data()
    expect(laporan).toMatchObject({ openingBalance: 1000, income: 500, expense: 200, closingBalance: 1300, paidCount: 1, unpaidCount: 1 })
    expect((await db.doc(`orgs/${rt}`).get()).data().closedUntil).toBe('2027-01')
    await expect(tutupBulan(db, 'budi', { orgId: rt, period: '2027-01' }, kini)).rejects.toThrow('sudah ditutup')
  })
  it('keluar dari RW', async () => {
    await keluarRw(db, 'budi', { orgId: rt })
    expect((await db.doc(`orgs/${rw}/rts/${rt}`).get()).data().status).toBe('left')
  })
})
