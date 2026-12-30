"use client"
import * as React from "react"
import { useRouter } from "next/navigation"
import { PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/shared/common"
import { Modal, ask, openModal } from "@/components/shared/dialogs"
import { openStore } from "@/components/shared/open-store"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { LIMITS } from "@/lib/constants"
import { addStore, closeStore, commit, db, log, openStores, reopenStore, stockState, useStore } from "@/lib/store"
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
      commit()
    } else {
      if (!addStore(d)) return toast.error(`Plan limit of ${LIMITS.stores} stores reached`)
    }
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

async function closeOrReopen(s: Store) {
  const wasClosed = !!s.closedAt
  let problem: string
  if (s.closedAt) problem = reopenStore(s.id)
  else {
    const staff = db.S.users.filter((u) => u.storeId === s.id && u.active).length
    const reason = await ask({
      title: `Close ${s.name}?`,
      text: `It stops selling, and its ${staff} staff can no longer sign in. Its records are kept, and you can reopen it at any time.`,
      label: "Reason", required: true, ok: "Close store", danger: true,
    })
    if (reason == null) return
    problem = closeStore(s.id, reason)
  }
  if (problem) toast.error(problem)
  else toast(wasClosed ? `${s.name} is open again` : `${s.name} is closed`)
}

function storeSummary(id: string) {
  const all = db.S.products.filter((p) => p.storeId === id && !p.archived)
  return { np: all.length, alerts: all.filter((p) => stockState(p) !== "ok").length }
}

export function Stores() {
  useStore()
  const router = useRouter()
  const S = db.S
  const full = openStores().length >= LIMITS.stores
  return (
    <>
      <PageHeader
        title="Stores"
        description={`${openStores().length} of ${LIMITS.stores} open stores used. Each store keeps its own products, stock, sales, expenses, staff and reports.`}
        actions={
          <Button onClick={() => storeForm(null)} disabled={full} title={full ? "Plan limit reached" : undefined} data-act="newStore">
            <PlusIcon data-icon="inline-start" />
            Add store
          </Button>
        }
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[...S.stores].sort((a, b) => Number(!!a.closedAt) - Number(!!b.closedAt)).map((s) => {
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
                {(open || s.closedAt) && (
                  <CardAction className="flex gap-1">
                    {s.closedAt && <Badge variant="secondary">Closed</Badge>}
                    {open && <Badge variant="success">You are here</Badge>}
                  </CardAction>
                )}
              </CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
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
                    onClick={async () => {
                      if (await openStore(s.id)) router.push("/dashboard")
                    }}
                  >
                    {s.closedAt ? "View records" : "Open this store"}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => storeForm(s)}>
                  Edit
                </Button>
                <Button size="sm" variant={s.closedAt ? "outline" : "destructive"} className="ml-auto" onClick={() => closeOrReopen(s)} data-close={s.id}>
                  {s.closedAt ? "Reopen" : "Close store"}
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </>
  )
}
