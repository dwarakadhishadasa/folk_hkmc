/**
 * Pure match helpers for Find in view.
 *
 * The query is trimmed and matched case-insensitively as a literal substring.
 * Everything from the UI down to the row highlighter shares these helpers so
 * the counter, the cell highlights and the navigation order cannot disagree.
 */
export interface GridFindRange {
  start: number
  end: number
}

export function normalizeGridFindQuery(query: string): string {
  return query.trim()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function gridFindRanges(text: string, query: string): GridFindRange[] {
  const needle = normalizeGridFindQuery(query)

  if (needle.length === 0 || text.length === 0) {
    return []
  }

  const pattern = new RegExp(escapeRegExp(needle), "gi")
  const ranges: GridFindRange[] = []
  let match: RegExpExecArray | null = pattern.exec(text)

  while (match !== null) {
    if (match[0].length === 0) {
      break
    }

    ranges.push({ start: match.index, end: match.index + match[0].length })
    match = pattern.exec(text)
  }

  return ranges
}
