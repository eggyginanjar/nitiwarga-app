// Dipakai tes saja: koneksi admin ke emulator
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

export const dbTes = () => getFirestore(initializeApp({ projectId: 'demo-nitiwarga' }, 'tes'))
