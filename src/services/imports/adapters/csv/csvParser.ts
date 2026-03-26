export interface ParsedCsvRow {
  rowNumber: number
  values: Record<string, string>
}

function parseCsvRecords(text: string) {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentValue = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    const nextCharacter = text[index + 1]

    if (character === '"') {
      if (inQuotes && nextCharacter === '"') {
        currentValue += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (character === ',' && !inQuotes) {
      currentRow.push(currentValue)
      currentValue = ''
      continue
    }

    if ((character === '\n' || character === '\r') && !inQuotes) {
      if (character === '\r' && nextCharacter === '\n') {
        index += 1
      }

      currentRow.push(currentValue)
      rows.push(currentRow)
      currentRow = []
      currentValue = ''
      continue
    }

    currentValue += character
  }

  if (currentValue.length > 0 || currentRow.length > 0) {
    currentRow.push(currentValue)
    rows.push(currentRow)
  }

  return rows
}

export function parseCsvText(text: string) {
  const normalizedText = text.replace(/^\uFEFF/, '')
  const [headerRow = [], ...dataRows] = parseCsvRecords(normalizedText)
  const headers = headerRow.map((value) => value.trim())

  return dataRows
    .map((cells, index) => {
      const values = headers.reduce<Record<string, string>>((result, header, headerIndex) => {
        result[header] = (cells[headerIndex] ?? '').trim()
        return result
      }, {})

      return {
        rowNumber: index + 2,
        values,
      }
    })
    .filter((row) => Object.values(row.values).some(Boolean))
}