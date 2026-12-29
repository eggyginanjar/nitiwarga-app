import { akhirPeriode, awalPeriode } from '../../functions/period.js'

const tgl = (t) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const rentang = (period, hariTutup = 0) => `${tgl(awalPeriode(period, hariTutup))} - ${tgl(akhirPeriode(period, hariTutup))}`

export const rupiah = (n) => (n < 0 ? '-' : '') + 'Rp ' + Math.abs(n).toLocaleString('id-ID')

export const namaBulan = (p) =>
  new Date(`${p}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })

// Tanggal hari ini menurut WIB (YYYY-MM-DD)
export const hariIni = (sekarang = new Date()) => new Date(sekarang.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10)

export function saldoKas(saldoAwal, rekap, pengeluaran) {
  return saldoAwal + rekap.reduce((s, r) => s + (r.income ?? 0), 0) - pengeluaran.reduce((s, e) => s + e.amount, 0)
}

// Pemasukan diambil dari rekap (id = periode), pengeluaran dari daftar transaksi
export function laporanBulan(period, saldoAwalKas, rekap, pengeluaran) {
  const awal = saldoKas(saldoAwalKas, rekap.filter((r) => r.id < period), pengeluaran.filter((e) => e.period < period))
  const masuk = rekap.find((r) => r.id === period)?.income ?? 0
  const rincian = pengeluaran.filter((e) => e.period === period).sort((a, b) => a.date.localeCompare(b.date))
  const keluar = rincian.reduce((s, e) => s + e.amount, 0)
  return { awal, masuk, keluar, akhir: awal + masuk - keluar, rincian }
}

export function teksLaporan(nama, period, l, lunas, total, hariTutup = 0, kas = []) {
  return [
    `*Laporan Kas ${nama}*`,
    `${namaBulan(period)} (${rentang(period, hariTutup)})`,
    '',
    `Saldo awal: ${rupiah(l.awal)}`,
    `Pemasukan: ${rupiah(l.masuk)}`,
    `Pengeluaran: ${rupiah(l.keluar)}`,
    ...l.rincian.map((e) => `- ${e.category}${e.note ? ` (${e.note})` : ''}: ${rupiah(e.amount)}`),
    `*Saldo akhir: ${rupiah(l.akhir)}*`,
    ...(kas.length > 1 ? ['', '*Saldo per kas*', ...kas.map((k) => `- ${k.nama}: ${rupiah(k.akhir)} (masuk ${rupiah(k.masuk)}, keluar ${rupiah(k.keluar)})`)] : []),
    '',
    `Iuran bulan ini: ${lunas} dari ${total} rumah lunas`,
  ].join('\n')
}

// Rumah aktif, ditambah rumah kosong yang masih menunggak. tagihanTerbuka: yang belum atau sebagian dibayar.
export function ringkasanRumah(rumah, tagihanTerbuka) {
  const menunggak = new Set(tagihanTerbuka.filter((t) => t.paidAmount < t.amount).map((t) => t.houseId))
  const dihitung = rumah.filter((r) => r.active || menunggak.has(r.id))
  const belum = dihitung.filter((r) => menunggak.has(r.id)).length
  return { lunas: dihitung.length - belum, belum }
}
