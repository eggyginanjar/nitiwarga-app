import { beforeAll, describe, expect, it } from 'vitest'
import { buatOrg } from '../functions/orgs.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST
const isi = (name, type = 'rw') => ({ type, name, openingBalance: 0 })

describe.skipIf(!emulator)('batas RT/RW per akun', () => {
  let db
  const uid = `akun-${Date.now()}`
  beforeAll(() => { db = dbTes() })
  it('membuat organisasi beserta pemiliknya', async () => {
    const { orgId } = await buatOrg(db, uid, isi('RW 01'))
    expect((await db.doc(`orgs/${orgId}/members/${uid}`).get()).data()).toMatchObject({ uid, role: 'owner' })
  })
  it('yang keempat ditolak', async () => {
    await buatOrg(db, uid, isi('RW 02'))
    await buatOrg(db, uid, isi('RW 03'))
    await expect(buatOrg(db, uid, isi('RW 04'))).rejects.toThrow('maksimal')
  })
  it('akun lain tidak terpengaruh', async () => {
    await expect(buatOrg(db, `${uid}-lain`, isi('RW 05'))).resolves.toHaveProperty('orgId')
  })
})
