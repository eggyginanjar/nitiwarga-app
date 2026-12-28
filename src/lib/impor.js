// Mengubah isi sheet (array baris) menjadi data rumah
const KOLOM = {
  blok: 'block', nomor: 'number', nama: 'residentName', hp: 'phone',
  iuran: 'duesAmount', 'tunggakan (bulan)': 'arrearsMonths',
}

const angka = (v) => {
  if (v === null || v === undefined || v === '') return undefined
  if (typeof v === 'number') return v
  // menerima "50000", "50.000", "Rp 50.000"
  const s = String(v).trim().replace(/^rp\s*/i, '')
  return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(s) ? Number(s.replace(/\./g, '')) : NaN
}

export function bacaBaris(sheet) {
  const [judul = [], ...isi] = sheet
  const kunci = judul.map((j) => KOLOM[String(j ?? '').trim().toLowerCase()])
  if (!kunci.includes('number')) throw new Error('Kolom "Nomor" tidak ditemukan. Gunakan template.')

  const rows = []
  const galat = []
  isi.forEach((baris, i) => {
    if (baris.every((v) => v === null || v === '')) return
    const r = {}
    kunci.forEach((k, c) => {
      if (!k) return
      const v = baris[c]
      if (k === 'duesAmount' || k === 'arrearsMonths') r[k] = angka(v)
      else r[k] = v === null || v === undefined ? '' : String(v).trim()
    })
    const no = i + 2
    if (!r.number) galat.push(`Baris ${no}: nomor rumah kosong`)
    else if (!/^[A-Za-z0-9 -]{1,10}$/.test(r.number) || !/^[A-Za-z0-9 -]{0,10}$/.test(r.block ?? ''))
      galat.push(`Baris ${no}: blok/nomor hanya huruf, angka, spasi, atau "-" (maks. 10)`)
    else if (Number.isNaN(r.duesAmount)) galat.push(`Baris ${no}: iuran bukan angka`)
    else if (r.arrearsMonths !== undefined && !(Number.isInteger(r.arrearsMonths) && r.arrearsMonths >= 0 && r.arrearsMonths <= 12))
      galat.push(`Baris ${no}: tunggakan harus 0 sampai 12 bulan`)
    else if (!/^[0-9+ -]{0,20}$/.test(r.phone ?? '')) galat.push(`Baris ${no}: nomor HP tidak valid`)
    else if ((r.residentName ?? '').length > 60) galat.push(`Baris ${no}: nama terlalu panjang`)
    else rows.push(r)
  })
  return { rows, galat }
}
