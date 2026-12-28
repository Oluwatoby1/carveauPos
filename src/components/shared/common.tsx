"use client"
import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { METHODS } from "@/lib/constants"
import { N, sum } from "@/lib/format"
import { stockState } from "@/lib/store"
import type { Method, Product } from "@/lib/types"
import { cn } from "@/lib/utils"

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function StatCard({
  label,
  value,
  sub,
  hero = false,
}: {
  label: React.ReactNode
  value: React.ReactNode
  sub?: React.ReactNode
  hero?: boolean
}) {
  return (
    <Card size="sm" data-hero={hero || undefined}>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={cn("text-2xl font-semibold tabular", hero && "text-primary")}>{value}</CardTitle>
        {sub && <CardDescription className="text-xs">{sub}</CardDescription>}
      </CardHeader>
    </Card>
  )
}

export function StockBadge({ p }: { p: Product }) {
  const s = stockState(p)
  if (s === "out") return <Badge variant="destructive">Out of stock</Badge>
  if (s === "low") return <Badge variant="warning">Low</Badge>
  return <Badge variant="success">In stock</Badge>
}

/** a signed quantity, red when it goes down */
export function Delta({ n }: { n: number }) {
  return (
    <span className={cn("tabular", n < 0 ? "text-destructive" : "text-primary")}>
      {n > 0 ? "+" : ""}
      {n}
    </span>
  )
}

export function Bar({ value, max, tone = "primary" }: { value: number; max: number; tone?: "primary" | "destructive" }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={cn("h-full rounded-full", tone === "destructive" ? "bg-destructive" : "bg-primary")}
        style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100).toFixed(1)}%` }}
      />
    </div>
  )
}

export function PayBars({ pay }: { pay: Record<Method, number> }) {
  const tot = Math.max(1, sum(Object.values(pay), (x) => x))
  return (
    <div className="flex flex-col gap-3">
      {(Object.entries(METHODS) as [Method, string][]).map(([k, t]) => (
        <div key={k} className="grid grid-cols-[90px_minmax(0,1fr)_110px] items-center gap-3 text-sm">
          <span>{t}</span>
          <Bar value={pay[k]} max={tot} tone={k === "credit" ? "destructive" : "primary"} />
          <span className="text-right tabular">{N(pay[k])}</span>
        </div>
      ))}
    </div>
  )
}

export function EmptyNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Empty className={cn("border border-dashed py-8", className)}>
      <EmptyHeader>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** a titled card section */
export function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card className={className}>
      {(title || action) && (
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            {title && <CardTitle>{title}</CardTitle>}
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {action}
        </CardHeader>
      )}
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  )
}

const ALL = "__all__"
/** Select over [value, label] pairs. An empty-string value stands for "all"/"none". */
export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder,
  label,
  id,
  className,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  options: [string, string][]
  placeholder?: string
  label?: string
  id?: string
  className?: string
  disabled?: boolean
}) {
  return (
    <Select value={value === "" ? ALL : value} onValueChange={(v) => onChange(v === ALL ? "" : v)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label} className={cn("min-w-36", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map(([v, t]) => (
            <SelectItem key={v || ALL} value={v === "" ? ALL : v}>
              {t}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** a filter row above a table */
export function FilterBar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>
}

/** keyboard handler that runs `fn` on Enter and stops the key from reaching anything else */
export const onEnter =
  (fn: () => void) =>
  (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return
    e.preventDefault()
    fn()
  }
