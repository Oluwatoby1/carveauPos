"use client"
import * as React from "react"
import { useRouter } from "next/navigation"
import { LoadingScreen } from "@/components/layout/app-providers"
import { landingPath } from "@/lib/auth"
import { APP_NAME } from "@/lib/constants"
import { VIEW_META, isViewKey } from "@/lib/screens"
import { can, db, useStore } from "@/lib/store"

/** wraps the sign-in and sign-up pages; people already signed in move on to the app */
export function AuthGate({ title, children }: { title: string; children: React.ReactNode }) {
  useStore()
  const router = useRouter()
  const target = db.me ? landingPath() : null

  React.useEffect(() => {
    if (!target) return
    // old bookmarks such as /#sell still open that screen
    const old = location.hash.slice(1)
    router.replace(isViewKey(old) && can(VIEW_META[old].p) ? `/${old}` : target)
  }, [target, router])

  if (target) return <LoadingScreen />
  return (
    <>
      <title>{`${title} · ${APP_NAME}`}</title>
      {children}
    </>
  )
}
