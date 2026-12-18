import { describe, expect, it } from 'vitest'
import { isLookupUrl, parseLookupUrl } from '@/lib/ledger/accountDetails'

describe('parseLookupUrl', () => {
  it('treats blank as empty', () => {
    expect(parseLookupUrl('')).toEqual({ kind: 'empty' })
    expect(parseLookupUrl('   ')).toEqual({ kind: 'empty' })
  })
  it('accepts http and https, trimmed', () => {
    expect(parseLookupUrl(' https://example.com/a?b=1 ')).toEqual({ kind: 'ok', url: 'https://example.com/a?b=1' })
    expect(parseLookupUrl('http://example.com')).toEqual({ kind: 'ok', url: 'http://example.com' })
  })
  it('rejects other protocols, bare words and over-long text', () => {
    for (const bad of ['javascript:alert(1)', 'ftp://x.com', 'data:text/html,hi', 'example.com', 'not a url', `https://e.com/${'a'.repeat(500)}`]) {
      expect(parseLookupUrl(bad)).toEqual({ kind: 'invalid' })
    }
  })
})

describe('isLookupUrl', () => {
  it('accepts null and clean http(s) strings only', () => {
    expect(isLookupUrl(null)).toBe(true)
    expect(isLookupUrl('https://example.com')).toBe(true)
    expect(isLookupUrl('')).toBe(false)
    expect(isLookupUrl(' https://example.com')).toBe(false)
    expect(isLookupUrl('javascript:alert(1)')).toBe(false)
    expect(isLookupUrl(5)).toBe(false)
  })
})
