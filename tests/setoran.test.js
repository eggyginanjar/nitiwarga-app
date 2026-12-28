import { beforeAll, describe, expect, it } from 'vitest'
import { aturTutupBuku } from '../functions/cutoff.js'
import { hitungSetoran, tarifUntuk } from '../functions/period.js'
import { aturSetoran, laporSetoran, putuskanSetoran } from '../functions/setoran.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST

describe('nominal setoran', () => {
  const tarif = { '2027-01': 100, '2027-04': 150 }
  it('mengikuti bulan berlakunya', () => {
    expect(['2026-12', '2027-03', '2027-05'].map((b) => tarifUntuk(tarif, b))).toEqual([0, 100, 150])
  })
  it('yang menunggu mengurangi kekurangan, yang ditolak tidak', () => {
    const d = [{ forPeriod: '2027-01', status: 'pending', amount: 30 }, { forPeriod: '2027-01', status: 'rejected', amount: 50 }]
    expect(hitungSetoran(d, tarif, '2027-01').kurang).toBe(70)
  })
})

describe.skipIf(!emulator)('setoran RT ke RW', () => {
  let db
  const rt = `srt-${Date.now()}`
  const rw = `srw-${Date.now()}`
  const kini = new Date('2027-01-10T03:00:00Z')
  const lapor = (setoranId, amount) =>
    laporSetoran(db, 'budi', { orgId: rt, setoranId, forPeriod: '2027-01', amount, date: '2027-01-09', method: 'cash' }, kini)
  const putus = (setoranId, action) => putuskanSetoran(db, 'wati', { orgId: rw, contributionId: `${rt}_${setoranId}`, action })
  const masuk = async () => (await db.doc(`orgs/${rw}/summaries/2027-01`).get()).data().income
  const keluar = async () => (await db.doc(`orgs/${rt}/expenses/setoran_${rt}_setoran-0001`).get())

  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${rt}`).set({ type: 'rt', name: 'RT 03', parentRwId: rw })
    await db.doc(`orgs/${rt}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await db.doc(`orgs/${rw}`).set({ type: 'rw', name: 'RW 05' })
    await db.doc(`orgs/${rw}/members/wati`).set({ uid: 'wati', role: 'owner' })
    await db.doc(`orgs/${rw}/rts/${rt}`).set({ name: 'RT 03', status: 'active' })
  })
  it('hanya pengurus RW yang menentukan nominal', async () => {
    const data = { orgId: rw, rtId: rt, amount: 100000, from: '2027-01' }
    await expect(aturSetoran(db, 'budi', data)).rejects.toThrow('bukan pengurus')
    await aturSetoran(db, 'wati', data)
  })
  it('laporan RT tidak boleh melebihi kewajiban, dan kas belum berubah', async () => {
    await lapor('setoran-0001', 60000)
    await expect(lapor('setoran-0002', 50000)).rejects.toThrow('melebihi')
    expect((await keluar()).exists).toBe(false)
  })
  it('RT tidak bisa mengonfirmasi sendiri', async () => {
    await expect(putuskanSetoran(db, 'budi', { orgId: rw, contributionId: `${rt}_setoran-0001`, action: 'confirm' })).rejects.toThrow('bukan pengurus')
  })
  it('konfirmasi mencatat di kedua kas, hanya sekali', async () => {
    await putus('setoran-0001', 'confirm')
    expect((await keluar()).data()).toMatchObject({ amount: 60000, period: '2027-01', source: 'setoran' })
    expect(await masuk()).toBe(60000)
    await expect(putus('setoran-0001', 'confirm')).rejects.toThrow('sudah diproses')
  })
  it('ganti tanggal tutup buku tidak menghilangkan pemasukan RW', async () => {
    await aturTutupBuku(db, 'wati', { orgId: rw, cutoffDay: 25 })
    expect(await masuk()).toBe(60000)
  })
  it('pembatalan mengembalikan kedua kas', async () => {
    await putus('setoran-0001', 'cancel')
    expect((await keluar()).exists).toBe(false)
    expect(await masuk()).toBe(0)
  })
})
