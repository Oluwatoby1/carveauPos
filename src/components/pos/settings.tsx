"use client"
import * as React from "react"
import { CheckIcon, CopyIcon, DownloadIcon, MonitorIcon, MoonIcon, PrinterIcon, SunIcon, UploadIcon } from "lucide-react"
import { toast } from "sonner"
import { AccountSettings } from "@/components/pos/settings-account"
import { PageHeader, Section, SimpleSelect } from "@/components/shared/common"
import { ask } from "@/components/shared/dialogs"
import { useTheme, type Theme } from "@/components/layout/theme-provider"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { auditAdd, resetAuditBase } from "@/lib/audit"
import { replaceRecords, syncAccounts } from "@/lib/auth"
import { APP_VERSION, LIMITS } from "@/lib/constants"
import { isFramed, num, todayKey } from "@/lib/format"
import { copyText, download, testPrint } from "@/lib/io"
import { seed } from "@/lib/seed"
import { commit, db, log, migrate, notify, openStores, staffCount, syslog, useStore } from "@/lib/store"
import type { Settings as SettingsT } from "@/lib/types"
import { settingsTab } from "@/lib/ui-state"
import { cn } from "@/lib/utils"

const SET_TABS: [string, string][] = [
  ["general", "General"],
  ["account", "Your account"],
  ["approvals", "Approvals"],
  ["printer", "Receipt printer"],
  ["appearance", "Appearance"],
  ["data", "Backup & data"],
]

function General() {
  const S = db.S
  const [f, setF] = React.useState({ name: S.business.name, phone: S.business.phone, low: String(S.settings.lowDefault), footer: S.business.footer })
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    const n = f.name.trim()
    if (!n) return toast.error("Enter the business name")
    S.business = { name: n, phone: f.phone.trim(), footer: f.footer.trim() }
    S.settings.lowDefault = Math.max(0, Math.floor(num(f.low)))
    log("Settings changed", "Business details", { storeId: null })
    commit()
    toast("Saved")
  }
  return (
    <>
      <Section title="Business and receipts" description="Shown on receipts and reports.">
        <form id="bf" onSubmit={save}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="bn">Business name</FieldLabel>
              <Input id="bn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="bp">Business phone</FieldLabel>
                <Input id="bp" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="bl">Default low-stock level</FieldLabel>
                <Input id="bl" type="number" min={0} step={1} value={f.low} onChange={(e) => setF({ ...f, low: e.target.value })} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="bfo">Receipt message</FieldLabel>
              <Input id="bfo" value={f.footer} onChange={(e) => setF({ ...f, footer: e.target.value })} />
            </Field>
            <div>
              <Button type="submit">
                <CheckIcon data-icon="inline-start" />
                Save changes
              </Button>
            </div>
          </FieldGroup>
        </form>
      </Section>
      <Section title="Plan" description="CarveauPOS Founding Business Plan">
        <Table>
          <TableBody>
            <TableRow><TableCell>Stores</TableCell><TableCell className="text-right tabular">{openStores().length} of {LIMITS.stores}</TableCell></TableRow>
            <TableRow><TableCell>Staff accounts</TableCell><TableCell className="text-right tabular">{staffCount()} of {LIMITS.staff}</TableCell></TableRow>
            <TableRow><TableCell>Products</TableCell><TableCell className="text-right tabular">{S.products.filter((p) => !p.archived).length} · unlimited</TableCell></TableRow>
            <TableRow><TableCell>App version</TableCell><TableCell className="text-right tabular">{APP_VERSION}</TableCell></TableRow>
          </TableBody>
        </Table>
      </Section>
    </>
  )
}

