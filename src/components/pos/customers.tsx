"use client"
import { PlusIcon } from "lucide-react"
import { EmptyNote, FilterBar, PageHeader, Section, StatCard, onEnter } from "@/components/shared/common"
import { custForm, custView } from "@/components/pos/customer-dialogs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { N, fmtDay, sum } from "@/lib/format"
import { creditReady, custLedger, customers, hasCredit, useStore } from "@/lib/store"
import { customerQuery } from "@/lib/ui-state"
import { SearchBox } from "@/components/pos/sales"

export function Customers() {
  useStore()
  const [query, setQuery] = customerQuery.use()
  const q = query.toLowerCase()
  const list = customers()
    .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || "").includes(q))
    .map((c) => ({ c, l: custLedger(c.id) }))
    .sort((a, b) => b.l.balance - a.l.balance || a.c.name.localeCompare(b.c.name))
  const all = customers().map((c) => custLedger(c.id))
  const owed = sum(all, "balance")
  const overdue = all.filter((l) => l.overdue)

  return (
    <>
      <PageHeader
        title="Customers"
        description="Customer details and credit sales"
        actions={
          <Button onClick={() => custForm(null)} data-act="newCustomer">
            <PlusIcon data-icon="inline-start" />
            Add customer
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard hero label="Customers owe" value={N(owed)} sub={`${all.filter((l) => l.balance > 0).length} customers with a balance`} />
        <StatCard label="Overdue" value={N(sum(overdue, "balance"))} sub={`${overdue.length} customer${overdue.length === 1 ? "" : "s"} past due date`} />
        <StatCard label="Customers saved" value={customers().length} />
      </div>
      <Section>
        <FilterBar>
          <SearchBox id="cq" value={query} placeholder="Search name or phone" onApply={setQuery} />
        </FilterBar>
        {list.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Owes</TableHead>
                <TableHead>Next due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map(({ c, l }) => (
                <TableRow key={c.id} className="cursor-pointer" tabIndex={0} data-cust={c.id} onClick={() => custView(c.id)} onKeyDown={onEnter(() => custView(c.id))}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.phone || "—"}</TableCell>
                  <TableCell className="text-right tabular">{N(l.balance)}</TableCell>
                  <TableCell>{l.nextDue ? fmtDay(l.nextDue) : "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {l.overdue ? <Badge variant="destructive">Overdue</Badge> : l.balance > 0 ? <Badge variant="warning">Owing</Badge> : <Badge variant="success">Clear</Badge>}
                      {hasCredit(c.id) && !creditReady(c) ? (
                        <Badge variant="destructive">Details missing</Badge>
                      ) : hasCredit(c.id) && !c.address ? (
                        <Badge variant="secondary">No address</Badge>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyNote>No customers yet. Customers are added at checkout or here.</EmptyNote>
        )}
      </Section>
    </>
  )
}
