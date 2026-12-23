import { describe, expect, it } from 'vitest'

import { displayApiContractVersion, supportsApiContract } from './version'

describe('supportsApiContract', () => {
  it('accepts the supported major version', () => {
    expect(supportsApiContract('1.0.0')).toBe(true)
    expect(supportsApiContract('1.1.0')).toBe(true)
    expect(supportsApiContract('1.9.3')).toBe(true)
  })

  it('rejects malformed and unsupported versions', () => {
    expect(supportsApiContract('2.0.0')).toBe(false)
    expect(supportsApiContract('')).toBe(false)
    expect(supportsApiContract('unknown')).toBe(false)
    expect(supportsApiContract(undefined)).toBe(false)
  })
})

describe('displayApiContractVersion', () => {
  it('uses the reported version when present', () => {
    expect(displayApiContractVersion('1.2.3', 'unknown')).toBe('1.2.3')
  })

  it('uses an explicit fallback for old or malformed responses', () => {
    expect(displayApiContractVersion(undefined, 'not reported')).toBe('not reported')
    expect(displayApiContractVersion('  ', 'not reported')).toBe('not reported')
  })
})
