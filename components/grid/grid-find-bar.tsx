"use client"

import type { KeyboardEvent, RefObject } from "react"
import { ChevronDown, ChevronUp, X } from "lucide-react"

import { GRID_BASE_FONT_CLASS } from "@/components/grid/grid-row"
import { normalizeGridFindQuery } from "@/components/grid/grid-find"

export interface GridFindBarProps {
  query: string
  onQueryChange: (value: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  matchCount: number
  activeMatchIndex: number
  onPreviousMatch: () => void
  onNextMatch: () => void
  onClose: (restoreFocus: boolean) => void
}

/**
 * The floating Find-in-view bar.
 *
 * Geometry and hierarchy come from the reference find bar: 370px wide, hung
 * flush from the toolbar's bottom edge at the trailing side, with a 2px side
 * and bottom border, bottom-only rounding, a p-2 search input and 22px match
 * controls. The query is deliberately ephemeral: it highlights and navigates
 * rows without filtering them or writing the URL.
 */
export function GridFindBar({
  query,
  onQueryChange,
  inputRef,
  matchCount,
  activeMatchIndex,
  onPreviousMatch,
  onNextMatch,
  onClose,
}: GridFindBarProps) {
  const searching = normalizeGridFindQuery(query).length > 0

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onClose(true)
      return
    }

    if (event.key === "Enter") {
      event.preventDefault()
      event.stopPropagation()

      if (event.shiftKey) {
        onPreviousMatch()
      } else {
        onNextMatch()
      }
    }
  }

  return (
    <div
      data-grid-find-bar=""
      role="search"
      aria-label="Find in view"
      className={`${GRID_BASE_FONT_CLASS} border-[var(--grid-find-border)] bg-[var(--grid-find-bar-bg)] text-[var(--grid-control-ink)] absolute right-2 top-0 z-40 flex w-[370px] flex-col rounded-b-[6px] border-x-2 border-b-2 border-t-0`}
    >
      <div className="flex">
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="Find in view..."
          autoComplete="off"
          spellCheck={false}
          className="placeholder:text-[var(--grid-find-placeholder)] h-[38px] min-w-0 flex-auto border-2 border-transparent bg-transparent p-2 text-[13px] leading-[18px] outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-webkit-search-results-button]:hidden [&::-webkit-search-results-decoration]:hidden"
        />

        {searching ? (
          <div
            data-grid-find-count=""
            aria-live="polite"
            aria-atomic="true"
            className="flex flex-none items-center pr-2 text-[11px] tabular-nums opacity-50"
          >
            {matchCount > 0 ? `${activeMatchIndex + 1} of ${matchCount}` : "No results"}
          </div>
        ) : null}

        {searching && matchCount > 0 ? (
          <div className="flex flex-none gap-0.5 py-2">
            <button
              type="button"
              aria-label="Previous match"
              data-grid-find-previous=""
              onClick={onPreviousMatch}
              className="hover:bg-[var(--grid-find-hover-bg)] focus-visible:ring-ring flex h-[22px] w-5 flex-none items-center justify-center rounded-[6px] focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none"
            >
              <ChevronUp aria-hidden="true" className="size-3" />
            </button>
            <button
              type="button"
              aria-label="Next match"
              data-grid-find-next=""
              onClick={onNextMatch}
              className="hover:bg-[var(--grid-find-hover-bg)] focus-visible:ring-ring flex h-[22px] w-6 flex-none items-center justify-center rounded-[6px] focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none"
            >
              <ChevronDown aria-hidden="true" className="size-3" />
            </button>
          </div>
        ) : null}

        <button
          type="button"
          aria-label="Close find bar"
          data-grid-find-close=""
          onClick={() => onClose(false)}
          className="hover:bg-[var(--grid-find-hover-bg)] focus-visible:ring-ring my-2 ml-0.5 mr-2 flex h-[22px] w-5 flex-none items-center justify-center rounded-[6px] focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none"
        >
          <X aria-hidden="true" className="size-3" />
        </button>
      </div>
    </div>
  )
}
