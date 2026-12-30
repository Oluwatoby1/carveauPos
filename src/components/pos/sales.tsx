"use client"
import * as React from "react"
import { EmptyNote, FilterBar, PageHeader, Section, SimpleSelect, onEnter } from "@/components/shared/common"
import { showReceipt } from "@/components/pos/receipt-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { METHODS, PERIODS, type PeriodKind } from "@/lib/constants"
import { N, fmtT, inR, range, recNo, sum } from "@/lib/format"
import { isWaiting, waitingTransfers } from "@/lib/transfers"
import { can, db, uname, useStore } from "@/lib/store"
import type { Method } from "@/lib/types"
import { salesFilter } from "@/lib/ui-state"

/** a search box that applies on Enter or when it loses focus */
export function SearchBox({ value, onApply, placeholder, id }: { value: string; onApply: (v: string) => void; placeholder: string; id?: string }) {
  const [v, setV] = React.useState(value)
  return (
    <Input
      id={id}
      className="w-56"
      placeholder={placeholder}
      aria-label={placeholder}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onApply(v)}
      onKeyDown={onEnter(() => onApply(v))}
    />
  )
}

export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  return (
    <>
      <Input type="date" className="w-40" aria-label="From" value={from} onChange={(e) => onChange(e.target.value, to)} />
      <Input type="date" className="w-40" aria-label="To" value={to} onChange={(e) => onChange(from, e.target.value)} />
    </>
  )
}

export function Sales() {
  useStore()
  const [f, setF] = salesFilter.use()
  const me = db.me!
  const waiting = waitingTransfers()
  const [onlyWaiting, setOnlyWaiting] = React.useState(false)
  const showWaiting = onlyWaiting && waiting.length > 0
  const r = range(f.when, f.from, f.to)
  let list = db.S.sales.filter((s) => s.storeId === db.curStore && s.status !== "held" && inR(s.at, r))
  if (!can("allsales")) list = list.filter((s) => s.userId === me.id)
  if (f.method) list = list.filter((s) => s.method === f.method)
  if (f.staff) list = list.filter((s) => s.userId === f.staff)
  if (f.q) {
    const q = f.q.toLowerCase()
    list = list.filter((s) => recNo(s.no).toLowerCase().includes(q) || s.items.some((i) => i.name.toLowerCase().includes(q)))
  }
  if (showWaiting) list = waiting // whatever the filters say
  list.sort((a, b) => (a.at < b.at ? 1 : -1))
  const done = list.filter((s) => s.status === "completed")
  const staff = db.S.users.filter((u) => u.role === "owner" || u.storeId === db.curStore)

  return (
    <>
      <PageHeader
        title={can("allsales") ? "Sales" : "My sales"}
        description={`${done.length} completed · ${N(sum(done, "total"))}${list.length - done.length ? ` · ${list.length - done.length} refunded` : ""}`}
      />
      {waiting.length > 0 && (
        <Alert variant="warning">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            {waiting.length} transfer{waiting.length === 1 ? "" : "s"} to confirm · {N(sum(waiting, "total"))}
            <Button size="sm" variant="outline" onClick={() => setOnlyWaiting(!onlyWaiting)} data-act="waiting">{showWaiting ? "Show all sales" : "Show them"}</Button>
          </AlertDescription>
        </Alert>
      )}
      <Section>
        <FilterBar>
          <SimpleSelect label="Period" value={f.when} onChange={(v) => setF({ ...f, when: v as PeriodKind })} options={PERIODS} />
          {f.when === "custom" && <DateRange from={f.from} to={f.to} onChange={(from, to) => setF({ ...f, from, to })} />}
          <SimpleSelect label="Payment method" value={f.method} onChange={(v) => setF({ ...f, method: v as Method | "" })} options={[["", "All payments"], ...(Object.entries(METHODS) as [string, string][])]} />
          {can("allsales") && (
            <SimpleSelect label="Staff" value={f.staff} onChange={(v) => setF({ ...f, staff: v })} options={[["", "All staff"], ...staff.map((u) => [u.id, u.name] as [string, string])]} />
          )}
          <SearchBox id="fq" value={f.q} placeholder="Receipt no. or product" onApply={(q) => setF({ ...f, q })} />
        </FilterBar>
        {list.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Staff</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((s) => (
                <TableRow key={s.id} className="cursor-pointer" tabIndex={0} data-sale={s.id} onClick={() => showReceipt(s)} onKeyDown={onEnter(() => showReceipt(s))}>
                  <TableCell className="font-medium">{recNo(s.no)}</TableCell>
                  <TableCell>{fmtT(s.at)}</TableCell>
                  <TableCell>{uname(s.userId)}</TableCell>
                  <TableCell className="max-w-72 truncate">{s.items.map((i) => i.qty + "× " + i.name).join(", ")}</TableCell>
                  <TableCell>{METHODS[s.method]}</TableCell>
                  <TableCell className="text-right tabular">
                    {N(s.total)}
                    {s.discount > 0 && <div className="text-xs text-muted-foreground">−{N(s.discount)} disc.</div>}
                  </TableCell>
                  <TableCell>{s.status === "refunded" ? <Badge variant="destructive">Refunded</Badge> : isWaiting(s) ? <Badge variant="warning">Transfer not confirmed</Badge> : <Badge variant="success">Completed</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyNote>No sales in this period.</EmptyNote>
        )}
      </Section>
    </>
  )
}
