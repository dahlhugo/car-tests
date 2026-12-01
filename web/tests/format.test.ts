import { describe, expect, it } from 'vitest'
import { parseCitations, splitMeasurements } from '../src/lib/format'

describe('parseCitations', () => {
  it('splits [rN] markers cleanly without raw HTML interpolation', () => {
    const segs = parseCitations('Quick <script>alert(1)</script> ride [r3][r5].')
    expect(segs).toEqual([
      { type: 'text', value: 'Quick <script>alert(1)</script> ride ' },
      { type: 'cite', reviewId: '3' },
      { type: 'cite', reviewId: '5' },
      { type: 'text', value: '.' },
    ])
  })
})

describe('splitMeasurements', () => {
  it('separates measured values from manufacturer claims and skips unverified rows', () => {
    const { measured, claimed } = splitMeasurements([
      {
        id: 1,
        review_id: 3,
        metric: '0-62mph',
        value: 3.6,
        unit: 's',
        conditions: 'our tests',
        is_manufacturer_claim: false,
        quote_original: '3.6 s',
        quote_verified: true,
        publication: 'What Car?',
        market: 'UK',
        trim: 'Twin Motor',
      },
      {
        id: 2,
        review_id: 3,
        metric: 'range',
        value: 295.0,
        unit: 'mi',
        conditions: null,
        is_manufacturer_claim: true,
        quote_original: '295 mi',
        quote_verified: true,
        publication: 'What Car?',
        market: 'UK',
        trim: 'Twin Motor',
      },
      {
        id: 3,
        review_id: 3,
        metric: 'range',
        value: 999.0,
        unit: 'mi',
        conditions: null,
        is_manufacturer_claim: false,
        quote_original: 'bad',
        quote_verified: false,
        publication: 'What Car?',
        market: 'UK',
        trim: 'Twin Motor',
      },
    ])

    expect(measured).toHaveLength(1)
    expect(measured[0].value).toBe('3.6')
    expect(claimed).toHaveLength(1)
    expect(claimed[0].value).toBe('295')
  })
})
