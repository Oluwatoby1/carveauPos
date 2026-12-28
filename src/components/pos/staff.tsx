"use client"
import * as React from "react"
import { PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { PageHeader, Section, SimpleSelect, onEnter } from "@/components/shared/common"
import { Modal, openModal } from "@/components/shared/dialogs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AuthError, MIN_PASSWORD, cleanEmail, emailOK, hasAccount, saveAccount } from "@/lib/auth"
import { LIMITS, ROLES } from "@/lib/constants"
import { fmtT, uid } from "@/lib/format"
import { commit, db, log, staffCount, storeById, update, useStore } from "@/lib/store"
import type { Role, User } from "@/lib/types"

function StaffForm({ u, close }: { u: User | null; close: () => void }) {
  const isNew = !u
  const owner = u?.role === "owner"
  const S = db.S
  const [busy, setBusy] = React.useState(false)
  const [f, setF] = React.useState({ name: u?.name || "", email: u?.email || "", password: "", phone: u?.phone || "", role: (u?.role || "cashier") as Role, storeId: u?.storeId || db.curStore, pin: "" })
  const approver = owner || f.role === "manager"
  const signsIn = !!u && hasAccount(u.id)
  const toggle = () => {
    if (!u) return
    if (!u.active && S.users.filter((x) => x.active && x.role !== "owner").length >= LIMITS.staff) return toast.error("Plan limit of 15 active staff reached")
    update(u, { active: !u.active })
    log(u.active ? "Staff activated" : "Staff deactivated", u.name, { storeId: u.storeId })
    commit()
    close()
  }
  const save = async () => {
    const n = f.name.trim(), ph = f.phone.trim(), email = cleanEmail(f.email)
    const pin = approver ? f.pin.trim() : ""
    if (!n) return toast.error("Enter the name")
    if (!emailOK(email)) return toast.error("Enter a valid email address")
    if (f.password ? f.password.length < MIN_PASSWORD : !signsIn) return toast.error(`Set a password of at least ${MIN_PASSWORD} characters`)
    if (approver && (!u?.pin || pin) && !/^\d{4}$/.test(pin)) return toast.error("The approval PIN must be 4 digits")
    if (pin && S.users.some((x) => x.pin === pin && x !== u)) return toast.error("That PIN is already used by someone else")
    if (!u && staffCount() >= LIMITS.staff) return toast.error(`Plan limit of ${LIMITS.staff} staff accounts reached`)
    const id = u?.id ?? uid()
    setBusy(true)
    try {
      await saveAccount(id, email, f.password)
    } catch (x) {
      setBusy(false)
      if (!(x instanceof AuthError)) console.error(x)
      return toast.error(x instanceof AuthError ? x.message : "Could not save the account")
    }
    if (!u) {
      const nu: User = { id, name: n, email, phone: ph, role: f.role, storeId: f.storeId, pin, active: true }
      S.users.push(nu)
      log("Staff added", `${n} · ${ROLES[nu.role]} · ${storeById(nu.storeId)?.name || ""}`, { storeId: nu.storeId })
    } else {
      const was = `${ROLES[u.role]} at ${storeById(u.storeId)?.name || "all stores"}`
      update(u, { name: n, email, phone: ph, ...(pin || !approver ? { pin } : {}), ...(owner ? {} : { role: f.role, storeId: f.storeId }) })
      const nowS = `${ROLES[u.role]} at ${storeById(u.storeId)?.name || "all stores"}`
      log("Staff edited", `${n}${was !== nowS ? ": " + was + " → " + nowS : ""}${pin ? " · PIN changed" : ""}${f.password ? " · password changed" : ""}`, { storeId: u.storeId })
    }
    commit()
    close()
    toast("Saved")
  }
  return (
    <Modal
      title={isNew ? "Add staff member" : u.name}
      close={close}
      footer={
        <>
          {!isNew && !owner && (
            <Button variant={u.active ? "destructive" : "outline"} className="sm:mr-auto" onClick={toggle}>
              {u.active ? "Deactivate" : "Activate"}
            </Button>
          )}
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} disabled={busy} data-ok>Save</Button>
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
            <FieldLabel htmlFor="sp">Phone number</FieldLabel>
            <Input id="sp" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="se">Email</FieldLabel>
            <Input id="se" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="spw">{signsIn ? "New password (leave empty to keep)" : "Password"}</FieldLabel>
            <Input id="spw" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </Field>
        </div>
        {!owner && <FieldDescription>They sign in with this email and password. Share the password with them yourself: no email is sent.</FieldDescription>}
        {!owner && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="sr">Role</FieldLabel>
              <SimpleSelect id="sr" className="w-full" value={f.role} onChange={(v) => setF({ ...f, role: v as Role })} options={(Object.entries(ROLES) as [string, string][]).filter(([k]) => k !== "owner")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="ss">Store</FieldLabel>
              <SimpleSelect id="ss" className="w-full" value={f.storeId} onChange={(storeId) => setF({ ...f, storeId })} options={S.stores.map((s) => [s.id, s.name])} />
            </Field>
          </div>
        )}
        {approver && (
          <Field>
            <FieldLabel htmlFor="spin">{u?.pin ? "New approval PIN (leave empty to keep)" : "4-digit approval PIN"}</FieldLabel>
            <Input id="spin" type="password" inputMode="numeric" maxLength={4} autoComplete="new-password" value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value })} />
            <FieldDescription>Typed at the till to approve discounts, refunds and stock counts.</FieldDescription>
          </Field>
        )}
      </FieldGroup>
    </Modal>
  )
}
export const staffForm = (u: User | null) => openModal((close) => <StaffForm u={u} close={close} />)

