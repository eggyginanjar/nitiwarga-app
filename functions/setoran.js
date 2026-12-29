import { cekPeran, UANG } from './roles.js'
import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { hitungSetoran, periodeBuku, tanggalWIB } from './period.js'

const sah = (v) => typeof v === 'string' && v.length > 0 && v.length <= 100 && !v.includes('/')
const bulanSah = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v ?? '')
const gagal = (pesan, kode = 'failed-precondition') => { throw new HttpsError(kode, pesan) }

async function cekAnggota(tx, orgRef, uid) {
  cekPeran(await tx.get(orgRef.collection('members').doc(uid)), UANG)
}

// RW menentukan nominal setoran sebuah RT, berlaku mulai bulan "from"
export async function aturSetoran(db, uid, data) {
  const { orgId, rtId, amount, from } = data ?? {}
  if (!sah(orgId) || !sah(rtId) || !bulanSah(from) || !Number.isInteger(amount) || amount < 0 || amount > 1e9) {
    gagal('Data tidak valid.', 'invalid-argument')
  }
  const rwRef = db.collection('orgs').doc(orgId)
  const rtsRef = rwRef.collection('rts').doc(rtId)
  return db.runTransaction(async (tx) => {
    await cekAnggota(tx, rwRef, uid)
    const rt = (await tx.get(rtsRef)).data()
    if (rt?.status !== 'active') gagal('RT ini tidak terhubung.')
    // nominal yang baru juga menggantikan jadwal bulan-bulan sesudahnya
    const tarif = Object.fromEntries(Object.entries(rt.tarif ?? {}).filter(([k]) => k < from))
    tarif[from] = amount
    tx.update(rtsRef, { tarif })
    tx.update(db.collection('orgs').doc(rtId), { setoranTarif: tarif })
    return { ok: true }
  })
}

// Bendahara RT melaporkan sudah menyetor; kas belum berubah sampai RW mengonfirmasi
export async function laporSetoran(db, uid, data, sekarang = new Date()) {
  const { orgId, setoranId, forPeriod, amount, date, method } = data ?? {}
  if (!sah(orgId) || !/^[A-Za-z0-9-]{10,40}$/.test(setoranId ?? '') || !bulanSah(forPeriod)
    || !Number.isInteger(amount) || amount <= 0 || amount > 1e9 || !['cash', 'transfer'].includes(method)
    || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || date > tanggalWIB(sekarang)) {
    gagal('Isian setoran tidak valid.', 'invalid-argument')
  }
  const rtRef = db.collection('orgs').doc(orgId)
  const id = `${orgId}_${setoranId}`

  return db.runTransaction(async (tx) => {
    await cekAnggota(tx, rtRef, uid)
    const rt = (await tx.get(rtRef)).data()
    if (rt?.type !== 'rt' || !rt.parentRwId) gagal('RT ini belum terhubung ke RW.')
    if ((await tx.get(rtRef.collection('setoran').doc(id))).exists) return { sudahTercatat: true }
    const riwayat = (await tx.get(rtRef.collection('setoran'))).docs.map((d) => d.data()).filter((s) => s.rwId === rt.parentRwId)
    const { kurang } = hitungSetoran(riwayat, rt.setoranTarif, forPeriod)
    if (amount > kurang) gagal('Nominal melebihi kekurangan setoran bulan itu.')

    const isi = {
      rtId: orgId, rtName: rt.name, rwId: rt.parentRwId, forPeriod, amount, date, method,
      status: 'pending', createdAt: FieldValue.serverTimestamp(),
    }
    tx.create(rtRef.collection('setoran').doc(id), isi)
    tx.create(db.collection('orgs').doc(rt.parentRwId).collection('contributions').doc(id), isi)
    return { sudahTercatat: false }
  })
}

// action: confirm, reject, atau cancel (membatalkan yang sudah dikonfirmasi)
export async function putuskanSetoran(db, uid, data) {
  const { orgId, contributionId, action } = data ?? {}
  if (!sah(orgId) || !sah(contributionId) || !['confirm', 'reject', 'cancel'].includes(action)) {
    gagal('Data tidak valid.', 'invalid-argument')
  }
  const rwRef = db.collection('orgs').doc(orgId)
  const rwDoc = rwRef.collection('contributions').doc(contributionId)

  return db.runTransaction(async (tx) => {
    await cekAnggota(tx, rwRef, uid)
    const s = (await tx.get(rwDoc)).data()
    if (s?.status !== (action === 'cancel' ? 'confirmed' : 'pending')) gagal('Setoran ini sudah diproses.')
    const rtRef = db.collection('orgs').doc(s.rtId)
    const rtDoc = rtRef.collection('setoran').doc(contributionId)
    const keluaran = rtRef.collection('expenses').doc(`setoran_${contributionId}`)
    const rw = (await tx.get(rwRef)).data()
    const rt = (await tx.get(rtRef)).data()
    const catat = (aksi) => tx.create(rwRef.collection('auditLogs').doc(), {
      actor: uid, action: `${aksi}Contribution`, target: `${s.rtName} ${s.amount}`, createdAt: FieldValue.serverTimestamp(),
    })

    if (action === 'reject') {
      tx.update(rwDoc, { status: 'rejected' })
      tx.update(rtDoc, { status: 'rejected' })
    } else if (action === 'confirm') {
      if (rt.parentRwId !== orgId) gagal('RT ini sudah tidak terhubung.')
      const periodeRt = periodeBuku(s.date, rt.cutoffDay ?? 0, rt.closedUntil ?? '')
      const periodeRw = periodeBuku(s.date, rw.cutoffDay ?? 0, rw.closedUntil ?? '')
      tx.create(keluaran, {
        date: s.date, period: periodeRt, category: 'Setoran RW', amount: s.amount, ...(rt.kasSetoran && rt.kasSetoran !== 'umum' ? { fund: rt.kasSetoran } : {}), note: `Iuran ${s.forPeriod}`, source: 'setoran',
      })
      tx.set(rwRef.collection('summaries').doc(periodeRw), { income: FieldValue.increment(s.amount) }, { merge: true })
      tx.update(rwDoc, { status: 'confirmed', period: periodeRw })
      tx.update(rtDoc, { status: 'confirmed' })
    } else {
      const lama = (await tx.get(keluaran)).data()
      if (lama.period <= (rt.closedUntil ?? '') || s.period <= (rw.closedUntil ?? '')) {
        gagal('Tidak bisa dibatalkan, periodenya sudah ditutup.')
      }
      tx.delete(keluaran)
      tx.set(rwRef.collection('summaries').doc(s.period), { income: FieldValue.increment(-s.amount) }, { merge: true })
      tx.update(rwDoc, { status: 'cancelled' })
      tx.update(rtDoc, { status: 'cancelled' })
    }
    catat(action)
    return { ok: true }
  })
}
