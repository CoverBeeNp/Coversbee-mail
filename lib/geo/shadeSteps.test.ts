import { describe, expect, it } from 'vitest'
import { shadeOf, shadeSteps } from './shadeSteps'

describe('shadeSteps', () => {
  it('spreads uneven figures over round steps', () => {
    expect(shadeSteps(600)).toEqual([0, 2, 5, 20, 100])
    expect(shadeSteps(3)).toEqual([0])
    expect(shadeSteps(0)).toEqual([0])
  })
  it('finds the step a value is in', () => {
    const steps = [0, 2, 10]
    expect([0, 1, 2, 9, 10, 500].map((v) => shadeOf(v, steps))).toEqual([null, 0, 1, 1, 2, 2])
  })
})
