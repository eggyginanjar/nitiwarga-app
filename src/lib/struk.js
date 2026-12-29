import { namaBulan, rupiah } from './kas'

export const tanggal = (t) => new Date(`${t}T00:00:00Z`)
  .toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const caraBayar = (m) => (m === 'cash' ? 'Tunai' : 'Transfer')

// Baris struk untuk PDF: { kiri, kanan?, tebal?, garis? }
export function barisStruk(s) {
  const b = [
    { kiri: s.nama, tebal: true },
    ...(s.alamat ? [{ kiri: s.alamat }] : []),
    { kiri: `Rumah ${s.rumah}${s.warga ? ` - ${s.warga}` : ''}` },
    { kiri: `Keadaan per ${tanggal(s.tanggal)}` },
    { garis: true },
    { kiri: s.total ? 'Tagihan belum lunas' : 'Tidak ada tunggakan', tebal: true },
  ]
  for (const t of s.tagihan) {
    b.push({ kiri: namaBulan(t.period), kanan: rupiah(t.sisa), tebal: true })
    for (const i of t.rincian) b.push({ kiri: `   ${i.nama}`, kanan: rupiah(i.sisa) })
  }
  if (s.total) b.push({ garis: true }, { kiri: 'Total', kanan: rupiah(s.total), tebal: true })
  if (s.pembayaran.length) {
    b.push({ garis: true }, { kiri: 'Pembayaran terakhir', tebal: true })
    for (const p of s.pembayaran) {
      b.push({ kiri: `${tanggal(p.date)} (${caraBayar(p.method)})`, kanan: rupiah(p.amount) })
      for (const i of p.rincian) b.push({ kiri: `   ${i.nama}`, kanan: rupiah(i.amount) })
    }
  }
  b.push({ garis: true }, { kiri: 'Dibuat dengan NitiWarga' })
  return b
}

export function pesanStruk(s, url) {
  return [
    `Yth. warga ${s.rumah},`,
    s.total
      ? `iuran ${s.nama} yang belum lunas sebesar ${rupiah(s.total)} (${s.tagihan.map((t) => namaBulan(t.period)).join(', ')}).`
      : `iuran ${s.nama} Anda tidak ada tunggakan.`,
    '',
    `Rincian dan struk PDF: ${url}`,
    'Terima kasih.',
  ].join('\n')
}
