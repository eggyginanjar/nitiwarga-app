import { describe, expect, it } from 'vitest'
import { laporanBulan, saldoKas, teksLaporan } from '../src/lib/kas'

const rekap = [{ id: '2026-12', income: 100 }, { id: '2027-01', income: 50 }]
const keluar = [
  { period: '2026-12', date: '2026-12-02', category: 'Kebersihan', amount: 30 },
  { period: '2027-01', date: '2027-01-03', category: 'Keamanan', amount: 20 },
]

describe('kas', () => {
  it('saldo sekarang', () => expect(saldoKas(1000, rekap, keluar)).toBe(1100))
  it('saldo akhir bulan lalu menjadi saldo awal', () => {
    expect(laporanBulan('2027-01', 1000, rekap, keluar)).toMatchObject({ awal: 1070, masuk: 50, keluar: 20, akhir: 1100 })
  })
  it('teks laporan tidak memuat nama warga', () => {
    const teks = teksLaporan('RT 03', '2027-01', laporanBulan('2027-01', 1000, rekap, keluar), 2, 3)
    expect(teks).toContain('2 dari 3 rumah lunas')
    expect(teks).toContain('Keamanan')
  })
})
