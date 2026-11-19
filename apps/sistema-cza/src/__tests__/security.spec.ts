import { describe, expect, it } from 'vitest'

import { getSafeRedirectPath } from '@/util/security'

describe('getSafeRedirectPath', () => {
  it('preserves same-origin application paths', () => {
    expect(getSafeRedirectPath('/editor?mode=review#selection')).toBe(
      '/editor?mode=review#selection',
    )
  })

  it.each([
    'https://attacker.example/steal',
    '//attacker.example/steal',
    '/\\attacker.example/steal',
    'javascript:alert(1)',
    ['//attacker.example'],
    null,
  ])('rejects an unsafe redirect value: %j', (value) => {
    expect(getSafeRedirectPath(value)).toBe('/')
  })
})
