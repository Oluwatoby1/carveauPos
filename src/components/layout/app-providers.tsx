"use client"
import * as React from "react"
import { usePathname } from "next/navigation"
import { DialogHost, closeAllModals } from "@/components/shared/dialogs"
import { ThemeProvider } from "@/components/layout/theme-provider"
import { Spinner } from "@/components/ui/spinner"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { APP_NAME } from "@/lib/constants"
import { boot, useBooted } from "@/lib/store"

/**
 * Restores the session, then shows the app. Records and the session live in the
 * browser, so nothing below this point renders on the server.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  const booted = useBooted()
  const path = usePathname()

  React.useEffect(() => boot(), [])
  // a new screen closes any open dialog
  React.useEffect(() => closeAllModals(), [path])

  if (!booted) return <LoadingScreen />
  return (
    <ThemeProvider>
      <TooltipProvider>
        {children}
        <DialogHost />
        <Toaster position="bottom-center" visibleToasts={1} />
      </TooltipProvider>
    </ThemeProvider>
  )
}

export function LoadingScreen() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <title>{APP_NAME}</title>
      <Spinner className="size-6 text-muted-foreground" />
    </div>
  )
}
