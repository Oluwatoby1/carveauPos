"use client"
import { CopyIcon, DownloadIcon } from "lucide-react"
import { EmptyNote, FilterBar, PageHeader, Section, SimpleSelect, StatCard } from "@/components/shared/common"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { APP_VERSION } from "@/lib/constants"
import { fmtT, inR, range, toCSV, todayKey } from "@/lib/format"
import { copyText, download } from "@/lib/io"
import { DEVICE, db, storeById, uname, useStore } from "@/lib/store"
import type { Level } from "@/lib/types"
import { sysFilter } from "@/lib/ui-state"
import { SearchBox } from "@/components/pos/sales"

const LVL: Record<Level, [string, "secondary" | "warning" | "destructive"]> = {
  info: ["Info", "secondary"],
  warn: ["Warning", "warning"],
  error: ["Error", "destructive"],
}
const SYS_MAX = 1000

function sysList() {
  const f = sysFilter.get()
  let list = db.S.syslog.slice()
  if (f.level) list = list.filter((e) => e.level === f.level)
  if (f.q) {
    const q = f.q.toLowerCase()
    list = list.filter((e) => (e.event + " " + e.detail + " " + e.device).toLowerCase().includes(q))
  }
  return list.reverse()
}
const exportCSV = () =>
  download(
    `system-log-${todayKey()}.csv`,
    toCSV([
      ["Time", "Level", "Event", "Details", "Staff", "Store", "Device"],
      ...sysList().reverse().map((e) => [new Date(e.at).toLocaleString("en-NG"), e.level, e.event, e.detail, e.userId ? uname(e.userId) : "", storeById(e.storeId)?.name || "", e.device]),
    ])
  )
const copySupport = () =>
  copyText(
    `CarveauPOS ${APP_VERSION} · ${db.S.business.name} · ${DEVICE}\n` +
      sysList().slice(0, 200).reverse().map((e) => `${e.at} [${e.level}] ${e.event}${e.detail ? ": " + e.detail : ""}`).join("\n")
  )

export function SystemLog() {
  useStore()
  const [f, setF] = sysFilter.use()
  const list = sysList()
  const wk = range("week")
  const errs = db.S.syslog.filter((e) => e.level === "error" && inR(e.at, wk)).length
  const warns = db.S.syslog.filter((e) => e.level === "warn" && inR(e.at, wk)).length
  const kb = Math.round(JSON.stringify(db.S).length / 1024)
  const lastErr = db.S.syslog.filter((e) => e.level === "error").slice(-1)[0]
  return (
    <>
      <PageHeader
        title="System log"
        description="Technical events: app starts, sync, storage, errors, failed sign-ins, printing and backups."
        actions={
          <>
            <Button variant="outline" onClick={copySupport}>
              <CopyIcon data-icon="inline-start" />
              Copy for support
            </Button>
            <Button onClick={exportCSV}>
              <DownloadIcon data-icon="inline-start" />
              Export CSV
            </Button>
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Errors, last 7 days" value={errs} sub={lastErr ? "Last: " + lastErr.event : "None"} />
        <StatCard label="Warnings, last 7 days" value={warns} />
        <StatCard label="Records stored" value={kb + " KB"} sub={db.storageOk ? "Saving on this device works" : <span className="text-destructive">Browser storage is off</span>} />
        <StatCard label="App version" value={APP_VERSION} sub={db.syncNote} />
      </div>
      <Section>
        <FilterBar>
          <SimpleSelect label="Level" value={f.level} onChange={(level) => setF({ ...f, level })} options={[["", "All levels"], ...(Object.entries(LVL).map(([k, v]) => [k, v[0]]) as [string, string][])]} />
          <SearchBox id="yq" value={f.q} placeholder="Search events" onApply={(q) => setF({ ...f, q })} />
          <span className="text-sm text-muted-foreground">This device: {DEVICE}</span>
        </FilterBar>
        {list.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Level</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Staff</TableHead>
                <TableHead>Device</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.slice(0, 400).map((e) => (
                <TableRow key={e.id}>
                  <TableCell>{fmtT(e.at)}</TableCell>
                  <TableCell>
                    <Badge variant={LVL[e.level]?.[1] ?? "secondary"}>{LVL[e.level]?.[0] || e.level}</Badge>
                  </TableCell>
                  <TableCell className="font-medium">{e.event}</TableCell>
                  <TableCell className="min-w-56 whitespace-normal">{e.detail}</TableCell>
                  <TableCell>{e.userId ? uname(e.userId) : "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{e.device}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyNote>No events.</EmptyNote>
        )}
        <p className="text-xs text-muted-foreground">The newest {SYS_MAX} events are kept.</p>
      </Section>
    </>
  )
}
