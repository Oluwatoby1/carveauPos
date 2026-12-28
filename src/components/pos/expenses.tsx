"use client"
import * as React from "react"
import { PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { Bar, EmptyNote, PageHeader, Section, SimpleSelect, StatCard, onEnter } from "@/components/shared/common"
import { Modal, openModal } from "@/components/shared/dialogs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EXP_CATS } from "@/lib/constants"
import { N, fmtDay, fmtT, now, num, readImg, safeImg, sum, todayKey, uid } from "@/lib/format"
import { commit, db, log, uname, update, useStore } from "@/lib/store"
import type { Expense } from "@/lib/types"
import { expenseMonth } from "@/lib/ui-state"

const monthName = (m: string) => new Date(m + "-15").toLocaleDateString("en-NG", { month: "long", year: "numeric" })

function ExpenseForm({ x, close }: { x: Expense | null; close: () => void }) {
  const isNew = !x
  const [f, setF] = React.useState({ amount: x ? String(x.amount) : "", date: x?.date || todayKey(), category: x?.category || EXP_CATS[0], description: x?.description || "" })
  const [img, setImg] = React.useState<string | null>(x?.image || null)
  const catList = [...new Set([...EXP_CATS, ...db.S.expenses.filter((e) => e.storeId === db.curStore).map((e) => e.category)])]
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setImg(await readImg(file))
    } catch {
      toast.error("Could not read that image")
    }
  }
  const save = () => {
    const a = num(f.amount), d = f.date, c = f.category, ds = f.description.trim()
    if (a <= 0) return toast.error("Enter the amount")
    if (!d) return toast.error("Choose the date")
    if (!ds) return toast.error("Add a short description")
    if (!x) {
      db.S.expenses.push({ id: uid(), storeId: db.curStore, date: d, at: now(), amount: a, category: c, description: ds, userId: db.me!.id, image: img, history: [] })
      log("Expense recorded", `${N(a)} · ${c} · ${ds}`)
    } else {
      const ch: string[] = []
      if (x.amount !== a) ch.push(`amount ${N(x.amount)} → ${N(a)}`)
      if (x.date !== d) ch.push(`date ${x.date} → ${d}`)
      if (x.category !== c) ch.push(`category ${x.category} → ${c}`)
      if (x.description !== ds) ch.push("description")
      if (x.image !== img) ch.push("receipt image")
      if (!ch.length) return close()
      const history = [...(x.history || []), { at: now(), by: db.me!.id, change: ch.join(", ") }]
      update(x, { amount: a, date: d, category: c, description: ds, image: img, history })
      log("Expense edited", `${ds}: ${ch.join(", ")}`)
    }
    commit()
    close()
    toast("Saved")
  }
  const src = safeImg(img)
  return (
    <Modal
      title={isNew ? "Record expense" : "Expense"}
      close={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} data-ok>{isNew ? "Save expense" : "Save changes"}</Button>
        </>
      }
    >
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="ea">Amount (₦)</FieldLabel>
            <Input id="ea" autoFocus type="number" min={0} step="any" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ed">Date</FieldLabel>
            <Input id="ed" type="date" max={todayKey()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="ec">Category</FieldLabel>
          <SimpleSelect id="ec" className="w-full" value={f.category} onChange={(category) => setF({ ...f, category })} options={catList.map((c) => [c, c])} />
        </Field>
        <Field>
          <FieldLabel htmlFor="eds">Description</FieldLabel>
          <Input id="eds" placeholder="What was it for?" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field>
          <FieldLabel htmlFor="ei">Receipt or photo (optional)</FieldLabel>
          <Input id="ei" type="file" accept="image/*" onChange={onFile} />
          {src && <img src={src} alt="Expense receipt" className="max-h-64 max-w-full rounded-lg" />}
        </Field>
        {x && (
          <FieldDescription>
            Recorded by {uname(x.userId)} on {fmtT(x.at)}
            {x.history?.length ? ` · edited ${x.history.length} time(s): ` + x.history.map((h) => `${uname(h.by)} ${fmtT(h.at)} (${h.change})`).join("; ") : ""}
          </FieldDescription>
        )}
      </FieldGroup>
    </Modal>
  )
}
const expForm = (x: Expense | null) => openModal((close) => <ExpenseForm x={x} close={close} />)

export function Expenses() {
  useStore()
  const [month, setMonth] = expenseMonth.use()
  const mine = db.S.expenses.filter((e) => e.storeId === db.curStore)
  const list = mine.filter((e) => e.date.startsWith(month)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.at < b.at ? 1 : -1))
  const today = sum(mine.filter((e) => e.date === todayKey()), "amount")
  const byCat: Record<string, number> = {}
  for (const e of list) byCat[e.category] = (byCat[e.category] || 0) + e.amount
  const byDay: Record<string, number> = {}
  for (const e of list) byDay[e.date] = (byDay[e.date] || 0) + e.amount
  const mt = sum(list, "amount")
  const months = [...new Set([todayKey().slice(0, 7), ...mine.map((e) => e.date.slice(0, 7))])].sort().reverse()
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1])

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Money spent running the store"
        actions={
          <Button onClick={() => expForm(null)} data-act="newExp">
            <PlusIcon data-icon="inline-start" />
            Record expense
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Today" value={N(today)} />
        <StatCard label={monthName(month)} value={N(mt)} sub={`${list.length} expenses`} />
        <StatCard label="Biggest category" value={cats.length ? cats[0][0] : "—"} sub={cats.length ? N(cats[0][1]) : ""} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title="Expenses" action={<SimpleSelect label="Month" value={month} onChange={setMonth} options={months.map((m) => [m, monthName(m)])} />}>
          {list.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((e) => (
                  <TableRow key={e.id} className="cursor-pointer" tabIndex={0} data-exp={e.id} onClick={() => expForm(e)} onKeyDown={onEnter(() => expForm(e))}>
                    <TableCell>{fmtDay(e.date)}</TableCell>
                    <TableCell>{e.category}</TableCell>
                    <TableCell className="whitespace-normal">
                      {e.description} {e.image && <Badge variant="secondary">Receipt</Badge>} {e.history && e.history.length > 0 && <Badge variant="warning">Edited</Badge>}
                    </TableCell>
                    <TableCell>{uname(e.userId)}</TableCell>
                    <TableCell className="text-right tabular">{N(e.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyNote>No expenses this month.</EmptyNote>
          )}
        </Section>
        <Section title="By category">
          {cats.length ? (
            <div className="flex flex-col gap-3">
              {cats.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[minmax(0,1fr)_90px] items-end gap-3 text-sm">
                  <div className="flex flex-col gap-1">
                    <span>{k}</span>
                    <Bar value={v} max={mt} />
                  </div>
                  <span className="text-right tabular">{N(v)}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyNote>—</EmptyNote>
          )}
          <h3 className="mt-2 font-medium">Daily totals</h3>
          <Table>
            <TableBody>
              {Object.entries(byDay)
                .sort((a, b) => (a[0] < b[0] ? 1 : -1))
                .map(([d, v]) => (
                  <TableRow key={d}>
                    <TableCell>{fmtDay(d)}</TableCell>
                    <TableCell className="text-right tabular">{N(v)}</TableCell>
                  </TableRow>
                ))}
              {!Object.keys(byDay).length && (
                <TableRow>
                  <TableCell className="text-muted-foreground">—</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Section>
      </div>
    </>
  )
}
