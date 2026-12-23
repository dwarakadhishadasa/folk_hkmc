"use client"

import { useEffect, useRef, type ReactNode } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { animate, motion, useDragControls, useMotionValue } from "framer-motion"
import { ArrowLeft, X } from "lucide-react"

import { DOUBLE_TAP_MS, POPPINS, StepIconButton } from "@/components/campaign/phone/step-ui"
import { Dialog, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/** How far, or how fast, the sheet has to be pulled down before letting go closes it. */
const CLOSE_DISTANCE = 120
const CLOSE_SPEED = 600

interface CloseWatcherLike {
  onclose: (() => void) | null
  destroy: () => void
}

/**
 * Android's Back closes the sheet rather than leaving the step behind it.
 *
 * `CloseWatcher` is Chrome's, and newer than TypeScript's own list of browser
 * features. Without it Back does what it always did. One of them hears a single
 * press, so every screen of the sheet has its own.
 */
function useBackToClose(open: boolean, screen: string, onClose: () => void) {
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const Watcher = (window as { CloseWatcher?: new () => CloseWatcherLike }).CloseWatcher

    if (!open || !Watcher) {
      return
    }

    const watcher = new Watcher()
    watcher.onclose = () => closeRef.current()

    return () => watcher.destroy()
  }, [open, screen])
}

/**
 * A sheet that rises from the bottom of a phone.
 *
 * It is the app's own dialog underneath: the focus, the Escape key and the tap
 * outside are handled there. The dialog is an unseen box over the part of the
 * screen the keyboard leaves free, with the sheet standing on its lower edge, so
 * a field near the bottom is never typed into blind.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  onBack,
  backLabel,
  action,
  footer,
  screen = "",
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  /** For a sheet of more than one screen: the way back to the first. */
  onBack?: () => void
  backLabel?: string
  /** Beside the title. Left out, there is a Close button there. */
  action?: ReactNode
  /** Stays in view while the rest of the sheet scrolls. */
  footer?: ReactNode
  /** Names the screen on show; a new one starts from its top, and is read out. */
  screen?: string
  children: ReactNode
}) {
  const contentRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const openedAt = useRef(0)
  const screenRef = useRef(screen)

  useBackToClose(open, screen, onClose)

  useEffect(() => {
    if (open && screenRef.current !== screen) {
      contentRef.current?.focus({ preventScroll: true })
    }

    screenRef.current = screen
  }, [open, screen])

  const heading = (
    <>
      {onBack ? (
        <StepIconButton aria-label={backLabel ?? "Back"} onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </StepIconButton>
      ) : null}
      <DialogTitle className={cn("min-w-0 flex-1 text-xl leading-7", onBack ? "pl-1" : "pl-3", POPPINS)}>
        {title}
      </DialogTitle>
      {action === undefined ? (
        <StepIconButton aria-label="Close" onClick={onClose} className="text-muted-foreground">
          <X aria-hidden="true" />
        </StepIconButton>
      ) : (
        action
      )}
    </>
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose()
        }
      }}
    >
      <DialogPortal>
        <DialogOverlay className="duration-200" />
        <DialogPrimitive.Content
          ref={contentRef}
          aria-describedby={undefined}
          // Taps above the sheet belong to the backdrop, which closes it.
          style={{ pointerEvents: "none" }}
          onOpenAutoFocus={(event) => {
            // The sheet itself, not its first field: that would bring up the keyboard unasked.
            event.preventDefault()
            openedAt.current = performance.now()
            openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
            contentRef.current?.focus({ preventScroll: true })
          }}
          onPointerDownOutside={(event) => {
            if (performance.now() - openedAt.current < DOUBLE_TAP_MS) {
              event.preventDefault()
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()

            // Going back into a text field would bring the keyboard up again.
            if (openerRef.current?.isConnected && !(openerRef.current instanceof HTMLInputElement)) {
              openerRef.current.focus({ preventScroll: true })
            }
          }}
          className="fixed inset-x-0 top-[var(--app-viewport-offset-top,0px)] z-50 flex h-[var(--app-viewport-height,100dvh)] flex-col justify-end text-foreground outline-none duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:duration-200 motion-safe:data-[state=closed]:fade-out-0 motion-safe:data-[state=closed]:slide-out-to-bottom-10 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0 motion-safe:data-[state=open]:slide-in-from-bottom-10"
        >
          <SheetPanel key={screen} onClose={onClose} heading={heading} footer={footer}>
            {children}
          </SheetPanel>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}

/**
 * The visible part. Its title row can be pulled down to close it; the rest
 * scrolls as usual. Each screen of a sheet has its own, so a new one starts from
 * its top, and in its place even when it was a pull that led to it.
 */
function SheetPanel({
  onClose,
  heading,
  footer,
  children,
}: {
  onClose: () => void
  heading: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const dragControls = useDragControls()
  const y = useMotionValue(0)

  return (
    <motion.div
      ref={panelRef}
      style={{ y }}
      drag="y"
      dragControls={dragControls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 1 }}
      onDragEnd={(_, { offset, velocity }) => {
        if (offset.y > CLOSE_DISTANCE || velocity.y > CLOSE_SPEED) {
          const height = panelRef.current?.offsetHeight ?? window.innerHeight

          void animate(y, height, { duration: 0.16, ease: "easeOut" }).then(onClose)
        }
      }}
      className="pointer-events-auto flex max-h-[calc(100%_-_1.5rem)] flex-col rounded-t-3xl bg-card pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.2)]"
    >
      <div onPointerDown={(event) => dragControls.start(event)} className="shrink-0 touch-none select-none">
        <span aria-hidden="true" className="mx-auto mt-2.5 block h-1 w-10 rounded-full bg-muted-foreground/40" />
        <div className="flex h-14 items-center pr-4 pl-3">{heading}</div>
      </div>

      <div className="min-h-0 flex-initial overflow-y-auto overscroll-contain px-6">
        {children}
      </div>

      {footer ? <div className="flex shrink-0 flex-col gap-3 px-6 pt-4">{footer}</div> : null}
    </motion.div>
  )
}
