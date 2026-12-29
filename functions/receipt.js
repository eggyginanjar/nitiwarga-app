import { randomBytes } from 'node:crypto'
import { Timestamp } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { cekPeran, UANG } from './roles.js'
import { tanggalWIB } from './period.js'

export const HARI_TAUTAN = 60
const sah = (v) => typeof v === 'string' && /^[^/]{1,60}$/.test(v)
const tidakBerlaku = () => { throw new HttpsError('not-found', 'Tautan struk tidak berlaku. Minta yang baru ke pengurus RT.') }
// warga berganti atau datanya dihapus: tautan lama otomatis mati
export const penghuni = (rumah) => `${rumah.residentName ?? ''}|${rumah.phone ?? ''}`

export async function buatTautanStruk(db, uid, data, sekarang = new Date()) {
  const { orgId, houseId } = data ?? {}
  if (!sah(orgId) || !sah(houseId)) throw new HttpsError('invalid-argument', 'Data tidak valid.')
  const orgRef = db.collection('orgs').doc(orgId)
  const simpanRef = orgRef.collection('receiptLinks').doc(houseId)
  const baru = randomBytes(24).toString('base64url')

  return db.runTransaction(async (tx) => {
    cekPeran(await tx.get(orgRef.collection('members').doc(uid)), UANG)
    const rumah = (await tx.get(orgRef.collection('houses').doc(houseId))).data()
    if (!rumah) throw new HttpsError('not-found', 'Rumah tidak ditemukan.')
    const lama = (await tx.get(simpanRef)).data()?.token
    const isiLama = lama ? (await tx.get(db.collection('linkTokens').doc(lama))).data() : null
    const token = isiLama?.penghuni === penghuni(rumah) ? lama : baru
    tx.set(db.collection('linkTokens').doc(token), {
      orgId, houseId, penghuni: penghuni(rumah),
      expiresAt: Timestamp.fromMillis(sekarang.getTime() + HARI_TAUTAN * 86400000),
    })
    tx.set(simpanRef, { token })
    return { token, hari: HARI_TAUTAN }
  })
}

// Isi struk hanya yang perlu dilihat warga: tanpa nomor HP dan tanpa data rumah lain
export function susunStruk(org, rumah, tagihan, pembayaran) {
  const belum = tagihan.filter((t) => t.paidAmount < t.amount).sort((a, b) => a.period.localeCompare(b.period))
    .map((t) => ({
      period: t.period,
      sisa: t.amount - t.paidAmount,
      dibayar: t.paidAmount,
      rincian: (t.items ?? []).map((i) => ({ nama: i.nama, sisa: i.amount - (t.paidItems?.[i.id] ?? 0) }))
        .filter((i) => i.sisa > 0),
    }))
  const namaItem = Object.fromEntries(tagihan.flatMap((t) => (t.items ?? []).map((i) => [i.id, i.nama])))
  const bayar = pembayaran.filter((p) => p.status === 'approved').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
    .map((p) => ({
      date: p.date,
      amount: p.amount,
      method: p.method,
      periode: (p.allocations ?? []).map((a) => a.period),
      rincian: Object.entries(p.split ?? {}).map(([id, amount]) => ({ nama: namaItem[id] ?? 'Iuran', amount })),
    }))
  return {
    nama: org.name,
    alamat: org.alamat ?? '',
    infoBayar: org.infoBayar ?? '',
    rumah: `${rumah.block ?? ''} ${rumah.number}`.trim(),
    warga: rumah.residentName ?? '',
    tagihan: belum,
    total: belum.reduce((s, t) => s + t.sisa, 0),
    pembayaran: bayar,
  }
}

// Memeriksa token; mengembalikan rumah yang dibukanya
export async function bukaToken(db, token, sekarang = new Date()) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(token)) tidakBerlaku()
  const t = (await db.collection('linkTokens').doc(token).get()).data()
  if (!t?.houseId || t.expiresAt.toMillis() < sekarang.getTime()) tidakBerlaku()
  const orgRef = db.collection('orgs').doc(t.orgId)
  const rumah = (await orgRef.collection('houses').doc(t.houseId).get()).data()
  if (!rumah || penghuni(rumah) !== t.penghuni) tidakBerlaku()
  return { orgId: t.orgId, houseId: t.houseId, rumah }
}

// Dipanggil tanpa login: token acak yang panjang adalah kuncinya
export async function bacaStruk(db, data, sekarang = new Date()) {
  const t = await bukaToken(db, data?.token, sekarang)
  const { rumah } = t
  const orgRef = db.collection('orgs').doc(t.orgId)
  const org = (await orgRef.get()).data()
  const ambil = async (nama) => (await orgRef.collection(nama).where('houseId', '==', t.houseId).get()).docs.map((d) => d.data())
  const [tagihan, pembayaran] = await Promise.all([ambil('invoices'), ambil('payments')])
  const b = (await orgRef.collection('proofs').doc(t.houseId).get()).data()
  const bukti = b ? { status: b.status, amount: b.amount, date: b.date, reason: b.reason ?? '' } : null
  // hanya laporan penghuni saat ini
  const laporan = (await ambil('reports')).filter((l) => l.penghuni === penghuni(rumah))
    .sort((a, b) => b.createdMs - a.createdMs).slice(0, 5)
    .map(({ category, text, status, reply, date }) => ({ category, text, status, reply, date }))
  return { ...susunStruk(org, rumah, tagihan, pembayaran), tanggal: tanggalWIB(sekarang), bukti, laporan }
}
