// PDF A5 sederhana (huruf bawaan Helvetica), tanpa pustaka tambahan
const LEBAR = 420, TINGGI = 595, TEPI = 36, UKURAN = 10, JARAK = 16

// lebar huruf Helvetica (per 1000) untuk meratakan nominal ke kanan
const lebarTeks = (t, tebal) => [...t].reduce((s, c) =>
  s + (c === ' ' || c === '.' ? 278 : c === '-' ? 333 : c === 'R' ? 722 : c === 'p' && tebal ? 611 : 556), 0) * UKURAN / 1000

const aman = (t) => String(t).replace(/[^\x20-\x7e\xa0-\xff]/g, (c) => (c === '\u00a0' ? ' ' : '?')).replace(/[\\()]/g, '\\$&')
const potong = (t, n) => (t.length > n ? `${t.slice(0, n - 3)}...` : t)

export function buatPdf(baris) {
  const halaman = [[]]
  let y = TINGGI - TEPI - UKURAN
  for (const b of baris) {
    if (y < TEPI) {
      halaman.push([])
      y = TINGGI - TEPI - UKURAN
    }
    const isi = halaman.at(-1)
    const tulis = (teks, x) => isi.push(`BT /F${b.tebal ? 2 : 1} ${UKURAN} Tf ${x.toFixed(2)} ${y} Td (${aman(teks)}) Tj ET`)
    if (b.garis) isi.push(`0.5 w ${TEPI} ${y + 4} m ${LEBAR - TEPI} ${y + 4} l S`)
    else {
      tulis(potong(b.kiri, b.kanan ? 45 : 64), TEPI)
      if (b.kanan) tulis(b.kanan, LEBAR - TEPI - lebarTeks(b.kanan, b.tebal))
    }
    y -= JARAK
  }

  const huruf = (nama) => `<< /Type /Font /Subtype /Type1 /BaseFont /${nama} /Encoding /WinAnsiEncoding >>`
  const objek = ['<< /Type /Catalog /Pages 2 0 R >>', '', huruf('Helvetica'), huruf('Helvetica-Bold')]
  const anak = []
  for (const isi of halaman) {
    const aliran = isi.join('\n')
    anak.push(`${objek.length + 1} 0 R`)
    objek.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LEBAR} ${TINGGI}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${objek.length + 2} 0 R >>`)
    objek.push(`<< /Length ${aliran.length} >>\nstream\n${aliran}\nendstream`)
  }
  objek[1] = `<< /Type /Pages /Count ${halaman.length} /Kids [${anak.join(' ')}] >>`

  // semua karakter satu byte, jadi panjang teks sama dengan posisi byte
  let pdf = '%PDF-1.4\n'
  const posisi = objek.map((o, i) => {
    const awal = pdf.length
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`
    return awal
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objek.length + 1}\n0000000000 65535 f \n${posisi.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
  pdf += `trailer\n<< /Size ${objek.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0))
}

// Membagikan lewat menu HP bila bisa, kalau tidak diunduh
export async function bagikanPdf(baris, nama) {
  const file = new File([buatPdf(baris)], nama, { type: 'application/pdf' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {})
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
