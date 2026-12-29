// Nomor dalam format 62…, atau kosong jika tidak dikenali
export function nomorWA(phone) {
  let n = String(phone ?? '').replace(/\D/g, '')
  if (n.startsWith('0')) n = '62' + n.slice(1)
  else if (n.startsWith('8')) n = '62' + n
  return /^62\d{8,13}$/.test(n) ? n : ''
}

// tanpa nomor, WhatsApp meminta memilih kontak
export const tautanWA = (phone, pesan) => `https://wa.me/${nomorWA(phone)}?text=${encodeURIComponent(pesan)}`
