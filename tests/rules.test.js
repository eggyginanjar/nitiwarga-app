import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collectionGroup, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { ref, uploadBytes } from 'firebase/storage'

let env
const sebagai = (uid) => env.authenticatedContext(uid).firestore()
const pengeluaran = (ubah = {}) => ({ date: '2027-01-05', period: '2027-01', category: 'Kebersihan', amount: 50000, ...ubah })

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-nitiwarga',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    storage: { rules: readFileSync('storage.rules', 'utf8') },
  })
})
afterAll(() => env?.cleanup())

beforeEach(async () => {
  await env.clearFirestore()
  await env.clearStorage()
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore()
    for (const [id, type, plan, uid] of [['rt1', 'rt', 'free', 'budi'], ['rt2', 'rt', 'pro', 'sari'], ['rw1', 'rw', 'rw', 'wati']]) {
      await setDoc(doc(db, 'orgs', id), { type, plan, name: id.toUpperCase(), openingBalance: 0 })
      await setDoc(doc(db, 'orgs', id, 'members', uid), { uid, role: 'owner' })
    }
    await updateDoc(doc(db, 'orgs/rt1'), { closedUntil: '2026-12' })
    await setDoc(doc(db, 'rwInvites/KODE'), { rwId: 'rw1' })
    await setDoc(doc(db, 'orgs/rt1/houses/h1'), { residentName: 'A', duesAmount: 50000, active: true })
    await setDoc(doc(db, 'orgs/rt1/invoices/h1_2027-01'), { status: 'unpaid' })
    await setDoc(doc(db, 'orgs/rt1/summaries/2026-12'), { closedAt: 1 })
    await setDoc(doc(db, 'linkTokens/abc'), { orgId: 'rt1' })
  })
})

describe('pemisahan data', () => {
  it('anggota membaca RT sendiri', () => assertSucceeds(getDoc(doc(sebagai('budi'), 'orgs/rt1/houses/h1'))))
  it('RT lain ditolak', () => assertFails(getDoc(doc(sebagai('sari'), 'orgs/rt1/houses/h1'))))
  it('RW tidak bisa membaca rumah warga RT', () => assertFails(getDoc(doc(sebagai('wati'), 'orgs/rt1/houses/h1'))))
  it('tanpa login ditolak', () => assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'orgs/rt1'))))
  it('bisa mencari keanggotaan sendiri', () => assertSucceeds(getDocs(query(collectionGroup(sebagai('budi'), 'members'), where('uid', '==', 'budi')))))
  it('tidak bisa mencari keanggotaan orang lain', () => assertFails(getDocs(query(collectionGroup(sebagai('budi'), 'members'), where('uid', '==', 'sari')))))
  it('kode undangan RW tertutup', () => assertFails(getDoc(doc(sebagai('budi'), 'rwInvites/KODE'))))
  it('tidak bisa memasang RW sendiri', () => assertFails(updateDoc(doc(sebagai('budi'), 'orgs/rt1'), { parentRwId: 'rw1' })))
  it('tidak bisa membuka kunci bulan', () => assertFails(updateDoc(doc(sebagai('budi'), 'orgs/rt1'), { closedUntil: '' })))
  it('linkTokens tertutup', () => assertFails(getDoc(doc(sebagai('budi'), 'linkTokens/abc'))))
})

describe('hal yang hanya boleh dilakukan server', () => {
  it('tidak bisa menulis setoran langsung', () => assertFails(setDoc(doc(sebagai('budi'), 'orgs/rt1/setoran/s1'), { amount: 1, status: 'confirmed' })))
  it('tidak bisa mengubah nominal setoran', () => assertFails(updateDoc(doc(sebagai('budi'), 'orgs/rt1'), { setoranTarif: {} })))
  it('tidak bisa mengubah paket', () => assertFails(updateDoc(doc(sebagai('budi'), 'orgs/rt1'), { plan: 'pro' })))
  it('tidak bisa mengubah saldo awal', () => assertFails(updateDoc(doc(sebagai('budi'), 'orgs/rt1'), { openingBalance: 999 })))
  it('tidak bisa menandai lunas', () => assertFails(updateDoc(doc(sebagai('budi'), 'orgs/rt1/invoices/h1_2027-01'), { status: 'paid' })))
  it('tidak bisa menambah rumah langsung', () => assertFails(setDoc(doc(sebagai('budi'), 'orgs/rt1/houses/h2'), { duesAmount: 1 })))
  it('ketua tidak bisa mengubah data rumah', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'orgs/rt1/members/tono'), { uid: 'tono', role: 'ketua' }))
    await assertFails(updateDoc(doc(sebagai('tono'), 'orgs/rt1/houses/h1'), { duesAmount: 1 }))
  })
  it('ketua tidak bisa membaca bukti transfer', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'orgs/rt1/members/tono'), { uid: 'tono', role: 'ketua' })
      await setDoc(doc(c.firestore(), 'orgs/rt1/proofs/h1'), { status: 'pending' })
    })
    await assertFails(getDoc(doc(sebagai('tono'), 'orgs/rt1/proofs/h1')))
    await assertSucceeds(getDoc(doc(sebagai('budi'), 'orgs/rt1/proofs/h1')))
  })
  it('pengurus bisa menandai struk sudah dikirim', () => assertSucceeds(updateDoc(doc(sebagai('budi'), 'orgs/rt1/houses/h1'), { dikirim: '2027-01-05' })))
  it('tidak bisa menambah anggota', () => assertFails(setDoc(doc(sebagai('budi'), 'orgs/rt1/members/x'), { uid: 'x', role: 'owner' })))
  it('boleh mengubah nama warga', () => assertSucceeds(updateDoc(doc(sebagai('budi'), 'orgs/rt1/houses/h1'), { residentName: 'B' })))
})

describe('pengeluaran', () => {
  const isi = (period) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'orgs/rt1/expenses/e1'), pengeluaran({ period })))
  const hapus = () => deleteDoc(doc(sebagai('budi'), 'orgs/rt1/expenses/e1'))
  it('tidak bisa dicatat langsung dari aplikasi', () => assertFails(setDoc(doc(sebagai('budi'), 'orgs/rt1/expenses/e2'), pengeluaran())))
  it('periode terbuka bisa dihapus', async () => { await isi('2027-01'); await assertSucceeds(hapus()) })
  it('periode tertutup tidak bisa dihapus', async () => { await isi('2026-12'); await assertFails(hapus()) })
  it('tidak bisa mengubah tanggal tutup buku langsung', () => assertFails(updateDoc(doc(sebagai('budi'), 'orgs/rt1'), { cutoffDay: 1 })))
})

describe('storage', () => {
  const unggah = (uid, org) => uploadBytes(ref(env.authenticatedContext(uid).storage(), `orgs/${org}/receipts/a.jpg`), new Uint8Array([1]), { contentType: 'image/jpeg' })
  it('paket gratis ditolak', () => assertFails(unggah('budi', 'rt1')))
  it('PRO diterima', () => assertSucceeds(unggah('sari', 'rt2')))
  it('bukan anggota ditolak', () => assertFails(unggah('budi', 'rt2')))
})
