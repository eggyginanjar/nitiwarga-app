export function tautanWA(phone, pesan) {
  let n = String(phone ?? '').replace(/\D/g, '')
  if (n.startsWith('0')) n = '62' + n.slice(1)
  else if (n.startsWith('8')) n = '62' + n
  // tanpa nomor, WhatsApp meminta memilih kontak
  const tujuan = /^62\d{8,13}$/.test(n) ? n : ''
  return `https://wa.me/${tujuan}?text=${encodeURIComponent(pesan)}`
}
