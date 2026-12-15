import { describe, expect, it } from 'vitest'
import { parseCsv, parseRecords } from '@/lib/ledger/csv'

describe('parseCsv', () => {
  it('splits plain fields and keeps empty ones', () => {
    expect(parseCsv('a,b,c\n1,,3\n')).toEqual([['a', 'b', 'c'], ['1', '', '3']])
  })

  it('keeps commas, doubled quotes and line breaks inside quotes', () => {
    expect(parseCsv('a,b\n"x,y","say ""hi""\nthere"\n')).toEqual([['a', 'b'], ['x,y', 'say "hi"\nthere']])
  })

  it('accepts CRLF, a missing final newline and a BOM', () => {
    expect(parseCsv('﻿a,b\r\n1,2')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('keeps a quoted empty field and skips blank lines', () => {
    expect(parseCsv('a,b\n\n"",2\n\n')).toEqual([['a', 'b'], ['', '2']])
  })

  it('rejects an unterminated quote', () => {
    expect(() => parseCsv('a\n"oops')).toThrow(/quoted/)
  })
})

describe('parseRecords', () => {
  it('keys each row by header and pads short rows', () => {
    expect(parseRecords('a,b,c\n1,2\n')).toEqual([{ a: '1', b: '2', c: '' }])
  })

  it('rejects a row longer than the header', () => {
    expect(() => parseRecords('a\n1,2\n')).toThrow(/row 2/)
  })

  it('returns nothing for empty input', () => {
    expect(parseRecords('')).toEqual([])
  })
})
