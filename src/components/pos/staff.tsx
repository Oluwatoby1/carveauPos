"use client"

import * as React from "react"
import { CopyIcon, EllipsisVerticalIcon, MessageCircleIcon, PlusIcon, PrinterIcon } from "lucide-react"
import { toast } from "sonner"

import { EmptyNote, PageHeader, Section, SimpleSelect, StatCard, onEnter } from "@/components/shared/common"
import { Modal, ask, openModal } from "@/components/shared/dialogs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AuthError, addStaff, resetPin, setStaffActive, signInState, type SignInState } from "@/lib/auth"
import { APP_NAME, LIMITS, PERIODS, ROLES, type PeriodKind } from "@/lib/constants"
import { N, fmtT, inR, range, waPhone } from "@/lib/format"
import { copyText, printText } from "@/lib/io"
import { commit, db, log, metrics, staffCount, storeById, update, useStore } from "@/lib/store"
import type { Role, User } from "@/lib/types"

/* ---------- the ID and temporary PIN, shown once ---------- */
function Credentials({ u, pin, close }: { u: User; pin: string; close: () => void }) {
  const store = storeById(u.storeId)?.name || ""
  const text = [`${APP_NAME} sign-in for ${u.name}`, `${store} · ${ROLES[u.role]}`, "", `Staff ID: ${u.code}`, `Temporary PIN: ${pin}`, "", `Sign in at ${location.origin}`, "You will choose your own PIN the first time."].join("\n")
  return (
    <Modal
      title={`Give these to ${u.name}`}
      close={close}
      footer={
        <>
          <Button variant="outline" onClick={() => copyText(text)}>
            <CopyIcon data-icon="inline-start" />
            Copy
          </Button>
          <Button variant="outline" asChild>
            <a target="_blank" rel="noopener" href={`https://wa.me/${u.phone ? waPhone(u.phone) : ""}?text=${encodeURIComponent(text)}`}>
              <MessageCircleIcon data-icon="inline-start" />
              WhatsApp
            </a>
          </Button>
          <Button variant="outline" onClick={() => printText(text, `Sign-in for ${u.code}`)}>
            <PrinterIcon data-icon="inline-start" />
            Print
          </Button>
          <Button onClick={close} data-ok>Done</Button>
        </>
      }
    >
      <dl className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Staff ID</dt>
          <dd className="font-mono text-2xl font-semibold" data-code>{u.code}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Temporary PIN</dt>
          <dd className="font-mono text-2xl font-semibold" data-temp>{pin}</dd>
        </div>
      </dl>
      <Alert variant="warning">
        <AlertDescription>This PIN is shown only once. {u.name} will choose a new one at first sign-in. If it is lost, reset it from the staff list.</AlertDescription>
      </Alert>
    </Modal>
  )
}
async function issuePin(u: User) {
  try {
    const pin = await resetPin(u)
    openModal((close) => <Credentials u={u} pin={pin} close={close} />)
    return true
  } catch (x) {
    if (!(x instanceof AuthError)) console.error(x)
    toast.error(x instanceof AuthError ? x.message : "Could not create the PIN")
    return false
  }
}

/* ---------- owner's actions on a staff ID ---------- */
async function askReset(u: User) {
  const r = await ask({ title: `Reset the PIN of ${u.name}?`, text: "Their current PIN stops working. You get a new temporary PIN to give them.", ok: "Reset PIN" })
  if (r == null || !(await issuePin(u))) return
  log("PIN reset", `${u.name} · ${u.code}`, { storeId: u.storeId })
  commit()
}
async function askActive(u: User) {
  const on = !u.active
  const reason = u.active
    ? await ask({ title: `Deactivate ${u.name}?`, text: `${u.code} stops working at once. Their past sales and records are kept, and you can reactivate them later.`, label: "Reason", required: true, ok: "Deactivate", danger: true })
    : await ask({ title: `Reactivate ${u.name}?`, text: `They can sign in with ${u.code} and their old PIN again. Reset the PIN too if someone else may know it.`, ok: "Reactivate" })
  if (reason == null) return
  try {
    setStaffActive(u.id, on, reason)
    toast(`${u.name} is ${on ? "active again" : "deactivated"}`)
  } catch (x) {
    toast.error(x instanceof AuthError ? x.message : "Could not save")
  }
}

