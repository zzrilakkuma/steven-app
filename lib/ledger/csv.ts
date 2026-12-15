// Minimal RFC 4180 parser: quoted fields may hold commas, quotes ("") and line breaks.
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let i = 0
  const endRow = () => {
    row.push(field)
    field = ''
    // A blank line parses as one empty field; it is not a record.
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
  }
  while (i < text.length) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        quoted = false
      } else field += c
    } else if (c === '"' && field === '') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      endRow()
    } else field += c
    i++
  }
  if (quoted) throw new Error('CSV ends inside a quoted field')
  if (field !== '' || row.length > 0) endRow()
  return rows
}

// First row is the header. A short row gets empty strings, a long row is an error.
export function parseRecords(input: string): Record<string, string>[] {
  const [header, ...rows] = parseCsv(input)
  if (!header) return []
  return rows.map((cells, n) => {
    if (cells.length > header.length) throw new Error(`CSV row ${n + 2} has ${cells.length} fields, header has ${header.length}`)
    return Object.fromEntries(header.map((h, k) => [h, cells[k] ?? '']))
  })
}
