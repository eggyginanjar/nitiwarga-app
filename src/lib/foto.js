// Mengecilkan foto di HP sebelum dikirim
export async function kecilkanFoto(file, maks = 400_000) {
  const gambar = await createImageBitmap(file)
  for (let sisi = 1200, mutu = 0.75; sisi >= 400; sisi -= 200, mutu -= 0.1) {
    const skala = Math.min(1, sisi / Math.max(gambar.width, gambar.height))
    const kanvas = document.createElement('canvas')
    kanvas.width = Math.round(gambar.width * skala)
    kanvas.height = Math.round(gambar.height * skala)
    const ctx = kanvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, kanvas.width, kanvas.height)
    ctx.drawImage(gambar, 0, 0, kanvas.width, kanvas.height)
    const hasil = kanvas.toDataURL('image/jpeg', mutu)
    if (hasil.length <= maks) return hasil
  }
  throw new Error('Foto terlalu besar.')
}
