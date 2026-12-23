"use client"

import type { AssignmentConflictView, AssignmentWriteModeView } from "@/components/campaign/assign-contacts-types"
import { BottomSheet } from "@/components/campaign/phone/bottom-sheet"
import { StepButton, StepOutlineButton, StepTextButton } from "@/components/campaign/phone/step-ui"
import { conflictGroups, conflictTitle } from "@/components/campaign/phone/step-words"
import { formatCount } from "@/lib/dashboard/format"

/** Some of the picked contacts are already someone's to call. Nothing is saved until this is answered. */
export function ConflictSheet({
  open,
  onClose,
  conflicts,
  others,
  onDecide,
}: {
  open: boolean
  onClose: () => void
  conflicts: AssignmentConflictView[]
  /** How many of the picked contacts have no caller yet. */
  others: number
  onDecide: (mode: AssignmentWriteModeView) => void
}) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={conflictTitle(conflicts.length)}
      footer={
        <>
          {others > 0 ? (
            <StepButton onClick={() => onDecide("skip")}>
              {conflicts.length === 1 ? "Leave this one" : "Leave them"}, add the other {formatCount(others)}
            </StepButton>
          ) : null}
          <StepOutlineButton className="h-14 text-base" onClick={() => onDecide("move")}>
            {conflicts.length === 1
              ? "Move to the new callers"
              : `Move all ${formatCount(conflicts.length)} to the new callers`}
          </StepOutlineButton>
          <StepTextButton onClick={onClose}>Go back</StepTextButton>
        </>
      }
    >
      <ul className="rounded-xl border border-border px-3.5 py-0.5">
        {conflictGroups(conflicts).map((group) => (
          <li key={group.callerId} className="py-2.5">
            <p className="text-[15px] leading-[22px] font-semibold">With {group.callerName}</p>
            <p className="text-sm leading-5 text-muted-foreground">{group.names}</p>
          </li>
        ))}
      </ul>
    </BottomSheet>
  )
}