function Approvals() {
  const a = db.S.settings.approve
  const items: [keyof SettingsT["approve"], string][] = [
    ["discount", "Giving a discount at checkout"],
    ["refund", "Refunding a sale"],
    ["count", "Applying a stock count that changes quantities"],
  ]
  return (
    <Section title="Actions that need approval" description="When a cashier or stock officer does these, a manager or the owner must type their PIN on that screen, or approve a request from their own.">
      <FieldSet>
        <FieldLegend variant="label" className="sr-only">Actions that need approval</FieldLegend>
        <FieldGroup className="gap-3">
          {items.map(([k, t]) => (
            <Field key={k} orientation="horizontal">
              <Checkbox
                id={`ap-${k}`}
                data-ap={k}
                checked={a[k]}
                onCheckedChange={(v) => {
                  a[k] = v === true
                  log("Settings changed", `Approval for ${k} ${a[k] ? "on" : "off"}`, { storeId: null })
                  commit()
                  toast("Saved")
                }}
              />
              <FieldLabel htmlFor={`ap-${k}`} className="font-normal">{t}</FieldLabel>
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>
      <Alert>
        <AlertDescription>Sales, stock changes, expenses and refunds are always kept in the activity history and audit log, and cannot be deleted by staff.</AlertDescription>
      </Alert>
    </Section>
  )
}

function Printer() {
  const pr = db.S.settings.printer
  const save = (p: Partial<SettingsT["printer"]>) => {
    db.S.settings.printer = { ...pr, ...p }
    log("Settings changed", "Receipt printer", { storeId: null })
    commit()
    toast("Saved")
  }
  return (
    <Section title="Receipt printer" description="Works with 58 mm and 80 mm thermal printers, such as the XPrinter 80 mm, set up as the device's printer.">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="pp">Paper width</FieldLabel>
            <SimpleSelect id="pp" className="w-full" value={pr.paper} onChange={(v) => save({ paper: v as "80" | "58" })} options={[["80", "80 mm (40 characters)"], ["58", "58 mm (30 characters)"]]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="pcp">Copies per receipt</FieldLabel>
            <SimpleSelect id="pcp" className="w-full" value={String(pr.copies)} onChange={(v) => save({ copies: +v })} options={[["1", "1 copy"], ["2", "2 copies (customer + store)"], ["3", "3 copies"]]} />
          </Field>
        </div>
        <Field orientation="horizontal">
          <Checkbox id="pauto" checked={pr.auto} onCheckedChange={(v) => save({ auto: v === true })} />
          <FieldLabel htmlFor="pauto" className="font-normal">Print automatically when a sale is completed</FieldLabel>
        </Field>
        <div>
          <Button variant="outline" onClick={testPrint}>
            <PrinterIcon data-icon="inline-start" />
            Print a test receipt
          </Button>
        </div>
      </FieldGroup>
      <Alert>
        <AlertDescription>
          {isFramed()
            ? "Inside this preview the browser cannot reach a printer, so Print saves a ready-to-print file. Hosted on its own website, the app prints directly and can print automatically."
            : "Choose the receipt printer in the print window the first time, and turn off headers and footers there for a clean receipt."}
        </AlertDescription>
      </Alert>
    </Section>
  )
}

function ModePreview({ mode }: { mode: Theme }) {
  const one = (dark: boolean) => (
    <div className={cn("flex flex-1 gap-1.5 p-2", dark ? "bg-neutral-950" : "bg-white")}>
      <i className={cn("w-1/4 rounded-sm", dark ? "bg-neutral-800" : "bg-neutral-100")} />
      <div className="flex flex-1 flex-col gap-1.5">
        <i className={cn("h-2.5 w-3/5 rounded-sm", dark ? "bg-neutral-700" : "bg-neutral-200")} />
        <i className="h-5 rounded-sm bg-primary/80" />
        <i className={cn("h-2 w-4/5 rounded-sm", dark ? "bg-neutral-700" : "bg-neutral-200")} />
      </div>
    </div>
  )
  return <div className="flex h-24 overflow-hidden rounded-md border">{mode === "system" ? <>{one(false)}{one(true)}</> : one(mode === "dark")}</div>
}

function Appearance() {
  const { theme, setTheme } = useTheme()
  const modes: [Theme, string, React.ElementType][] = [
    ["light", "Light", SunIcon],
    ["dark", "Dark", MoonIcon],
    ["system", "System", MonitorIcon],
  ]
  return (
    <Section title="Theme" description="Choose how the app looks on this device. You can also switch with the button at the top right of every screen.">
      <RadioGroup
        aria-label="Theme"
        className="grid gap-3 sm:grid-cols-3"
        value={theme}
        onValueChange={(v) => {
          setTheme(v as Theme)
          toast(`Theme: ${v === "system" ? "follows the device" : v}`)
        }}
      >
        {modes.map(([k, n, Icon]) => (
          <FieldLabel key={k} htmlFor={`mode-${k}`}>
            <Field className="gap-3">
              <ModePreview mode={k} />
              <div className="flex items-center gap-2">
                <RadioGroupItem value={k} id={`mode-${k}`} data-mode={k} />
                <Icon className="size-4" />
                <span>{n}</span>
              </div>
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
      <FieldDescription>System follows the device's own light or dark setting. Saved on this device only, so each till can have its own.</FieldDescription>
    </Section>
  )
}

/* ---------- backup & data ---------- */
function backupCopy() {
  const j = JSON.stringify(db.S)
  copyText(j)
  syslog("info", "Backup copied", Math.round(j.length / 1024) + " KB", true)
}
async function backupRestore() {
  const t = await ask({ title: "Restore from backup", text: "Paste a backup copied from Settings. It replaces every record in this app.", label: "Backup text", type: "textarea", required: true, ok: "Restore", danger: true })
  if (t == null) return
  try {
    const d = JSON.parse(t)
    if (!d.users || !d.stores || !d.business) throw new Error("invalid")
    replaceRecords(migrate(d))
    resetAuditBase()
    log("Backup restored", "", { storeId: null })
    auditAdd("system", null, "restored", "All records", [{ f: "records", from: "—", to: "replaced from backup" }], "Backup restored", null)
    syslog("warn", "Backup restored", `By ${db.me!.name}`)
    commit()
    toast("Backup restored. Staff who cannot sign in need a PIN reset, in Staff.")
  } catch {
    syslog("warn", "Backup restore failed", "Invalid backup text", true)
    toast.error("That is not a valid backup")
  }
}
async function clearAll() {
  const S = db.S
  const word = S.sample ? "CLEAR" : "ERASE"
  const r = await ask({
    title: S.sample ? "Clear sample data?" : "Erase all records?",
    text: (
      <>
        This cannot be undone. Type <b>{word}</b> to confirm.
      </>
    ),
    label: "Confirmation",
    required: true,
    ok: S.sample ? "Clear sample data" : "Erase",
    danger: true,
  })
  if (r == null) return
  if (r.toUpperCase() !== word) return toast.error("Not confirmed")
  const owner = S.users.find((u) => u.role === "owner")!
  for (const k of ["categories", "products", "sales", "moves", "expenses", "customers", "repayments", "approvals", "activity"] as const) (S[k] as unknown[]) = []
  const wasSample = S.sample
  S.users = [owner]
  S.seq = {}
  S.stores.forEach((s) => (S.seq[s.id] = 0))
  S.sample = false
  S.audit = []
  db.setUser(owner)
  syncAccounts()
  resetAuditBase()
  auditAdd("system", null, "cleared", wasSample ? "Sample data" : "All records", [{ f: "records", from: "previous records", to: "cleared" }], "Records cleared", null)
  syslog("warn", "Records cleared", wasSample ? "Sample data removed" : "All records erased")
  log("Records cleared", wasSample ? "Sample data removed" : "All records erased", { storeId: null })
  commit()
  toast("Done. Your sign-in is unchanged.")
}
async function loadSample() {
  const r = await ask({ title: "Load sample data?", text: "This replaces all current records and staff with the sample store. Your own sign-in stays the same.", ok: "Load sample", danger: true })
  if (r == null) return
  replaceRecords(seed())
  resetAuditBase()
  syslog("info", "Sample data loaded")
  commit()
  notify()
}

function Data() {
  const S = db.S
  const size = (JSON.stringify(S).length / 1024).toFixed(0)
  return (
    <>
      <Section title="Backup" description={`${db.syncNote} · ${size} KB of records. Copy a backup now and then, and keep it somewhere safe.`}>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={backupCopy}>
            <CopyIcon data-icon="inline-start" />
            Copy backup
          </Button>
          <Button variant="outline" onClick={() => download(`carveaupos-backup-${todayKey()}.json`, JSON.stringify(db.S), "application/json")}>
            <DownloadIcon data-icon="inline-start" />
            Download backup
          </Button>
          <Button variant="outline" onClick={backupRestore}>
            <UploadIcon data-icon="inline-start" />
            Restore from backup
          </Button>
        </div>
      </Section>
      <Section
        className="ring-destructive/30"
        title={S.sample ? "Start using real records" : "Danger zone"}
        description={
          S.sample
            ? "Sample data is loaded. Clearing it removes all sample products, sales, customers, expenses and staff, and keeps your owner account and stores."
            : "Erasing removes every record except your owner account and stores. This cannot be undone."
        }
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" onClick={clearAll} data-act="clearAll">
            {S.sample ? "Clear sample data" : "Erase all records"}
          </Button>
          {!S.sample && (
            <Button variant="outline" onClick={loadSample}>
              Load sample data
            </Button>
          )}
        </div>
      </Section>
    </>
  )
}

export function Settings() {
  useStore()
  const [tab, setTab] = settingsTab.use()
  const t = SET_TABS.some(([k]) => k === tab) ? tab : "general"
  return (
    <>
      <PageHeader title="Settings" description="Business details, approvals, printing, appearance and data" />
      <Tabs value={t} onValueChange={setTab}>
        <div className="max-w-full overflow-x-auto">
          <TabsList aria-label="Settings sections">
            {SET_TABS.map(([k, n]) => (
              <TabsTrigger key={k} value={k} data-stab={k}>
                {n}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      <div className="grid max-w-3xl gap-4">
        {t === "general" && <General key={db.S.business.name} />}
        {t === "account" && <AccountSettings />}
        {t === "approvals" && <Approvals />}
        {t === "printer" && <Printer />}
        {t === "appearance" && <Appearance />}
        {t === "data" && <Data />}
      </div>
    </>
  )
}
