import { namaBulan, rupiah } from './kas'

// Satu baris per RT aktif; laporan null berarti belum tutup bulan
export function rekapRw(period, rts, reports) {
  const baris = rts
    .filter((r) => r.status === 'active')
    .map((r) => ({ id: r.id, name: r.name, laporan: reports.find((x) => x.rtId === r.id && x.period === period) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }))
  const total = { closingBalance: 0, income: 0, expense: 0, paidCount: 0, unpaidCount: 0 }
  let sudah = 0
  for (const { laporan } of baris) {
    if (!laporan) continue
    sudah++
    for (const k in total) total[k] += laporan[k]
  }
  return { baris, total, sudah }
}

export function teksRekapRw(nama, period, { baris, total, sudah }) {
  return [
    `*Rekap Kas RT - ${nama}*`,
    namaBulan(period),
    '',
    ...baris.map(({ name, laporan: l }) => l
      ? `- ${name}: saldo ${rupiah(l.closingBalance)}, ${l.paidCount} dari ${l.paidCount + l.unpaidCount} rumah lunas`
      : `- ${name}: belum tutup bulan`),
    '',
    `Total ${sudah} dari ${baris.length} RT yang sudah tutup bulan`,
    `Pemasukan: ${rupiah(total.income)}`,
    `Pengeluaran: ${rupiah(total.expense)}`,
    `*Saldo: ${rupiah(total.closingBalance)}*`,
  ].join('\n')
}
