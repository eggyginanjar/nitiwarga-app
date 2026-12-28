import { HttpsError } from 'firebase-functions/v2/https'

export const UANG = ['owner', 'bendahara']
export const DATA_RUMAH = ['owner', 'bendahara', 'sekretaris']

export function cekPeran(anggota, boleh) {
  if (!anggota.exists) throw new HttpsError('permission-denied', 'Anda bukan pengurus di sini.')
  if (!boleh.includes(anggota.data().role)) {
    throw new HttpsError('permission-denied', 'Peran Anda tidak bisa melakukan ini.')
  }
}
