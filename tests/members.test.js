import { beforeAll, describe, expect, it } from 'vitest'
import { buatOrg } from '../functions/orgs.js'
import { undangPengurus, gabungPengurus, kelolaPengurus } from '../functions/members.js'
import { catatPengeluaran } from '../functions/expenses.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST
const token = (name) => ({ name, email: `${name}@contoh.id` })

describe.skipIf(!emulator)('undang pengurus', () => {
  let db, orgId
  const lama = `lama-${Date.now()}`
  const baru = `baru-${Date.now()}`
  const peran = async (uid) => (await db.doc(`orgs/${orgId}/members/${uid}`).get()).data()?.role
  const undang = (role) => undangPengurus(db, lama, token('Lama'), { orgId, role })

  beforeAll(async () => {
    db = dbTes()
    ;({ orgId } = await buatOrg(db, lama, { type: 'rw', name: 'RW 09', openingBalance: 0, alamat: ' Jl. Melati ' }))
  })
  it('alamat tersimpan', async () => {
    expect((await db.doc(`orgs/${orgId}`).get()).data().alamat).toBe('Jl. Melati')
  })
  it('gabung memakai kode, sekali pakai', async () => {
    const { code } = await undang('ketua')
    await gabungPengurus(db, baru, token('Baru'), { code })
    expect(await peran(baru)).toBe('ketua')
    await expect(gabungPengurus(db, 'orang-lain', token('X'), { code })).rejects.toThrow('tidak berlaku')
  })
  it('ketua tidak bisa mencatat pengeluaran', async () => {
    await expect(catatPengeluaran(db, baru, { orgId, expenseId: 'uji-ketua-001', category: 'Lain', amount: 1000, date: '2026-12-01', note: '' }))
      .rejects.toThrow('Peran')
  })
  it('selain penanggung jawab tidak bisa mengundang', async () => {
    await expect(undangPengurus(db, baru, token('Baru'), { orgId, role: 'bendahara' })).rejects.toThrow('Hanya')
  })
  it('serah terima memindahkan tanggung jawab, data tetap', async () => {
    await kelolaPengurus(db, lama, { orgId, targetUid: baru, action: 'transfer' })
    expect(await peran(baru)).toBe('owner')
    expect(await peran(lama)).toBe('ketua')
    expect((await db.doc(`orgs/${orgId}`).get()).data().name).toBe('RW 09')
  })
  it('pengurus lama bisa keluar', async () => {
    await kelolaPengurus(db, lama, { orgId, targetUid: lama, action: 'remove' })
    expect(await peran(lama)).toBeUndefined()
  })
})
