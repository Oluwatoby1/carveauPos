"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { syslog } from "@/lib/store"

export default function ScreenError({ error }: { error: Error }) {
  const path = usePathname()
  React.useEffect(() => {
    console.error(error)
    syslog("error", "Screen failed to load", `${path}: ${error.message}`, true)
  }, [error, path])

  return (
    <Alert variant="destructive">
      <AlertTitle>Something went wrong</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        {error.message}
        <Button variant="outline" size="sm" onClick={() => location.reload()}>Reload</Button>
      </AlertDescription>
    </Alert>
  )
}
