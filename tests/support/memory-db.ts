/**
 * Supabase tables held in memory, for a test that runs a whole route.
 *
 * Filters, order and limits are really applied, so a search that forgot the
 * program, the role or the status would find the wrong person here too. An id that
 * is no UUID is refused in a filter, as Postgres refuses it.
 *
 * A test file mocks the Supabase client with `memoryClient` and fills `db.tables`.
 * Vitest loads this module once per file, so both see the same rows.
 */
type Row = Record<string, unknown>
type Answer = { data: Row[] | null; error: { message: string } | null }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export const db = { tables: {} as Record<string, Row[]>, unreadable: "" }

function query(table: string) {
  const filters: Array<(row: Row) => boolean> = []
  let ids: unknown[] = []
  let columns: string[] | undefined
  let order: ((left: Row, right: Row) => number) | undefined
  let limit = Number.POSITIVE_INFINITY
  let added: Row | undefined
  let change: Row | undefined

  function run(): Answer {
    if (db.unreadable === table) {
      return { data: null, error: { message: "connection reset" } }
    }
    if (ids.some((id) => !UUID.test(String(id)))) {
      return { data: null, error: { message: "invalid input syntax for type uuid" } }
    }

    const rows = (db.tables[table] ??= [])
    if (added) {
      const row = { id: `${table}-${rows.length + 1}`, ...added }
      rows.push(row)
      return { data: [row], error: null }
    }

    const found = rows.filter((row) => filters.every((matches) => matches(row)))
    if (change) found.forEach((row) => Object.assign(row, change))

    return { data: found.sort(order).slice(0, limit).map(pick), error: null }
  }

  /** Only what was asked for, so a list that reads too much shows it. */
  function pick(row: Row): Row {
    return columns ? Object.fromEntries(columns.map((column) => [column, row[column]])) : row
  }

  async function one(noneIsFine: boolean) {
    const { data, error } = run()
    if (!data || data.length > 1 || (data.length === 0 && !noneIsFine)) {
      return { data: null, error: error ?? { message: "not one row" } }
    }
    return { data: data[0] ?? null, error: null }
  }

  const builder = {
    select: (list = "*") => {
      columns = /^\w+(,\w+)*$/.test(list) ? list.split(",") : undefined
      return builder
    },
    eq: (column: string, value: unknown) => {
      if (column === "id") ids = [...ids, value]
      filters.push((row) => row[column] === value)
      return builder
    },
    in: (column: string, values: unknown[]) => {
      if (column === "id") ids = [...ids, ...values]
      filters.push((row) => values.includes(row[column]))
      return builder
    },
    contains: (column: string, values: unknown[]) => {
      ids = [...ids, ...values]
      filters.push((row) => values.every((value) => (row[column] as unknown[]).includes(value)))
      return builder
    },
    order: (column: string, { ascending }: { ascending: boolean }) => {
      order = (left, right) =>
        String(left[column]).localeCompare(String(right[column])) * (ascending ? 1 : -1)
      return builder
    },
    limit: (count: number) => {
      limit = count
      return builder
    },
    insert: (row: Row) => {
      added = row
      return builder
    },
    update: (row: Row) => {
      change = row
      return builder
    },
    maybeSingle: () => one(true),
    single: () => one(false),
    then: (onAnswer: (answer: Answer) => unknown) => onAnswer(run()),
  }

  return builder
}

export const memoryClient = { from: query }
