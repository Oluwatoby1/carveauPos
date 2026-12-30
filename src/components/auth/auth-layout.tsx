import type * as React from "react"

import { Logo } from "@/components/layout/logo"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { APP_NAME, LIMITS } from "@/lib/constants"

export function AuthLayout({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-muted p-10 lg:flex">
        <div className="flex items-center gap-2">
          <Logo />
          <b>{APP_NAME}</b>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-4xl font-semibold tracking-tight">Run all your stores from one place</p>
          <p className="max-w-md text-muted-foreground">Record sales, manage stock and expenses, and see today's numbers for the store you open.</p>
        </div>
        <p className="text-xs text-muted-foreground">Founding Business Plan · up to {LIMITS.stores} stores and {LIMITS.staff} staff</p>
      </div>
      <div className="relative flex items-center justify-center px-6 py-16">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1">
            <div className="mb-4 flex items-center gap-2 lg:hidden">
              <Logo />
              <b>{APP_NAME}</b>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
