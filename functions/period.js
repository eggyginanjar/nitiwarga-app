// Aturan periode buku. Dipakai server dan aplikasi.
// hariTutup: 1-28, atau 0 untuk akhir bulan.

export const tanggalWIB = (sekarang = new Date()) => new Date(sekarang.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10)

export function bulanBerikut(period) {
  const [t, b] = period.split('-').map(Number)
  return new Date(Date.UTC(t, b, 1)).toISOString().slice(0, 7)
}

// Tanggal terakhir yang masuk periode tersebut
export function akhirPeriode(period, hariTutup = 0) {
  if (hariTutup) return `${period}-${String(hariTutup).padStart(2, '0')}`
  const [t, b] = period.split('-').map(Number)
  return new Date(Date.UTC(t, b, 0)).toISOString().slice(0, 10)
}

export function awalPeriode(period, hariTutup = 0) {
  if (!hariTutup) return `${period}-01`
  const [t, b] = period.split('-').map(Number)
  return new Date(Date.UTC(t, b - 2, hariTutup + 1)).toISOString().slice(0, 10)
}

// Periode tempat sebuah transaksi dibukukan. Periode yang sudah ditutup dilewati.
export function periodeBuku(tanggal, hariTutup = 0, closedUntil = '') {
  const bulan = tanggal.slice(0, 7)
  const menurutTanggal = tanggal > akhirPeriode(bulan, hariTutup) ? bulanBerikut(bulan) : bulan
  return menurutTanggal > closedUntil ? menurutTanggal : bulanBerikut(closedUntil)
}

// Nominal setoran yang berlaku pada suatu bulan. tarif: { 'YYYY-MM': nominal mulai bulan itu }
export function tarifUntuk(tarif, period) {
  const mulai = Object.keys(tarif ?? {}).filter((k) => k <= period).sort().pop()
  return mulai ? tarif[mulai] : 0
}

export function hitungSetoran(daftar, tarif, bulan) {
  const jumlah = (status) => daftar.filter((s) => s.forPeriod === bulan && s.status === status).reduce((t, s) => t + s.amount, 0)
  const tagihan = tarifUntuk(tarif, bulan)
  const diterima = jumlah('confirmed')
  const menunggu = jumlah('pending')
  return { tagihan, diterima, menunggu, kurang: Math.max(0, tagihan - diterima - menunggu) }
}
