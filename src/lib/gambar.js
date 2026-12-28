// Menggambar teks laporan menjadi PNG untuk dibagikan ke grup
export function buatGambar(teks) {
  const lebar = 1080
  const tepi = 64
  const kanvas = document.createElement('canvas')
  const ctx = kanvas.getContext('2d')
  const huruf = (tebal) => `${tebal ? 'bold ' : ''}36px system-ui, sans-serif`

  const baris = []
  for (const asli of teks.split('\n')) {
    const tebal = asli.startsWith('*')
    ctx.font = huruf(tebal)
    let sekarang = ''
    for (const kata of asli.replaceAll('*', '').split(' ')) {
      const coba = sekarang ? `${sekarang} ${kata}` : kata
      if (sekarang && ctx.measureText(coba).width > lebar - tepi * 2) {
        baris.push([sekarang, tebal])
        sekarang = kata
      } else sekarang = coba
    }
    baris.push([sekarang, tebal])
  }

  kanvas.width = lebar
  kanvas.height = tepi * 2 + baris.length * 54
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, kanvas.width, kanvas.height)
  ctx.fillStyle = '#0f172a'
  baris.forEach(([t, tebal], i) => {
    ctx.font = huruf(tebal)
    ctx.fillText(t, tepi, tepi + 40 + i * 54)
  })
  return new Promise((selesai) => kanvas.toBlob(selesai, 'image/png'))
}
