"use client"

import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"

import { LoadingRegion } from "./loading-region"
import { TextSkeleton } from "./overview-skeletons"
import { ShimmerEffect } from "./shimmer-effect"
import { Skeleton } from "./skeleton"

const INPUT = "h-[46px]"
const SELECT = "h-11"

function FieldSkeleton({ label, field }: { label: string; field: string }) {
  return (
    <div>
      <TextSkeleton line="h-5" className={label} />
      <Skeleton className={cn("rounded-lg", field)} />
    </div>
  )
}

/** Staff invites: an Admin's from `/admin/invite`, a Preacher's own from `/volunteers`. */
export function InviteSkeleton({ admin = false }: { admin?: boolean }) {
  return (
    <LoadingRegion label="Opening the invite form" className="container mx-auto max-w-xl px-4 py-8">
      <div className="relative overflow-hidden rounded-lg border border-border bg-card p-5 shadow-overlay sm:p-6">
        <p className="font-[family-name:var(--font-poppins)] text-2xl font-bold text-foreground">
          {admin ? "Invite User" : "Invite Volunteer or Assistant"}
        </p>
        {admin ? null : (
          <div className="mt-1">
            <TextSkeleton line="h-6" className="w-full" />
            <TextSkeleton line="h-6" className="w-11/12" />
            <TextSkeleton line="h-6" className="w-1/3 max-sm:w-full" />
            <TextSkeleton line="h-6 sm:hidden" className="w-16" />
          </div>
        )}
        <div className="mt-6 space-y-4">
          <FieldSkeleton label="w-10" field={INPUT} />
          <FieldSkeleton label="w-9" field={INPUT} />
          <FieldSkeleton label="w-8" field={SELECT} />
          {admin ? <FieldSkeleton label="w-32" field={SELECT} /> : null}
          <Skeleton className="h-12 rounded-full" />
        </div>
        <ShimmerEffect />
      </div>
    </LoadingRegion>
  )
}

export function ContactFormSkeleton() {
  const { isAdmin } = useAuth()

  return (
    <LoadingRegion label="Opening the contact form" className="container mx-auto max-w-2xl px-4 py-8">
      <TextSkeleton line="mb-4 h-7 px-2" className="w-14" />
      <div className="relative overflow-hidden rounded-lg border border-border bg-card shadow-overlay">
        <div className="border-b border-white/10 bg-panel-header px-6 py-5 text-white">
          <p className="font-[family-name:var(--font-poppins)] text-xl font-bold">New Contact</p>
          <TextSkeleton line="mt-1 h-5" className="w-64 bg-white/20" />
        </div>
        <div className="p-5 sm:p-6">
          <div className="mb-4 rounded-lg border border-border px-4 py-3">
            <TextSkeleton line="h-12 sm:h-6" className="w-11/12" />
          </div>
          <div className="space-y-6">
            {[
              { label: "w-20", field: INPUT },
              { label: "w-28", field: INPUT },
              { label: "w-24", field: INPUT },
              { label: "w-20", field: SELECT },
              ...(isAdmin ? [{ label: "w-32", field: SELECT }] : []),
              { label: "w-16", field: SELECT },
              { label: "w-20", field: "h-[91px]" },
            ].map(({ label, field }, index) => (
              <FieldSkeleton key={index} label={label} field={cn("mt-2", field)} />
            ))}
            <Skeleton className="h-12 rounded-full" />
          </div>
        </div>
        <ShimmerEffect />
      </div>
    </LoadingRegion>
  )
}
