import { beforeAll, describe, expect, it } from 'vitest'
import { kelolaRumah } from '../functions/house-admin.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST

describe.skipIf(!emulator)('kelola rumah', () => {
  let db
  const orgId = `rumah-${Date.now()}`
  const aksi = (houseId, action, uid = 'budi') => kelolaRumah(db, uid, { orgId, houseId, action })
  const rumah = async (id) => db.doc(`orgs/${orgId}/houses/${id}`).get()
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', plan: 'free' })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
    for (const id of ['R_A_1', 'R_A_2']) await db.doc(`orgs/${orgId}/houses/${id}`).set({ active: true })
    await db.doc(`orgs/${orgId}/payments/p1`).set({ houseId: 'R_A_1', status: 'cancelled' })
    await db.doc(`orgs/${orgId}/invoices/R_A_2_2027-01`).set({ houseId: 'R_A_2' })
  })
  it('bukan pengurus ditolak', async () => {
    await expect(aksi('R_A_1', 'deactivate', 'lain')).rejects.toThrow('bukan pengurus')
  })
  it('tandai kosong lalu aktifkan lagi', async () => {
    await aksi('R_A_1', 'deactivate')
    expect((await rumah('R_A_1')).data().active).toBe(false)
    await aksi('R_A_1', 'activate')
    expect((await rumah('R_A_1')).data().active).toBe(true)
  })
  it('rumah dengan riwayat pembayaran tidak bisa dihapus', async () => {
    await expect(aksi('R_A_1', 'delete')).rejects.toThrow('riwayat pembayaran')
  })
  it('rumah salah input terhapus beserta tagihannya', async () => {
    await aksi('R_A_2', 'delete')
    expect((await rumah('R_A_2')).exists).toBe(false)
    expect((await db.doc(`orgs/${orgId}/invoices/R_A_2_2027-01`).get()).exists).toBe(false)
  })
})
