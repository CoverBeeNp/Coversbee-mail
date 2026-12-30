import { describe, expect, it } from 'vitest'
import { audienceByDesign, targetOf, type AudienceRow } from './audience'

function row(values: Partial<AudienceRow> & Pick<AudienceRow, 'gender' | 'age'>): AudienceRow {
  return { day: '2026-11-02', product_name: 'Shield Case', spend: 0, impressions: 0, conversations: 0, deep_conversations: 0, meta_orders: 0, ...values }
}

describe('audienceByDesign', () => {
  it('splits a design by gender and age band, with shares and costs', () => {
    const { designs } = audienceByDesign([
      row({ gender: 'female', age: '18-24', spend: 3, impressions: 600, conversations: 30 }),
      row({ gender: 'female', age: '25-34', spend: 1, impressions: 200, conversations: 10 }),
      row({ gender: 'male', age: '18-24', spend: 4, impressions: 200, conversations: 10 }),
      row({ gender: 'unknown', age: 'Unknown', spend: 0.5, impressions: 10, conversations: 1 }),
    ])
    expect(designs).toHaveLength(1)
    const [shield] = designs
    expect(shield).toMatchObject({ product: 'Shield Case', spend: 8.5, conversations: 51 })
    const [women, men] = shield.genders
    expect(women).toMatchObject({ gender: 'female', conversations: 40, costPerConversation: 0.1, shareOfConversations: 0.8, shareOfImpressions: 0.8 })
    expect(men).toMatchObject({ gender: 'male', conversations: 10, costPerConversation: 0.4, shareOfConversations: 0.2 })
    expect(shield.ages.map((a) => [a.age, a.female, a.male])).toEqual([
      ['18-24', 30, 10],
      ['25-34', 10, 0],
      ['Unknown', 0, 0],
    ])
    // Women's conversations cost 75% less, mostly from 18-24.
    expect(shield.lean).toEqual({ kind: 'gender', gender: 'female', topAge: '18-24', cheaperBy: 0.75 })
  })

  it('calls it even when costs are close', () => {
    const { designs } = audienceByDesign([
      row({ gender: 'female', age: '18-24', spend: 2, conversations: 20 }),
      row({ gender: 'male', age: '18-24', spend: 2.2, conversations: 20 }),
    ])
    expect(designs[0].lean).toEqual({ kind: 'even' })
  })

  it('suggests nothing below 30 conversations', () => {
    const { designs } = audienceByDesign([row({ gender: 'female', age: '18-24', spend: 2, conversations: 29 })])
    expect(designs[0].lean).toEqual({ kind: 'too_few', needed: 30 })
  })

  it('leans to the only gender that responded', () => {
    const { designs } = audienceByDesign([
      row({ gender: 'female', age: '25-34', spend: 2, conversations: 40 }),
      row({ gender: 'male', age: '25-34', spend: 1, conversations: 0 }),
    ])
    expect(designs[0].lean).toEqual({ kind: 'gender', gender: 'female', topAge: '25-34', cheaperBy: 1 })
  })

  it('keeps the date range, orders by spend with unmatched boosts last, and adds everything up', () => {
    const { designs, all } = audienceByDesign(
      [
        row({ product_name: null, gender: 'female', age: '18-24', spend: 9, conversations: 1 }),
        row({ product_name: 'Silicon', gender: 'male', age: '18-24', spend: 2, conversations: 5 }),
        row({ product_name: 'Desert', gender: 'female', age: '18-24', spend: 5, conversations: 5 }),
        row({ product_name: 'Desert', day: '2026-10-01', gender: 'female', age: '18-24', spend: 100, conversations: 100 }),
      ],
      '2026-11-01',
      '2026-11-30'
    )
    expect(designs.map((d) => d.product)).toEqual(['Desert', 'Silicon', null])
    expect(all).toMatchObject({ spend: 16, conversations: 11 })
  })
})

describe('targetOf', () => {
  const target = (...rows: AudienceRow[]) => targetOf(audienceByDesign(rows).all)

  it('picks the cheaper gender and the fewest neighbouring ages with most of its conversations', () => {
    expect(target(
      row({ gender: 'male', age: '18-24', spend: 2, conversations: 40 }),
      row({ gender: 'male', age: '25-34', spend: 2, conversations: 45 }),
      row({ gender: 'male', age: '35-44', spend: 1, conversations: 15 }),
      row({ gender: 'female', age: '45-54', spend: 10, conversations: 90 })
    )).toEqual({ gender: 'male', ages: '18–34', cheaperBy: expect.closeTo(0.55) })
  })

  it('counts both genders when they cost the same, and leaves out children and unknown ages', () => {
    expect(target(
      row({ gender: 'male', age: '65+', spend: 2, conversations: 20 }),
      row({ gender: 'female', age: '55-64', spend: 2, conversations: 20 }),
      row({ gender: 'female', age: '13-17', spend: 5, conversations: 50 }),
      row({ gender: 'male', age: 'Unknown', spend: 5, conversations: 50 })
    )).toEqual({ gender: null, ages: '55+', cheaperBy: null })
  })

  it('says nothing on too few conversations', () => {
    expect(target(row({ gender: 'male', age: '18-24', spend: 1, conversations: 5 }))).toBeNull()
  })
})
