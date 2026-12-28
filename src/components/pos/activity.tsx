"use client"
import { EmptyNote, FilterBar, PageHeader, Section, SimpleSelect } from "@/components/shared/common"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PERIODS, type PeriodKind } from "@/lib/constants"
import { fmtT, inR, range } from "@/lib/format"
import { db, uname, useStore } from "@/lib/store"
import { activityFilter } from "@/lib/ui-state"

export function Activity() {
  useStore()
  const [f, setF] = activityFilter.use()
  const r = range(f.when)
  let list = db.S.activity.filter((a) => (a.storeId === db.curStore || a.storeId === null) && inR(a.at, r))
  const actions = [...new Set(list.map((a) => a.action))].sort()
  if (f.staff) list = list.filter((a) => a.userId === f.staff)
  if (f.action) list = list.filter((a) => a.action === f.action)
  list = list.slice().reverse().slice(0, 500)
  return (
    <>
      <PageHeader title="Activity history" description="Who did what, and when. Records cannot be deleted." />
      <Section>
        <FilterBar>
          <SimpleSelect label="Period" value={f.when} onChange={(v) => setF({ ...f, when: v as PeriodKind })} options={PERIODS.filter((p) => p[0] !== "custom")} />
          <SimpleSelect label="Staff" value={f.staff} onChange={(staff) => setF({ ...f, staff })} options={[["", "All staff"], ...db.S.users.filter((u) => u.role === "owner" || u.storeId === db.curStore).map((u) => [u.id, u.name] as [string, string])]} />
          <SimpleSelect label="Action" value={f.action} onChange={(action) => setF({ ...f, action })} options={[["", "All actions"], ...actions.map((a) => [a, a] as [string, string])]} />
        </FilterBar>
        {list.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Staff</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Approved by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{fmtT(a.at)}</TableCell>
                  <TableCell>{uname(a.userId)}</TableCell>
                  <TableCell className="font-medium">{a.action}</TableCell>
                  <TableCell className="min-w-56 whitespace-normal">{a.detail}</TableCell>
                  <TableCell className="whitespace-normal">{a.reason || ""}</TableCell>
                  <TableCell>{a.approvedBy && a.approvedBy !== a.userId ? uname(a.approvedBy) : ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyNote>No activity in this period.</EmptyNote>
        )}
      </Section>
    </>
  )
}
