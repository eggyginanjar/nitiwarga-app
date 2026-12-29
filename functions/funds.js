// Hitungan kas per komponen iuran. Dipakai server dan aplikasi (tanpa import apa pun).
export const UMUM = 'umum'

export const komponenRumah = (komponen, rumah) =>
  (komponen ?? []).filter((k) => k.aktif !== false && k.nominal > 0 && !(rumah.bebas ?? []).includes(k.id))

// Mengisi komponen sebuah tagihan secara berurutan
export function bagiKeKomponen(tagihan, nominal) {
  const paidItems = { ...(tagihan.paidItems ?? {}) }
  const split = {}
  let sisa = nominal
  for (const i of tagihan.items ?? []) {
    const bayar = Math.min(i.amount - (paidItems[i.id] ?? 0), sisa)
    if (bayar <= 0) continue
    paidItems[i.id] = (paidItems[i.id] ?? 0) + bayar
    split[i.id] = bayar
    sisa -= bayar
  }
  return { paidItems, split }
}

const jumlah = (daftar, ambil) => daftar.reduce((s, x) => s + (ambil(x) ?? 0), 0)

// awal, masuk, keluar, akhir tiap kas untuk satu periode. Tanpa periode: semua transaksi (akhir = saldo sekarang).
export function kasBulan(org, rekap, pengeluaran, period) {
  const sebelum = (p) => period !== undefined && p < period
  const dalam = (p) => period === undefined || p === period
  const hitung = (awalKas, masukDari, keluarDari) => {
    const awal = awalKas + jumlah(rekap.filter((r) => sebelum(r.id)), masukDari)
      - jumlah(pengeluaran.filter((e) => sebelum(e.period) && keluarDari(e)), (e) => e.amount)
    const masuk = jumlah(rekap.filter((r) => dalam(r.id)), masukDari)
    const keluar = jumlah(pengeluaran.filter((e) => dalam(e.period) && keluarDari(e)), (e) => e.amount)
    return { awal, masuk, keluar, akhir: awal + masuk - keluar }
  }
  const total = hitung(org.openingBalance ?? 0, (r) => r.income, () => true)
  const kas = (org.komponen ?? []).map((k) => ({
    id: k.id, nama: k.nama, ...hitung(k.saldoAwal ?? 0, (r) => r.incomeBy?.[k.id], (e) => e.fund === k.id),
  }))
  // Kas Umum = sisa dari total, sehingga jumlah semua kas selalu sama dengan saldo kas
  const umum = { id: UMUM, nama: 'Kas Umum' }
  for (const kunci of ['awal', 'masuk', 'keluar', 'akhir']) umum[kunci] = total[kunci] - jumlah(kas, (k) => k[kunci])
  return [umum, ...kas]
}
