"use client"

import { createContext, useContext } from "react"
import type { ReactNode } from "react"

import { gridFindRanges } from "@/components/grid/grid-find"

/**
 * The grid's active Find-in-view state.
 *
 * A context rather than a prop threaded through every cell renderer, because
 * the mark belongs inside whatever text node the cell actually drew: a plain
 * text cell, a select pill, a linked pill or a formatted date.
 */
export interface GridFindHighlightState {
  query: string
  matchedCellKeys: ReadonlySet<string>
  activeCellKey: string | null
}

const GridFindContext = createContext<GridFindHighlightState | null>(null)

export function GridFindProvider({
  state,
  children,
}: {
  state: GridFindHighlightState
  children: ReactNode
}) {
  return <GridFindContext.Provider value={state}>{children}</GridFindContext.Provider>
}

export function useGridFindHighlight(): GridFindHighlightState | null {
  return useContext(GridFindContext)
}

/**
 * One text run with every query occurrence wrapped in a mark.
 *
 * With no active find query, or no occurrence in this run, the original string
 * is returned untouched so ordinary cells render exactly as before.
 */
export function GridHighlightedText({ text }: { text: string }): ReactNode {
  const find = useContext(GridFindContext)

  if (!find) {
    return text
  }

  const ranges = gridFindRanges(text, find.query)

  if (ranges.length === 0) {
    return text
  }

  const nodes: ReactNode[] = []
  let cursor = 0

  ranges.forEach((range, index) => {
    if (range.start > cursor) {
      nodes.push(text.slice(cursor, range.start))
    }

    nodes.push(
      <mark key={`${range.start}-${index}`} data-grid-find-mark="">
        {text.slice(range.start, range.end)}
      </mark>,
    )
    cursor = range.end
  })

  if (cursor < text.length) {
    nodes.push(text.slice(cursor))
  }

  return <>{nodes}</>
}
