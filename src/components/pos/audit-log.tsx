"use client"
import { DownloadIcon, ShieldCheckIcon } from "lucide-react"
import { EmptyNote, FilterBar, PageHeader, Section, SimpleSelect } from "@/components/shared/common"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SINGLE, TRACK, verifyAudit } from "@/lib/audit"
import { PERIODS, type PeriodKind } from "@/lib/constants"
import { fmtT, inR, range, toCSV, todayKey } from "@/lib/format"
import { download } from "@/lib/io"
import { db, storeById, syslog, uname, useStore } from "@/lib/store"
import { auditCheck, auditFilter } from "@/lib/ui-state"
import { SearchBox } from "@/components/pos/sales"

const ENT: Record<string, string> = Object.assign({}, ...Object.entries(TRACK).map(([k, v]) => ({ [k]: v.name })), SINGLE, { system: "System" })
const ACT_VARIANT: Record<string, "success" | "secondary" | "destructive" | "warning"> = {
  created: "success", updated: "secondary", deleted: "destructive", archived: "warning", refunded: "destructive",
  deactivated: "warning", activated: "success", cleared: "destructive", restored: "warning",
}

function audList() {
  const f = auditFilter.get()
  const me = db.me!
  const r = range(f.when)
  let list = db.S.audit.filter((e) => inR(e.at, r))
  if (!(me.role === "owner" && f.all)) list = list.filter((e) => e.storeId === db.curStore || (me.role === "owner" && e.storeId === null))
  if (f.entity) list = list.filter((e) => e.entity === f.entity)
  if (f.user) list = list.filter((e) => e.userId === f.user)
  if (f.q) {
    const q = f.q.toLowerCase()
    list = list.filter((e) => (e.label + " " + e.changes.map((c) => c.f + " " + c.from + " " + c.to).join(" ") + " " + e.cause).toLowerCase().includes(q))
  }
  return list.slice().reverse()
}

function verify() {
  const bad = verifyAudit()
  const A = db.S.audit
  const res =
    bad < 0
      ? { ok: true, text: `All ${A.length} audit entries check out: nothing has been removed or altered.` }
      : { ok: false, text: `The audit log was altered at entry ${bad + 1} of ${A.length} (${fmtT(A[bad].at)}). Entries from that point cannot be trusted.` }
  auditCheck.set(res)
  syslog(bad < 0 ? "info" : "error", "Audit log checked", res.text, true)
}

function exportCSV() {
  const rows: unknown[][] = [["Time", "Staff", "Store", "Record type", "Record", "Change", "Field", "Before", "After", "Triggered by", "Fingerprint"]]
  for (const e of audList().reverse()) {
    const base = [new Date(e.at).toLocaleString("en-NG"), e.userId ? uname(e.userId) : "System", storeById(e.storeId)?.name || "Business", ENT[e.entity] || e.entity, e.label, e.action]
    if (!e.changes.length) rows.push([...base, "", "", "", e.cause, e.hash])
    for (const c of e.changes) rows.push([...base, c.f, c.from, c.to, e.cause, e.hash])
  }
  download(`audit-log-${todayKey()}.csv`, toCSV(rows))
}

export function AuditLog() {
  useStore()
  const [f, setF] = auditFilter.use()
  const [check] = auditCheck.use()
  const me = db.me!
  const list = audList()
  const shown = list.slice(0, 400)
  const staff = db.S.users.filter((u) => me.role === "owner" || u.role === "owner" || u.storeId === db.curStore)
  const multi = me.role === "owner" && db.S.stores.length > 1

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every change to products, prices, stock, sales, expenses, customers, staff and settings, with the value before and after."
        actions={
          <>
            <Button variant="outline" onClick={verify}>
              <ShieldCheckIcon data-icon="inline-start" />
              Check for tampering
            </Button>
            <Button onClick={exportCSV}>
              <DownloadIcon data-icon="inline-start" />
              Export CSV
            </Button>
          </>
        }
      />
      {check && (
        <Alert variant={check.ok ? "success" : "destructive"}>
          <AlertDescription>{check.text}</AlertDescription>
        </Alert>
      )}
      <Section>
        <FilterBar>
          <SimpleSelect label="Period" value={f.when} onChange={(v) => setF({ ...f, when: v as PeriodKind })} options={[...PERIODS.filter((p) => p[0] !== "custom"), ["all", "All time"]]} />
          <SimpleSelect label="Record type" value={f.entity} onChange={(entity) => setF({ ...f, entity })} options={[["", "All record types"], ...(Object.entries(ENT) as [string, string][])]} />
          <SimpleSelect label="Staff" value={f.user} onChange={(user) => setF({ ...f, user })} options={[["", "All staff"], ...staff.map((u) => [u.id, u.name] as [string, string])]} />
          <SearchBox id="dq" value={f.q} placeholder="Search records or values" onApply={(q) => setF({ ...f, q })} />
          {multi && (
            <Field orientation="horizontal" className="w-auto">
              <Checkbox id="dall" checked={f.all} onCheckedChange={(v) => setF({ ...f, all: v === true })} />
              <FieldLabel htmlFor="dall">All stores</FieldLabel>
            </Field>
          )}
        </FilterBar>
        <p className="text-sm text-muted-foreground">
          {list.length} change{list.length === 1 ? "" : "s"}
          {list.length > shown.length ? ` · showing the latest ${shown.length}; export to see all` : ""}
        </p>
        {shown.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Staff</TableHead>
                <TableHead>Record</TableHead>
                <TableHead>Change</TableHead>
                <TableHead>Before → after</TableHead>
                <TableHead>Triggered by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="align-top">{fmtT(e.at)}</TableCell>
                  <TableCell className="align-top">{e.userId ? uname(e.userId) : "System"}</TableCell>
                  <TableCell className="align-top">
                    <b>{e.label}</b>
                    <div className="text-xs text-muted-foreground">
                      {ENT[e.entity] || e.entity}
                      {me.role === "owner" && f.all && e.storeId ? " · " + (storeById(e.storeId)?.name || "") : ""}
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={ACT_VARIANT[e.action] ?? "secondary"}>{e.action}</Badge>
                  </TableCell>
                  <TableCell className="min-w-64 align-top whitespace-normal">
                    {e.changes.length ? (
                      e.changes.map((c, i) => (
                        <div key={i}>
                          <span className="text-muted-foreground">{c.f}:</span>{" "}
                          {c.from !== "—" && (
                            <>
                              <s className="text-destructive">{c.from}</s> →{" "}
                            </>
                          )}
                          <b>{c.to}</b>
                        </div>
                      ))
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="align-top whitespace-normal">{e.cause || ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyNote>No changes in this period.</EmptyNote>
        )}
      </Section>
      <p className="text-xs text-muted-foreground">
        Each entry carries a fingerprint of the one before it, so a deleted or edited entry breaks the chain and shows up in "Check for tampering". This check runs in the browser; a server-side log is planned for the production version.
      </p>
    </>
  )
}
