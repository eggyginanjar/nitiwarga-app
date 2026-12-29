import { beforeAll, describe, expect, it } from 'vitest'
import { kirimBukti, periksaBukti } from '../functions/proofs.js'
import { bacaStruk, buatTautanStruk } from '../functions/receipt.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST
const image = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='

describe.skipIf(!emulator)('bukti transfer warga', () => {
  let db, token
  const orgId = `bukti-${Date.now()}`
  const kini = new Date('2027-01-05T03:00:00Z')
  const kirim = (amount) => kirimBukti(db, { token, amount, date: '2027-01-04', image }, kini)
  const periksa = (action, uid = 'budi') => periksaBukti(db, uid, { orgId, houseId: 'h1', action, reason: 'buram' }, kini)
  const data = async (p) => (await db.doc(`orgs/${orgId}/${p}`).get()).data()
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', name: 'RT 1' })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await db.doc(`orgs/${orgId}/houses/h1`).set({ block: 'A', number: '1' })
    await db.doc(`orgs/${orgId}/invoices/h1_2027-01`).set({ houseId: 'h1', period: '2027-01', amount: 50000, paidAmount: 0, status: 'unpaid' })
    token = (await buatTautanStruk(db, 'budi', { orgId, houseId: 'h1' }, kini)).token
  })
  it('nominal berlebih dan file bukan foto ditolak', async () => {
    await expect(kirim(60000)).rejects.toThrow('melebihi')
    await expect(kirimBukti(db, { token, amount: 1000, date: '2027-01-04', image: 'data:text/html;base64,AAAA' }, kini)).rejects.toThrow('Foto')
  })
  it('hanya satu bukti menunggu', async () => {
    await kirim(50000)
    await expect(kirim(50000)).rejects.toThrow('masih diperiksa')
  })
  it('bukan pengurus tidak bisa memeriksa', async () => {
    await expect(periksa('approve', 'lain')).rejects.toThrow('bukan pengurus')
  })
  it('ditolak: kas tidak berubah, foto dihapus, warga melihat alasan', async () => {
    await periksa('reject')
    expect((await data('proofs/h1')).image).toBe('')
    expect((await data('invoices/h1_2027-01')).paidAmount).toBe(0)
    expect((await bacaStruk(db, { token }, kini)).bukti).toMatchObject({ status: 'rejected', reason: 'buram' })
  })
  it('diterima: tercatat sekali sebagai transfer', async () => {
    await kirim(50000)
    await periksa('approve')
    await expect(periksa('approve')).rejects.toThrow('sudah diperiksa')
    expect((await data('invoices/h1_2027-01')).status).toBe('paid')
    expect((await data('summaries/2027-01')).income).toBe(50000)
  })
})
