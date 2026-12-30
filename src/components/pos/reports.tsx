"use client"
import { CopyIcon, DownloadIcon, MessageCircleIcon } from "lucide-react"
import { Delta, EmptyNote, PageHeader, PayBars, Section, SimpleSelect, StatCard } from "@/components/shared/common"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { METHODS, MOVE, PERIODS, ROLES, type PeriodKind } from "@/lib/constants"
import { DAY, N, dayKey, fmtD, fmtDay, fmtT, range, sum, toCSV, type Range } from "@/lib/format"
import { copyText, download } from "@/lib/io"
import { custLedger, customers, db, metrics, prod, products, stockState, storeById, storeDebt, uname, user, type Metrics, useStore } from "@/lib/store"
import type { Method } from "@/lib/types"
import { reportFilter } from "@/lib/ui-state"
import { DateRange } from "@/components/pos/sales"

type Status = "Complete" | "Incomplete" | "Needs Attention"

function reportStatus(m: Metrics, r: Range): { status: Status; reasons: string[] } {
  const need: string[] = []
  const inc: string[] = []
  const out = products().filter((p) => p.qty <= 0)
  if (out.length) need.push(`${out.length} product${out.length === 1 ? " is" : "s are"} out of stock`)
  const od = customers().filter((c) => custLedger(c.id).overdue)
  if (od.length) need.push(`${od.length} customer${od.length === 1 ? " has" : "s have"} overdue credit`)
  const lost = m.moves.filter((x) => x.type === "missing" || (x.type === "count" && x.qty < 0))
  if (lost.length) need.push(`${-sum(lost, "qty")} unit(s) recorded missing or short in counts`)
  if (m.refundList.length) need.push(`${m.refundList.length} refund${m.refundList.length === 1 ? "" : "s"} to review`)
  if (m.unconfirmed) need.push(`${N(m.unconfirmed)} in transfers not confirmed`)
  if (r[1] > new Date()) inc.push("the period has not ended yet")
  if (m.held.length) inc.push(`${m.held.length} held sale${m.held.length === 1 ? " is" : "s are"} not finished`)
  const status: Status = need.length ? "Needs Attention" : inc.length ? "Incomplete" : "Complete"
  return { status, reasons: [...need, ...inc] }
}

function reportData() {
  const f = reportFilter.get()
  const r = range(f.when, f.from, f.to)
  const m = metrics(r)
  const st = reportStatus(m, r)
  const label =
    f.when === "custom" && f.from && f.to
      ? `${fmtDay(f.from)} to ${fmtDay(f.to)}`
      : +r[1] - +r[0] === DAY
        ? fmtD(r[0])
        : `${fmtD(r[0])} to ${fmtD(new Date(+r[1] - 1))}`
  return { r, m, st, label }
}
type ReportData = ReturnType<typeof reportData>
const methodEntries = () => Object.entries(METHODS) as [Method, string][]

function reportText({ m, st, label }: ReportData) {
  const S = db.S
  return [
    `${S.business.name} · ${storeById(db.curStore)?.name || ""}`, `Report: ${label}`, `Status: ${st.status}${st.reasons.length ? " (" + st.reasons.join("; ") + ")" : ""}`, "",
    `Sales: ${N(m.sales)} (${m.count} transactions)`, `Expenses: ${N(m.exp)}`, `Estimated gross profit: ${N(m.profit)}`, `After expenses: ${N(m.net)}`,
    `Refunds: ${N(m.refunds)} (${m.refundList.length})`, `Credit sales: ${N(m.credit)}`, `Discounts given: ${N(m.discount)}`, "",
    "Payments:", ...methodEntries().map(([k, t]) => `  ${t}: ${N(m.pay[k])}`), "",
    `Customers owe in total: ${N(storeDebt())}`, "", "Prepared with CarveauPOS",
  ].join("\n")
}
function reportCSV({ m, label }: ReportData) {
  return toCSV([
    ["Report", label], ["Store", storeById(db.curStore)?.name || ""], [], ["Metric", "Value"], ["Sales", m.sales], ["Transactions", m.count], ["Expenses", m.exp],
    ["Estimated gross profit", m.profit], ["After expenses", m.net], ["Refunds", m.refunds], ["Credit sales", m.credit], ["Discounts", m.discount], [],
    ["Payment method", "Amount"], ...methodEntries().map(([k, t]) => [t, m.pay[k]]), [], ["Staff", "Sales count", "Sales value", "Discounts", "Refunds", "Actions logged"],
    ...Object.entries(m.staff).map(([id, x]) => [uname(id), x.n, x.total, x.discount, x.refunds, x.acts]), [], ["Product", "Qty sold", "Sales value", "Est. profit"],
    ...Object.values(m.prods).sort((a, b) => b.total - a.total).map((p) => [p.name, p.qty, p.total, p.profit]), [], ["Expense date", "Category", "Description", "Amount"],
    ...m.expList.map((e) => [e.date, e.category, e.description, e.amount]),
  ])
}

const STATUS_VARIANT = { Complete: "success", Incomplete: "warning", "Needs Attention": "destructive" } as const

