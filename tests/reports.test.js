import { beforeAll, describe, expect, it } from 'vitest'
import { kirimLaporan, ubahLaporan } from '../functions/reports.js'
import { bacaStruk, buatTautanStruk } from '../functions/receipt.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST

describe.skipIf(!emulator)('laporan warga', () => {
  let db, token
  const orgId = `lapor-${Date.now()}`
  const kini = new Date('2027-01-05T03:00:00Z')
  const lapor = () => kirimLaporan(db, { token, category: 'Keamanan', text: 'Gerbang tidak terkunci' }, kini)
  const semua = async () => (await db.collection(`orgs/${orgId}/reports`).get()).docs
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', name: 'RT 1' })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await db.doc(`orgs/${orgId}/members/tono`).set({ uid: 'tono', role: 'ketua' })
    await db.doc(`orgs/${orgId}/houses/h1`).set({ block: 'A', number: '1' })
    token = (await buatTautanStruk(db, 'budi', { orgId, houseId: 'h1' }, kini)).token
  })
  it('isi terlalu pendek ditolak', async () => {
    await expect(kirimLaporan(db, { token, category: 'Keamanan', text: 'hai' }, kini)).rejects.toThrow('10 sampai 500')
  })
  it('maksimal 3 laporan terbuka per rumah', async () => {
    await lapor(); await lapor(); await lapor()
    await expect(lapor()).rejects.toThrow('belum selesai')
  })
  it('ketua hanya melihat', async () => {
    const id = (await semua())[0].id
    await expect(ubahLaporan(db, 'tono', { orgId, reportId: id, status: 'done' })).rejects.toThrow('Peran')
  })
  it('warga melihat status dan balasan', async () => {
    const id = (await semua())[0].id
    await ubahLaporan(db, 'budi', { orgId, reportId: id, status: 'done', reply: 'Sudah diperbaiki' })
    const { laporan } = await bacaStruk(db, { token }, kini)
    expect(laporan).toContainEqual(expect.objectContaining({ status: 'done', reply: 'Sudah diperbaiki' }))
    await expect(lapor()).resolves.toEqual({ ok: true })
  })
})
