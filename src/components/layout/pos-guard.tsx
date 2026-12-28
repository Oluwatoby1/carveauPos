"use client"
import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { LoadingScreen } from "@/components/layout/app-providers"
import { AppShell } from "@/components/layout/app-shell"
import { landingPath } from "@/lib/auth"
import { VIEW_META, isViewKey } from "@/lib/screens"
import { can, db, useStore } from "@/lib/store"

/**
 * Sends signed-out visitors to sign-in, and users without permission to their home
 * screen. This only shapes the UI: the backend must check permissions itself.
 */
export function PosGuard({ children }: { children: React.ReactNode }) {
  useStore()
  const router = useRouter()
  const key = usePathname().split("/")[1]
  const view = isViewKey(key) && can(VIEW_META[key].p) ? key : null
  const redirect = !db.me ? "/" : view && db.S.stores.length ? null : landingPath()

  React.useEffect(() => {
    if (redirect) router.replace(redirect)
  }, [redirect, router])

  if (redirect || !view) return <LoadingScreen />
  return (
    <AppShell view={view}>
      <title>{`${VIEW_META[view].t} · ${db.S.business.name}`}</title>
      {children}
    </AppShell>
  )
}
