"use client"
import * as React from "react"
import { toast } from "sonner"
import { EmptyNote, SimpleSelect, StatCard } from "@/components/shared/common"
import { Modal, openModal } from "@/components/shared/dialogs"
import { showReceipt } from "@/components/pos/receipt-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { METHODS } from "@/lib/constants"
import { N, fmtD, fmtDay, fmtT, now, num, phoneOK, recNo, round2, uid, waPhone } from "@/lib/format"
import { commit, creditReady, custLedger, customers, db, hasCredit, log, uname, update, useStore } from "@/lib/store"
import type { Customer, Method } from "@/lib/types"

function CustomerForm({ c, credit, close, done }: { c: Customer | null; credit: boolean; close: () => void; done?: (c: Customer) => void }) {
  const need = credit || (!!c && hasCredit(c.id))
  const [f, setF] = React.useState({ name: c?.name || "", phone: c?.phone || "", address: c?.address || "", note: c?.note || "" })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const save = () => {
    const n = f.name.trim(), p = f.phone.trim(), ad = f.address.trim(), nt = f.note.trim()
    if (!n) return toast.error("Enter the customer name")
    if (need && n.split(/\s+/).length < 2) return toast.error("Enter the customer's full name (first and last name) for credit")
    if (need && !p) return toast.error("A phone number is required for credit customers")
    if (p && !phoneOK(p)) return toast.error("Enter a valid Nigerian phone number, e.g. 0803 123 4567")
    if (p && customers().some((x) => x.phone && x.phone.replace(/\D/g, "") === p.replace(/\D/g, "") && x !== c))
      return toast.error("A customer with this phone number already exists")
    let rec = c
    if (c) {
      update(c, { name: n, phone: p, address: ad, note: nt })
      log("Customer edited", n)
    } else {
      rec = { id: uid(), storeId: db.curStore, name: n, phone: p, address: ad, note: nt, createdAt: now() }
      db.S.customers.push(rec)
      log("Customer added", n + (p ? " · " + p : "") + (need ? " · credit" : ""))
    }
    commit()
    close()
    if (need && !ad) toast("Saved. Add an address when you can.")
    done?.(rec!)
  }
  return (
    <Modal
      title={c ? (need && !creditReady(c) ? "Complete customer details" : "Edit customer") : need ? "New credit customer" : "New customer"}
      close={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} data-ok>Save</Button>
        </>
      }
    >
      {need && (
        <Alert variant="warning">
          <AlertDescription>
            This customer buys on credit. Their full name and a working phone number are required, so you can send reminders and follow up. An address is strongly recommended.
          </AlertDescription>
        </Alert>
      )}
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="cn">Full name{need ? " (required)" : ""}</FieldLabel>
          <Input id="cn" autoFocus autoComplete="off" value={f.name} onChange={set("name")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="cp">Phone number{need ? " (required)" : " (optional)"}</FieldLabel>
          <Input id="cp" type="tel" inputMode="tel" placeholder="0803 123 4567" value={f.phone} onChange={set("phone")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="ca">Address or landmark{need ? " (recommended)" : " (optional)"}</FieldLabel>
          <Input id="ca" placeholder="e.g. 5 Oba Akran Road, near the filling station" value={f.address} onChange={set("address")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="cnote">Note (optional)</FieldLabel>
          <Input id="cnote" placeholder="e.g. Shop owner at Computer Village, pays on Fridays" value={f.note} onChange={set("note")} />
        </Field>
      </FieldGroup>
    </Modal>
  )
}

export function custForm(c: Customer | null, done?: (c: Customer) => void, credit = false) {
  openModal((close) => <CustomerForm c={c} credit={credit} close={close} done={done} />)
}

function CustomerView({ id, close }: { id: string; close: () => void }) {
  useStore()
  const c = db.S.customers.find((x) => x.id === id)!
  const l = custLedger(id)
  const [amt, setAmt] = React.useState("")
  const [meth, setMeth] = React.useState<Method>("cash")
  const buys = db.S.sales.filter((s) => s.customerId === id && s.status !== "held").sort((a, b) => (a.at < b.at ? 1 : -1))
  const reps = db.S.repayments.filter((r) => r.customerId === id).sort((a, b) => (a.at < b.at ? 1 : -1))
  const record = () => {
    const a = round2(num(amt))
    if (a <= 0) return toast.error("Enter the amount repaid")
    if (a > l.balance + 0.001) return toast.error(`That is more than the ${N(l.balance)} owed`)
    db.S.repayments.push({ id: uid(), storeId: db.curStore, customerId: id, amount: a, method: meth, at: now(), userId: db.me!.id })
    log("Credit repayment", `${c.name} paid ${N(a)} by ${METHODS[meth]} · balance ${N(l.balance - a)}`)
    commit()
    setAmt("")
    toast("Repayment recorded")
  }
  const reminder = `Hello ${c.name}, this is a friendly reminder from ${db.S.business.name} that your balance of ${N(l.balance)} is ${l.overdue ? "now overdue" : "due on " + (l.nextDue ? fmtDay(l.nextDue) : "")}. Thank you.`
  return (
    <Modal
      wide
      title={c.name}
      description={[c.phone || "No phone number", c.address, c.note].filter(Boolean).join(" · ")}
      close={close}
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => {
              close()
              custForm(c, () => custView(id), hasCredit(id))
            }}
          >
            Edit details
          </Button>
          {c.phone && l.balance > 0 && (
            <Button asChild>
              <a target="_blank" rel="noopener" href={`https://wa.me/${waPhone(c.phone)}?text=${encodeURIComponent(reminder)}`}>
                Send reminder on WhatsApp
              </a>
            </Button>
          )}
        </>
      }
    >
      {hasCredit(id) && !creditReady(c) ? (
        <Alert variant="destructive">
          <AlertDescription>This credit customer is missing a valid phone number or full name. Use "Edit details" to complete them.</AlertDescription>
        </Alert>
      ) : hasCredit(id) && !c.address ? (
        <Alert variant="warning">
          <AlertDescription>No address saved for this credit customer. Adding one is recommended.</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Owes now"
          value={N(l.balance)}
          hero={l.balance > 0}
          sub={l.overdue && l.nextDue ? <span className="text-destructive">Overdue since {fmtDay(l.nextDue)}</span> : l.nextDue ? "Next due " + fmtDay(l.nextDue) : ""}
        />
        <StatCard label="Bought on credit" value={N(l.owedTotal)} />
        <StatCard label="Repaid" value={N(l.paid)} />
      </div>
      {l.balance > 0 && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Record repayment</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Input
              id="ra"
              className="min-w-40 flex-1"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              placeholder={`Amount (max ${N(l.balance)})`}
              aria-label="Repayment amount"
              value={amt}
              onChange={(e) => setAmt(e.target.value)}
            />
            <SimpleSelect label="Paid by" value={meth} onChange={(v) => setMeth(v as Method)} options={(Object.entries(METHODS) as [Method, string][]).filter(([k]) => k !== "credit")} />
            <Button variant="outline" onClick={() => setAmt(String(l.balance))}>Full balance</Button>
            <Button onClick={record} data-rep>Record</Button>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Purchases</h3>
          {buys.length ? (
            <Table>
              <TableBody>
                {buys.map((s) => (
                  <TableRow key={s.id} className="cursor-pointer" onClick={() => showReceipt(s)}>
                    <TableCell>
                      {fmtD(s.at)}
                      <div className="text-xs text-muted-foreground">{recNo(s.no)}</div>
                    </TableCell>
                    <TableCell>
                      {METHODS[s.method]} {s.status === "refunded" && <Badge variant="destructive">Refunded</Badge>}
                      {s.method === "credit" && s.due && <div className="text-xs text-muted-foreground">Due {fmtDay(s.due)}</div>}
                    </TableCell>
                    <TableCell className="text-right tabular">{N(s.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyNote>No purchases yet.</EmptyNote>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Repayments</h3>
          {reps.length ? (
            <Table>
              <TableBody>
                {reps.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      {fmtT(r.at)}
                      <div className="text-xs text-muted-foreground">{uname(r.userId)}</div>
                    </TableCell>
                    <TableCell>{METHODS[r.method]}</TableCell>
                    <TableCell className="text-right tabular">{N(r.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyNote>No repayments yet.</EmptyNote>
          )}
        </div>
      </div>
    </Modal>
  )
}

export function custView(id: string) {
  openModal((close) => <CustomerView id={id} close={close} />)
}
