import { describe, expect, it } from 'vitest'
import { DISTRICTS } from './nepalDistricts'
import { districtOf } from './places'

describe('DISTRICTS', () => {
  it('has all 77 districts once', () => {
    expect(new Set(DISTRICTS.map((d) => d.name)).size).toBe(77)
  })
})

describe('districtOf', () => {
  it('knows districts, towns, areas and courier spellings', () => {
    expect(districtOf('Kathmandu Inside Ring Road')).toBe('Kathmandu')
    expect(districtOf(' butwal ')).toBe('Rupandehi')
    expect(districtOf('Haraiya Rupandehi')).toBe('Rupandehi')
    expect(districtOf('Nepaljung')).toBe('Banke')
    expect(districtOf('Nawalparasi')).toBe('Nawalparasi West')
    expect(districtOf('Parsa Chitwan')).toBe('Chitwan')
  })
  it('leaves names it does not know off the map', () => {
    expect(districtOf('C1')).toBeNull()
    expect(districtOf('')).toBeNull()
    // Part of a word is not a match.
    expect(districtOf('Dangsing')).toBeNull()
  })
  it('only sends places to districts on the map', () => {
    const names = new Set(DISTRICTS.map((d) => d.name))
    for (const place of ['Pokhara', 'Dharan', 'Daldale', 'Gamgadi', 'Damauli', 'Birgunj', 'Hetauda', 'Beni']) expect(names.has(districtOf(place)!)).toBe(true)
  })
})