/* ---------- one person's work ---------- */
function StaffView({ u, close }: { u: User; close: () => void }) {
  useStore()
  const [when, setWhen] = React.useState<PeriodKind>("month")
  const r = range(when)
  const m = metrics(r).staff[u.id]
  const acts = db.S.activity.filter((a) => a.userId === u.id && inR(a.at, r)).slice(-20).reverse()
  return (
    <Modal
      wide
      title={u.name}
      description={`${u.code} · ${ROLES[u.role]} · ${u.phone || "No phone number"}`}
      close={close}
      footer={
        <Button variant="outline" onClick={() => { close(); staffForm(u) }}>
          Edit details
        </Button>
      }
    >
      <SimpleSelect label="Period" value={when} onChange={(v) => setWhen(v as PeriodKind)} options={PERIODS.filter(([k]) => k !== "custom")} />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard hero label="Sales" value={N(m?.total)} sub={`${m?.n ?? 0} receipts`} />
        <StatCard label="Discounts" value={N(m?.discount)} />
        <StatCard label="Refunds" value={N(m?.refunds)} />
      </div>
      <h3 className="font-medium">Latest activity</h3>
      {acts.length ? (
        <Table>
          <TableBody>
            {acts.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="align-top text-muted-foreground">{fmtT(a.at)}</TableCell>
                <TableCell className="whitespace-normal">
                  <b>{a.action}</b> {a.detail}
                  {a.reason && <div className="text-xs text-muted-foreground">{a.reason}</div>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyNote>Nothing in this period.</EmptyNote>
      )}
    </Modal>
  )
}
const staffView = (u: User) => openModal((close) => <StaffView u={u} close={close} />)

/* ---------- add or edit ---------- */
function StaffForm({ u, close }: { u: User | null; close: () => void }) {
  const store = storeById(u?.storeId ?? db.curStore)
  const [busy, setBusy] = React.useState(false)
  const [f, setF] = React.useState({ name: u?.name || "", phone: u?.phone || "", role: (u?.role || "cashier") as Role })
  const save = async () => {
    const name = f.name.trim()
    const phone = f.phone.trim()
    if (!name) return toast.error("Enter the name")
    if (u) {
      const was = ROLES[u.role]
      update(u, { name, phone, role: f.role })
      log("Staff edited", `${name} · ${u.code}${was !== ROLES[u.role] ? `: ${was} → ${ROLES[u.role]}` : ""}`, { storeId: u.storeId })
      commit()
      close()
      return toast("Saved")
    }
    if (staffCount() >= LIMITS.staff) return toast.error(`Your plan allows ${LIMITS.staff} active staff`)
    setBusy(true)
    const nu = addStaff({ name, phone, role: f.role })
    log("Staff added", `${name} · ${ROLES[nu.role]} · ${nu.code}`, { storeId: nu.storeId })
    commit()
    close()
    await issuePin(nu)
    commit()
  }
  return (
    <Modal
      title={u ? u.name : "Add staff member"}
      description={u ? `${u.code} · ${store?.name}` : `They will work in ${store?.name}. The app creates their staff ID and first PIN.`}
      close={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} disabled={busy} data-ok>{u ? "Save" : "Add staff"}</Button>
        </>
      }
    >
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="sn">Full name</FieldLabel>
            <Input id="sn" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="sp">Phone number (optional)</FieldLabel>
            <Input id="sp" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="sr">Role</FieldLabel>
          <SimpleSelect id="sr" className="w-full" value={f.role} onChange={(v) => setF({ ...f, role: v as Role })} options={(Object.entries(ROLES) as [string, string][]).filter(([k]) => k !== "owner")} />
          <FieldDescription>Someone who also works in another store gets a second ID there, with its own role.</FieldDescription>
        </Field>
      </FieldGroup>
    </Modal>
  )
}
export const staffForm = (u: User | null) => openModal((close) => <StaffForm u={u} close={close} />)

const SIGN_IN: Record<SignInState, [string, "success" | "warning" | "destructive"]> = {
  ready: ["Active", "success"],
  temp: ["Waiting for first sign-in", "warning"],
  locked: ["Locked", "destructive"],
  none: ["Needs a PIN reset", "warning"],
}

export function Staff() {
  useStore()
  const store = storeById(db.curStore)
  const list = db.S.users.filter((u) => u.role !== "owner" && u.storeId === db.curStore).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
  const full = staffCount() >= LIMITS.staff || !!store?.closedAt
  return (
    <>
      <PageHeader
        title={`Staff of ${store?.name}`}
        description={`${list.length} here. ${staffCount()} of ${LIMITS.staff} active staff used across your stores.`}
        actions={
          <Button onClick={() => staffForm(null)} disabled={full} title={store?.closedAt ? "This store is closed" : full ? "Plan limit reached" : undefined} data-act="newStaff">
            <PlusIcon data-icon="inline-start" />
            Add staff
          </Button>
        }
      />
      <Section>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Staff ID</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((u) => {
              const [label, tone] = SIGN_IN[signInState(u)]
              return (
                <TableRow key={u.id} className="cursor-pointer" tabIndex={0} data-u={u.id} onClick={() => staffView(u)} onKeyDown={onEnter(() => staffView(u))}>
                  <TableCell className="font-medium">{u.name}</TableCell>
                  <TableCell className="font-mono">{u.code}</TableCell>
                  <TableCell>{ROLES[u.role]}</TableCell>
                  <TableCell>{u.phone || ""}</TableCell>
                  <TableCell>{u.lastLogin ? fmtT(u.lastLogin) : "Never"}</TableCell>
                  <TableCell>{u.active ? <Badge variant={tone}>{label}</Badge> : <Badge variant="secondary">Deactivated</Badge>}</TableCell>
                  {/* the menu's clicks and keys must not also open the row */}
                  <TableCell onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${u.name}`} data-menu={u.id}>
                          <EllipsisVerticalIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => staffView(u)}>View their work</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => staffForm(u)}>Edit details</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => askReset(u)}>Reset PIN</DropdownMenuItem>
                        <DropdownMenuItem variant={u.active ? "destructive" : "default"} onSelect={() => askActive(u)}>{u.active ? "Deactivate" : "Reactivate"}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )
            })}
            {!list.length && (
              <TableRow>
                <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">No staff in this store yet.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Section>
      <Section title="What each role can do">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Role</TableHead>
              <TableHead>Access</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="[&_td]:whitespace-normal">
            <TableRow><TableCell className="font-medium">Owner</TableCell><TableCell>Every store, one at a time: sales, stock, money, reports, staff and settings.</TableCell></TableRow>
            <TableRow><TableCell className="font-medium">Manager</TableCell><TableCell>Their store: checkout, sales, products, stock, expenses, customers, reports and activity. Approves discounts, refunds and stock counts.</TableCell></TableRow>
            <TableRow><TableCell className="font-medium">Cashier</TableCell><TableCell>Checkout, their own sales, and customer details. Discounts and refunds need approval.</TableCell></TableRow>
            <TableRow><TableCell className="font-medium">Stock Officer</TableCell><TableCell>Products list, receiving stock, stock counts and damaged, missing or expired stock. Applying a count needs approval.</TableCell></TableRow>
          </TableBody>
        </Table>
      </Section>
    </>
  )
}
