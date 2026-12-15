/** The faint colour behind the top of the dashboard, and of the frame that stands in for it. */
export function DashboardGlow() {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-72"
      style={{
        background:
          "radial-gradient(60% 100% at 50% 0%, color-mix(in oklab, var(--program-primary) 5%, transparent), transparent)",
      }}
      aria-hidden="true"
    />
  )
}
