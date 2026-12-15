"use client"

import { motion, useReducedMotion } from "framer-motion"

/**
 * The sheen the record's placeholders share.
 *
 * One soft pass across a block, not a bouncing spinner, so it reads as a quiet
 * placeholder in an office view. It sits inside a `relative overflow-hidden`
 * block that draws the shapes; reduced motion keeps those shapes and drops the
 * sweep.
 */
export function ContactRecordSheen() {
  const reduceMotion = useReducedMotion()

  if (reduceMotion) {
    return null
  }

  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent dark:via-white/10"
      initial={{ x: "-120%" }}
      animate={{ x: "320%" }}
      transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
    />
  )
}
