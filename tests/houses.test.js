import { beforeAll, describe, expect, it } from 'vitest'
import { imporRumah, periodeSebelumnya } from '../functions/houses.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST
const baris = (n, ubah = {}) => Array.from({ length: n }, (_, i) => ({ block: 'A', number: String(i + 1), ...ubah }))

describe('periode tunggakan', () => {
  it('melewati pergantian tahun menurut WIB', () => {
    expect(periodeSebelumnya(2, new Date('2026-12-31T18:00:00Z'))).toEqual(['2026-11', '2026-12'])
  })
})

describe.skipIf(!emulator)('imporRumah', () => {
  let db
  const orgId = `uji-${Date.now()}`
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', plan: 'free', defaultDues: 50000 })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
  })
  it('bukan anggota ditolak', async () => {
    await expect(imporRumah(db, 'orang-lain', orgId, baris(1))).rejects.toThrow('bukan pengurus')
  })
  it('membuat rumah dan tagihan tunggakan', async () => {
    expect(await imporRumah(db, 'budi', orgId, baris(2, { arrearsMonths: 3 }))).toEqual({ ditambah: 2, dilewati: 0 })
    expect((await db.collection(`orgs/${orgId}/invoices`).get()).size).toBe(6)
  })
  it('rumah yang sama dilewati', async () => {
    expect(await imporRumah(db, 'budi', orgId, baris(3))).toEqual({ ditambah: 1, dilewati: 2 })
  })
  it('batas 30 rumah paket gratis', async () => {
    await expect(imporRumah(db, 'budi', orgId, baris(31))).rejects.toThrow('maksimal 30')
  })
})
