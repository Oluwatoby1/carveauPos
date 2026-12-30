"use client"
import Link from "next/link"
import { PlusIcon } from "lucide-react"
import { EmptyNote, PageHeader, PayBars, Section, StatCard, StockBadge } from "@/components/shared/common"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { DAY, N, fmtD, fmtTime, range, sod } from "@/lib/format"
import { can, custLedger, customers, db, metrics, products, stockState, storeById, storeDebt, uname, useStore } from "@/lib/store"

export function Dashboard() {
  useStore()
  const m = metrics(range("today"))
  const debt = storeDebt()
  const days = [...Array(7)].map((_, i) => {
    const a = new Date(+sod(new Date()) - (6 - i) * DAY)
    return { d: a, v: metrics([a, new Date(+a + DAY)]).sales }
  })
  const mx = Math.max(1, ...days.map((d) => d.v))
  const alerts = products().filter((p) => stockState(p) !== "ok").sort((a, b) => a.qty - b.qty)
  const acts = db.S.activity.filter((a) => a.storeId === db.curStore).slice(-8).reverse()
  const overdue = customers().filter((c) => custLedger(c.id).overdue).length

  return (
    <>
      <PageHeader
        title={`Today at ${storeById(db.curStore)?.name || ""}`}
        description={new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={
          can("sell") && (
            <Button asChild>
              <Link href="/sell">
                <PlusIcon data-icon="inline-start" />
                New sale
              </Link>
            </Button>
          )
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hero label="Today's sales" value={N(m.sales)} sub={`${m.count} transaction${m.count === 1 ? "" : "s"}`} />
        <StatCard label="Today's expenses" value={N(m.exp)} sub={`${m.expList.length} recorded`} />
        <StatCard label="Estimated gross profit" value={N(m.profit)} sub={`${N(m.net)} after expenses`} />
        <StatCard label="Customers owe" value={N(debt)} sub={overdue ? <span className="text-destructive">{overdue} overdue</span> : "Nothing overdue"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Payments today" description={m.unconfirmed ? `${N(m.unconfirmed)} of the transfers is not confirmed yet. Check it in Sales.` : "All transfers are confirmed."}>
          <PayBars pay={m.pay} />
        </Section>
        <Section title="Sales, last 7 days">
          <div className="grid h-44 grid-cols-7 items-end gap-2" role="img" aria-label="Daily sales for the last 7 days">
            {days.map((d, i) => (
              <div key={i} className="flex h-full flex-col justify-end" title={`${fmtD(d.d)}: ${N(d.v)}`}>
                <div className={i === 6 ? "rounded-t-md bg-primary" : "rounded-t-md bg-primary/50"} style={{ height: `${Math.max(2, (d.v / mx) * 100).toFixed(1)}%` }} />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {days.map((d, i) => (
              <div key={i} className="text-center text-xs text-muted-foreground">
                {i === 6 ? "Today" : d.d.toLocaleDateString("en-NG", { weekday: "short" })}
                <br />
                <span className="text-foreground tabular">{d.v >= 1000 ? "₦" + Math.round(d.v / 1000) + "k" : N(d.v)}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="Stock needing attention"
          action={
            <Button variant="link" size="sm" asChild>
              <Link href="/stock">Open stock</Link>
            </Button>
          }
        >
          {alerts.length ? (
            <Table>
              <TableBody>
                {alerts.slice(0, 8).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell className="text-right tabular">
                      {p.qty} {p.unit}
                    </TableCell>
                    <TableCell className="text-right">
                      <StockBadge p={p} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyNote>Everything is above its low-stock level.</EmptyNote>
          )}
        </Section>
        <Section
          title="Recent activity"
          action={
            can("activity") && (
              <Button variant="link" size="sm" asChild>
                <Link href="/activity">See all</Link>
              </Button>
            )
          }
        >
          {acts.length ? (
            <Table>
              <TableBody>
                {acts.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="align-top text-muted-foreground">{fmtTime(a.at)}</TableCell>
                    <TableCell className="whitespace-normal">
                      <b>{a.action}</b> <span>{a.detail}</span>
                      <div className="text-xs text-muted-foreground">{uname(a.userId)}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyNote>No activity yet.</EmptyNote>
          )}
        </Section>
      </div>
    </>
  )
}
