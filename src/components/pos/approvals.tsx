"use client"
import { CheckIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { Delta, EmptyNote, PageHeader, Section } from "@/components/shared/common"
import { ask } from "@/components/shared/dialogs"
import { openStore } from "@/components/shared/open-store"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { KIND, STATUS, cancelRequest, decide, requests, toDecide } from "@/lib/approvals"
import { N, fmtT } from "@/lib/format"
import { can, db, uname, useStore } from "@/lib/store"
import type { Approval } from "@/lib/types"

const TONE = { pending: "warning", approved: "success", rejected: "destructive", cancelled: "secondary" } as const

function answer(id: string, yes: boolean, note = "") {
  const r = decide(id, yes, note)
  if (r.ok) toast(r.text)
  else toast.error(r.text)
}
async function reject(a: Approval) {
  const note = await ask({ title: `Reject this ${KIND[a.kind].toLowerCase()}?`, label: `Reason for ${uname(a.by)} (optional)`, ok: "Reject", danger: true })
  if (note != null) answer(a.id, false, note)
}

function RequestCard({ a }: { a: Approval }) {
  const sale = a.saleId ? db.S.sales.find((s) => s.id === a.saleId) : undefined
  return (
    <Card data-req={a.id}>
      <CardHeader>
        <CardTitle>
          {KIND[a.kind]}
          {a.amount ? ` of ${N(a.amount)}` : ""}
        </CardTitle>
        <CardDescription>
          {uname(a.by)} · {fmtT(a.at)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-2 text-sm">
        <span className="font-medium">{a.title}</span>
        {sale && <span className="text-muted-foreground">{sale.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</span>}
        {a.rows && (
          <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
            {a.rows.map((r) => (
              <li key={r.pid} className="flex justify-between gap-3">
                <span>{r.name}</span>
                <Delta n={r.diff} />
              </li>
            ))}
          </ul>
        )}
        <span>
          <span className="text-muted-foreground">Reason: </span>
          {a.reason || "none given"}
        </span>
      </CardContent>
      <CardFooter className="gap-2">
        {can("approve") ? (
          <>
            <Button className="flex-1" onClick={() => answer(a.id, true)} data-approve>
              <CheckIcon data-icon="inline-start" />
              Approve
            </Button>
            <Button className="flex-1" variant="destructive" onClick={() => reject(a)} data-reject>
              <XIcon data-icon="inline-start" />
              Reject
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => (cancelRequest(a.id) ? toast("Request cancelled") : toast.error("This request was already answered"))}>
            Cancel request
          </Button>
        )}
      </CardFooter>
    </Card>
  )
}

export function Approvals() {
  useStore()
  const boss = can("approve")
  const list = requests()
  const waiting = list.filter((a) => a.status === "pending")
  const done = list.filter((a) => a.status !== "pending").slice(0, 100)
  const elsewhere = db.S.stores
    .filter((s) => s.id !== db.curStore)
    .map((s) => ({ s, n: toDecide().filter((a) => a.storeId === s.id).length }))
    .filter((x) => x.n > 0)
  return (
    <>
      <PageHeader
        title={boss ? "Approvals" : "My requests"}
        description={boss ? "Refunds, discounts and stock counts waiting for a manager or the owner." : "What you asked a manager or the owner to approve."}
      />
      {elsewhere.map(({ s, n }) => (
        <Card key={s.id}>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              <b>{s.name}</b> has {n} request{n === 1 ? "" : "s"} waiting.
            </span>
            <Button size="sm" variant="outline" onClick={() => openStore(s.id)}>Open {s.name}</Button>
          </CardContent>
        </Card>
      ))}
      {waiting.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {waiting.map((a) => (
            <RequestCard key={a.id} a={a} />
          ))}
        </div>
      ) : (
        <EmptyNote>Nothing is waiting for approval.</EmptyNote>
      )}
      {done.length > 0 && (
        <Section title="Answered">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Request</TableHead>
                <TableHead>Asked by</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Answer</TableHead>
                <TableHead>By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {done.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{fmtT(a.decidedAt || a.at)}</TableCell>
                  <TableCell>
                    <b className="font-medium">{KIND[a.kind]}</b>
                    {a.amount ? ` of ${N(a.amount)}` : ""} · {a.title}
                  </TableCell>
                  <TableCell>{uname(a.by)}</TableCell>
                  <TableCell className="whitespace-normal">{a.reason}</TableCell>
                  <TableCell className="whitespace-normal">
                    <Badge variant={TONE[a.status]}>{STATUS[a.status]}</Badge>
                    {a.note && <div className="text-xs text-muted-foreground">{a.note}</div>}
                  </TableCell>
                  <TableCell>{uname(a.decidedBy)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
    </>
  )
}
