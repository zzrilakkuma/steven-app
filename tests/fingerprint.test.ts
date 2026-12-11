import { describe, expect, it } from 'vitest'
import { fingerprint, samePlace } from '@/lib/fingerprint'

const base = {
  sectionId: 5,
  address: '信義區-吳興街284巷',
  floorText: '3F/7F',
  areaPing: 12.3,
  layoutText: '1房1廳',
}
const fp = (o: Partial<Parameters<typeof fingerprint>[0]> = {}) =>
  fingerprint({ ...base, ...o })

describe('fingerprint', () => {
  it('full-width and half-width addresses match', () => {
    expect(fp({ address: '信義區－吳興街２８４巷' })).toBe(fp())
  })
  it('removes whitespace', () => {
    expect(fp({ address: ' 信義區-吳興街 284巷 ' })).toBe(fp())
  })
  it('trims 弄/號 after 巷', () => {
    expect(fp({ address: '信義區-吳興街284巷5弄3號' })).toBe(fp())
  })
  it('trims 號 after 路/段 when there is no 巷', () => {
    expect(fp({ address: '汐止區-新台五路一段100號' })).toBe(
      fp({ address: '汐止區-新台五路一段' }),
    )
  })
  it('different lanes differ', () => {
    expect(fp({ address: '信義區-吳興街285巷' })).not.toBe(fp())
  })
  it('area rounds to 0.5', () => {
    expect(fp({ areaPing: 12.4 })).toBe(fp({ areaPing: 12.3 }))
    expect(fp({ areaPing: 13.0 })).not.toBe(fp({ areaPing: 12.3 }))
  })
  it('different floors differ', () => {
    expect(fp({ floorText: '4F/7F' })).not.toBe(fp())
  })
  it('null area and empty address are deterministic', () => {
    expect(fp({ areaPing: null })).toBe(fp({ areaPing: null }))
    expect(fp({ address: '' })).toBe(fp({ address: '  ' }))
  })
})

describe('samePlace', () => {
  const P: { fp: string; lat: number | null; lng: number | null } = { fp: fp(), lat: 25.033, lng: 121.5654 }
  it('different fingerprints are not the same', () => {
    expect(samePlace(P, { ...P, fp: fp({ floorText: '4F/7F' }) })).toBe(false)
  })
  it('same fp within 30m', () => {
    expect(samePlace(P, { ...P, lat: 25.0331 })).toBe(true)
  })
  it('same fp but 100m apart is false', () => {
    expect(samePlace(P, { ...P, lat: 25.0339 })).toBe(false)
  })
  it('one side without coordinates is not merged', () => {
    expect(samePlace(P, { ...P, lat: null, lng: null })).toBe(false)
    expect(samePlace({ ...P, lat: null, lng: null }, { ...P, lat: null, lng: null })).toBe(false)
  })
  const located = (f: string) => ({ fp: f, lat: 25.033, lng: 121.5654 })
  it('never merges on empty address', () => {
    const f = fp({ address: '' })
    expect(samePlace(located(f), located(f))).toBe(false)
  })
  it('never merges on district-only address', () => {
    for (const address of ['信義區', '信義區-']) {
      const f = fp({ address })
      expect(samePlace(located(f), located(f))).toBe(false)
    }
  })
  it('never merges when area is null', () => {
    const f = fp({ areaPing: null })
    expect(samePlace(located(f), located(f))).toBe(false)
  })
  it('never merges when floor is empty', () => {
    const f = fp({ floorText: '' })
    expect(samePlace(located(f), located(f))).toBe(false)
  })
  it('never merges when layout is empty', () => {
    const f = fp({ layoutText: '' })
    expect(samePlace(located(f), located(f))).toBe(false)
  })
  it('merges identical complete fingerprints with coordinates', () => {
    expect(samePlace(located(fp()), located(fp()))).toBe(true)
  })
})