export function Reports() {
  useStore()
  const [f, setF] = reportFilter.use()
  const d = reportData()
  const { m, st } = d
  const prods = Object.values(m.prods).sort((a, b) => b.total - a.total)
  const lowNow = products().filter((p) => stockState(p) === "low")
  const outNow = products().filter((p) => p.qty <= 0)
  const issues = m.moves.filter((x) => ["damaged", "missing", "expired", "count"].includes(x.type))
  const byCat: Record<string, number> = {}
  for (const e of m.expList) byCat[e.category] = (byCat[e.category] || 0) + e.amount
  const variant = STATUS_VARIANT[st.status]

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${d.label} · ${storeById(db.curStore)?.name || ""}`}
        actions={
          <>
            <Button variant="outline" onClick={() => copyText(reportText(reportData()))}>
              <CopyIcon data-icon="inline-start" />
              Copy
            </Button>
            <Button variant="outline" asChild>
              <a target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(reportText(d))}`}>
                <MessageCircleIcon data-icon="inline-start" />
                WhatsApp
              </a>
            </Button>
            <Button onClick={() => download(`${db.S.business.name.replace(/\W+/g, "-")}-report-${dayKey(d.r[0])}.csv`, reportCSV(reportData()))}>
              <DownloadIcon data-icon="inline-start" />
              Download CSV
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SimpleSelect label="Period" value={f.when} onChange={(v) => setF({ ...f, when: v as PeriodKind })} options={PERIODS} />
        {f.when === "custom" && <DateRange from={f.from} to={f.to} onChange={(from, to) => setF({ ...f, from, to })} />}
        <Badge variant={variant} className="h-7 px-3 text-sm">
          {st.status}
        </Badge>
      </div>
      {st.reasons.length > 0 && (
        <Alert variant={variant === "success" ? "default" : variant}>
          <AlertDescription>{st.reasons.join(" · ")}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hero label="Sales" value={N(m.sales)} sub={`${m.count} transactions`} />
        <StatCard label="Expenses" value={N(m.exp)} />
        <StatCard label="Estimated gross profit" value={N(m.profit)} sub={`${N(m.net)} after expenses`} />
        <StatCard label="Refunds" value={N(m.refunds)} sub={`${m.refundList.length} refund(s) · ${m.cancelled} cancelled sale(s)`} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Credit sales" value={N(m.credit)} />
        <StatCard label="Discounts given" value={N(m.discount)} />
        <StatCard label="Average sale" value={N(m.count ? m.sales / m.count : 0)} />
        <StatCard label="Customers owe now" value={N(storeDebt())} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Payment breakdown">
          <PayBars pay={m.pay} />
        </Section>
        <Section title="By staff member">
          {Object.keys(m.staff).length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Staff</TableHead>
                  <TableHead className="text-right">Sales</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                  <TableHead className="text-right">Discounts</TableHead>
                  <TableHead className="text-right">Refunds</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Object.entries(m.staff).map(([id, x]) => {
                  const u = user(id)
                  return (
                    <TableRow key={id}>
                      <TableCell>
                        {uname(id)}
                        <div className="text-xs text-muted-foreground">{u ? ROLES[u.role] : ""}</div>
                      </TableCell>
                      <TableCell className="text-right tabular">{x.n}</TableCell>
                      <TableCell className="text-right tabular">{N(x.total)}</TableCell>
                      <TableCell className="text-right tabular">{N(x.discount)}</TableCell>
                      <TableCell className="text-right tabular">{N(x.refunds)}</TableCell>
                      <TableCell className="text-right tabular">{x.acts}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyNote>No staff activity.</EmptyNote>
          )}
        </Section>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Products sold">
          {prods.length ? (
            <div className="max-h-96 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                    <TableHead className="text-right">Est. profit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {prods.map((p) => (
                    <TableRow key={p.name}>
                      <TableCell>{p.name}</TableCell>
                      <TableCell className="text-right tabular">{p.qty}</TableCell>
                      <TableCell className="text-right tabular">{N(p.total)}</TableCell>
                      <TableCell className="text-right tabular">{N(p.profit)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyNote>Nothing sold in this period.</EmptyNote>
          )}
        </Section>
        <Section title="Stock">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {outNow.length > 0 && <Badge variant="destructive">{outNow.length} out of stock</Badge>}
            {lowNow.length > 0 && <Badge variant="warning">{lowNow.length} low</Badge>}
            {!outNow.length && !lowNow.length && "Nothing low or out of stock right now."}
          </div>
          {(outNow.length > 0 || lowNow.length > 0) && <p className="text-sm">{[...outNow, ...lowNow].map((p) => `${p.name} (${p.qty})`).join(", ")}</p>}
          <h3 className="font-medium">Damaged, missing, expired and adjusted</h3>
          {issues.length ? (
            <Table>
              <TableBody>
                {issues.map((x) => (
                  <TableRow key={x.id}>
                    <TableCell className="text-muted-foreground">{fmtT(x.at)}</TableCell>
                    <TableCell className="whitespace-normal">
                      {prod(x.pid)?.name || "?"}
                      <div className="text-xs text-muted-foreground">
                        {MOVE[x.type]}
                        {x.note ? " · " + x.note : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Delta n={x.qty} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">None in this period.</p>
          )}
        </Section>
      </div>
      <Section title="Expenses by category">
        {Object.keys(byCat).length ? (
          <Table>
            <TableBody>
              {Object.entries(byCat)
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => (
                  <TableRow key={k}>
                    <TableCell>{k}</TableCell>
                    <TableCell className="text-right tabular">{N(v)}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyNote>No expenses in this period.</EmptyNote>
        )}
      </Section>
      <p className="text-xs text-muted-foreground">
        Estimated gross profit = sales minus the cost price of the items sold. Refunded sales are left out of sales. Status: <b>Needs Attention</b> when stock is out, credit is overdue, stock is missing or refunds happened; <b>Incomplete</b> when the period is still open or sales are on hold; otherwise <b>Complete</b>.
      </p>
    </>
  )
}