export function Staff() {
  useStore()
  const me = db.me!
  const list = db.S.users.slice().sort((a, b) => (a.role === "owner" ? -1 : 0) - (b.role === "owner" ? -1 : 0) || a.name.localeCompare(b.name))
  const full = staffCount() >= LIMITS.staff
  return (
    <>
      <PageHeader
        title="Staff accounts"
        description={`${staffCount()} of ${LIMITS.staff} staff accounts used`}
        actions={
          <Button onClick={() => staffForm(null)} disabled={full} title={full ? "Plan limit reached" : undefined} data-act="newStaff">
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
              <TableHead>Role</TableHead>
              <TableHead>Store</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((u) => (
              <TableRow key={u.id} className="cursor-pointer" tabIndex={0} data-u={u.id} onClick={() => staffForm(u)} onKeyDown={onEnter(() => staffForm(u))}>
                <TableCell>
                  <b>{u.name}</b> {u.id === me.id && <span className="text-xs text-muted-foreground">(you)</span>}
                </TableCell>
                <TableCell>{ROLES[u.role]}</TableCell>
                <TableCell>{u.role === "owner" ? "All stores" : storeById(u.storeId)?.name || "—"}</TableCell>
                <TableCell>{u.email || <Badge variant="warning">No sign-in</Badge>}</TableCell>
                <TableCell>{u.phone || ""}</TableCell>
                <TableCell>{u.lastLogin ? fmtT(u.lastLogin) : "Never"}</TableCell>
                <TableCell>{u.active ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Deactivated</Badge>}</TableCell>
              </TableRow>
            ))}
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
            <TableRow><TableCell className="font-medium">Owner</TableCell><TableCell>Every store: sales, stock, money, reports, staff and settings.</TableCell></TableRow>
            <TableRow><TableCell className="font-medium">Manager</TableCell><TableCell>Their store: checkout, sales, products, stock, expenses, customers, reports and activity. Approves discounts, refunds and stock counts.</TableCell></TableRow>
            <TableRow><TableCell className="font-medium">Cashier</TableCell><TableCell>Checkout, their own sales and customer details. Discounts and refunds need approval.</TableCell></TableRow>
            <TableRow><TableCell className="font-medium">Stock Officer</TableCell><TableCell>Products list, receiving stock, stock counts and damaged, missing or expired stock.</TableCell></TableRow>
          </TableBody>
        </Table>
      </Section>
    </>
  )
}
