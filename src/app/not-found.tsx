"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { LoadingScreen } from "@/components/layout/app-providers"

/** unknown addresses go to the user's home screen, or to sign-in */
export default function NotFound() {
  const router = useRouter()
  React.useEffect(() => router.replace("/"), [router])
  return <LoadingScreen />
}
