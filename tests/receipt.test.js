import { beforeAll, describe, expect, it } from 'vitest'
import { bacaStruk, buatTautanStruk, susunStruk } from '../functions/receipt.js'
import { buatPdf } from '../src/lib/pdf.js'
import { dbTes } from '../functions/test-db.js'

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST

describe('isi struk', () => {
  it('menghitung sisa per komponen tanpa nomor HP', () => {
    const s = susunStruk({ name: 'RT 1' }, { block: 'A', number: '1', phone: '0812' }, [
      { period: '2027-01', amount: 30, paidAmount: 10, paidItems: { a: 10 }, items: [{ id: 'a', nama: 'Aman', amount: 25 }, { id: 'b', nama: 'Mati', amount: 5 }] },
    ], [])
    expect(s.total).toBe(20)
    expect(s.tagihan[0].rincian).toEqual([{ nama: 'Aman', sisa: 15 }, { nama: 'Mati', sisa: 5 }])
    expect(JSON.stringify(s)).not.toContain('0812')
  })
  it('membuat berkas PDF', () => {
    const teks = new TextDecoder('latin1').decode(buatPdf([{ kiri: 'Uji (1)', kanan: 'Rp 5.000' }]))
    expect(teks.startsWith('%PDF-1.4')).toBe(true)
    expect(teks).toContain('(Uji \\(1\\)) Tj')
  })
})

describe.skipIf(!emulator)('tautan struk', () => {
  let db, token
  const orgId = `struk-${Date.now()}`
  const kini = new Date('2027-01-05T03:00:00Z')
  const rumah = () => db.doc(`orgs/${orgId}/houses/h1`)
  beforeAll(async () => {
    db = dbTes()
    await db.doc(`orgs/${orgId}`).set({ type: 'rt', name: 'RT 1' })
    await db.doc(`orgs/${orgId}/members/budi`).set({ uid: 'budi', role: 'owner' })
    await rumah().set({ block: 'A', number: '1', residentName: 'Sari', phone: '0812' })
    token = (await buatTautanStruk(db, 'budi', { orgId, houseId: 'h1' }, kini)).token
  })
  it('bisa dibuka tanpa login dan dipakai ulang', async () => {
    expect((await bacaStruk(db, { token }, kini)).warga).toBe('Sari')
    expect((await buatTautanStruk(db, 'budi', { orgId, houseId: 'h1' }, kini)).token).toBe(token)
  })
  it('bukan pengurus tidak bisa membuat', async () => {
    await expect(buatTautanStruk(db, 'lain', { orgId, houseId: 'h1' }, kini)).rejects.toThrow('bukan pengurus')
  })
  it('token salah atau kedaluwarsa ditolak', async () => {
    await expect(bacaStruk(db, { token: 'x'.repeat(32) }, kini)).rejects.toThrow('tidak berlaku')
    await expect(bacaStruk(db, { token }, new Date('2027-04-01T00:00:00Z'))).rejects.toThrow('tidak berlaku')
  })
  it('mati saat warga berganti', async () => {
    await rumah().set({ block: 'A', number: '1', residentName: 'Tono', phone: '0813' })
    await expect(bacaStruk(db, { token }, kini)).rejects.toThrow('tidak berlaku')
  })
})
