import * as React from "react"
import { PlusIcon } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/common"
import { Modal, openModal } from "@/components/dialogs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { LIMITS } from "@/lib/constants"
import { N, now, range, uid } from "@/lib/format"
import { go } from "@/lib/router"
import { commit, db, log, metrics, products, stockState, switchStore } from "@/lib/store"
import type { Store } from "@/lib/types"

function StoreForm({ s, close }: { s: Store | null; close: () => void }) {
  const [f, setF] = React.useState({ name: s?.name || "", address: s?.address || "", phone: s?.phone || "" })
  const save = () => {
    const n = f.name.trim()
    if (!n) return toast.error("Enter the store name")
    const d = { name: n, address: f.address.trim(), phone: f.phone.trim() }
    if (s) {
      Object.assign(s, d)
      log("Store edited", n, { storeId: s.id })
    } else {
      if (db.S.stores.length >= LIMITS.stores) return toast.error("Plan limit of 5 stores reached")
      const ns: Store = { id: uid(), createdAt: now(), ...d }
      db.S.stores.push(ns)
      db.S.seq[ns.id] = 0
      log("Store added", n, { storeId: ns.id })
    }
    commit()
    close()
    toast("Saved")
  }
  return (
    <Modal
      title={s ? "Edit store" : "Add store"}
      close={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} data-ok>Save</Button>
        </>
      }
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="stn">Store name</FieldLabel>
          <Input id="stn" autoFocus placeholder="e.g. Surulere branch" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field>
          <FieldLabel htmlFor="sta">Address</FieldLabel>
          <Input id="sta" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Field>
        <Field>
          <FieldLabel htmlFor="stp">Phone on receipts</FieldLabel>
          <Input id="stp" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        {!s && <FieldDescription>The new store starts empty. Add its products and staff after creating it.</FieldDescription>}
      </FieldGroup>
    </Modal>
  )
}
const storeForm = (s: Store | null) => openModal((close) => <StoreForm s={s} close={close} />)

/** today's numbers for any store, computed against that store */
function storeSummary(id: string) {
  const cur = db.curStore
  db.curStore = id
  try {
    const all = products()
    return { sales: metrics(range("today")).sales, np: all.length, alerts: all.filter((p) => stockState(p) !== "ok").length }
  } finally {
    db.curStore = cur
  }
}

export function Stores() {
  const S = db.S
  const full = S.stores.length >= LIMITS.stores
  return (
    <>
      <PageHeader
        title="Stores"
        description={`${S.stores.length} of ${LIMITS.stores} store locations used. Each store keeps its own products, stock, sales, expenses, staff and reports.`}
        actions={
          <Button onClick={() => storeForm(null)} disabled={full} title={full ? "Plan limit reached" : undefined} data-act="newStore">
            <PlusIcon data-icon="inline-start" />
            Add store
          </Button>
        }
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {S.stores.map((s) => {
          const t = storeSummary(s.id)
          const open = s.id === db.curStore
          return (
            <Card key={s.id}>
              <CardHeader>
                <CardTitle>{s.name}</CardTitle>
                <CardDescription>
                  {s.address || "No address"}
                  {s.phone ? " · " + s.phone : ""}
                </CardDescription>
                {open && (
                  <CardAction>
                    <Badge variant="success">Open now</Badge>
                  </CardAction>
                )}
              </CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
                    <TableRow><TableCell>Sales today</TableCell><TableCell className="text-right tabular">{N(t.sales)}</TableCell></TableRow>
                    <TableRow><TableCell>Products</TableCell><TableCell className="text-right tabular">{t.np}</TableCell></TableRow>
                    <TableRow><TableCell>Stock alerts</TableCell><TableCell className="text-right tabular">{t.alerts}</TableCell></TableRow>
                    <TableRow><TableCell>Staff</TableCell><TableCell className="text-right tabular">{S.users.filter((u) => u.storeId === s.id && u.active).length}</TableCell></TableRow>
                  </TableBody>
                </Table>
              </CardContent>
              <CardFooter className="gap-2">
                {!open && (
                  <Button
                    size="sm"
                    onClick={() => {
                      switchStore(s.id)
                      go("dashboard")
                    }}
                  >
                    Open this store
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => storeForm(s)}>
                  Edit
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </>
  )
}
