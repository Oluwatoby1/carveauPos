"use client"
import { MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "@/components/layout/theme-provider"
import { Button } from "@/components/ui/button"

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === "dark"
  const label = `Switch to ${dark ? "light" : "dark"} mode`
  return (
    <Button variant="outline" size="icon-sm" onClick={() => setTheme(dark ? "light" : "dark")} title={label} aria-label={label}>
      {dark ? <SunIcon /> : <MoonIcon />}
    </Button>
  )
}
