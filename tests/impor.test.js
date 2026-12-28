import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readSheet } from 'read-excel-file/node'
import { bacaBaris } from '../src/lib/impor'

describe('membaca Excel', () => {
  it('template terbaca tanpa galat', async () => {
    const { rows, galat } = bacaBaris(await readSheet(readFileSync('public/template-rumah.xlsx')))
    expect(galat).toEqual([])
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ block: 'A', number: '1', arrearsMonths: 0 })
  })
  it('menerima format rupiah dan menandai baris salah', () => {
    const { rows, galat } = bacaBaris([['Nomor', 'Iuran'], ['1', 'Rp 50.000'], ['2', 'gratis'], [null, null], [null, 5]])
    expect(rows[0].duesAmount).toBe(50000)
    expect(galat).toHaveLength(2)
  })
})
