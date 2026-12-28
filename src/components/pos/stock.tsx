"use client"
import * as React from "react"
import { toast } from "sonner"
import { Delta, EmptyNote, FilterBar, PageHeader, Section, SimpleSelect, StockBadge } from "@/components/shared/common"
import { approve, ask } from "@/components/shared/dialogs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { LOSS, MOVE } from "@/lib/constants"
import { N, fmtT, now, num, recNo, sum, uid } from "@/lib/format"
import { can, catName, commit, db, log, prod, products, stockState, uname, useStore } from "@/lib/store"
import type { LossType, MoveType, Product } from "@/lib/types"
import { countDraft, stockUI } from "@/lib/ui-state"

const byName = (a: Product, b: Product) => a.name.localeCompare(b.name)
const productOptions = () => products().sort(byName).map((p) => [p.id, `${p.name} (${p.qty} ${p.unit})`] as [string, string])

function ReceiveForm() {
  const [ui, setUI] = stockUI.use()
  const [pid, setPid] = React.useState(() => stockUI.get().pre || "")
  const [qty, setQty] = React.useState("")
  const [cost, setCost] = React.useState("")
  const [note, setNote] = React.useState("")
  const qtyRef = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    if (ui.pre) {
      setUI((x) => ({ ...x, pre: null }))
      qtyRef.current?.focus()
    }
  }, [ui.pre, setUI])
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const p = prod(pid)
    const q = Math.floor(num(qty))
    if (!p) return toast.error("Choose a product")
    if (q <= 0) return toast.error("Enter the quantity received")
    p.qty += q
    let n = note.trim()
    if (cost !== "" && num(cost) !== p.cost) {
      n = (n ? n + " · " : "") + `cost ${N(p.cost)} → ${N(num(cost))}`
      p.cost = num(cost)
    }
    db.S.moves.push({ id: uid(), storeId: db.curStore, pid: p.id, at: now(), userId: db.me!.id, type: "received", qty: q, after: p.qty, note: n })
    log("Stock received", `${q} ${p.unit} ${p.name} (now ${p.qty})`, n ? { reason: n } : {})
    commit()
    setPid("")
    setQty("")
    setCost("")
    setNote("")
    toast(`${p.name}: now ${p.qty} in stock`)
  }
  return (
    <Section title="Record new stock received" className="max-w-2xl">
      <form id="rf" onSubmit={submit}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="rp">Product</FieldLabel>
            <SimpleSelect id="rp" className="w-full" value={pid} onChange={setPid} placeholder="Choose a product" options={productOptions()} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="rq">Quantity received</FieldLabel>
              <Input id="rq" ref={qtyRef} type="number" min={1} step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="rc">New cost price (optional)</FieldLabel>
              <Input id="rc" type="number" min={0} step="any" inputMode="decimal" placeholder="Keep current" value={cost} onChange={(e) => setCost(e.target.value)} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="rn">Supplier or note (optional)</FieldLabel>
            <Input id="rn" placeholder="e.g. Delivered by Dangote distributor, invoice 4471" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div>
            <Button type="submit">Add to stock</Button>
          </div>
        </FieldGroup>
      </form>
    </Section>
  )
}

function LossForm() {
  const [pid, setPid] = React.useState("")
  const [type, setType] = React.useState<LossType>("damaged")
  const [qty, setQty] = React.useState("")
  const [reason, setReason] = React.useState("")
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const p = prod(pid)
    const q = Math.floor(num(qty))
    const r = reason.trim()
    if (!p) return toast.error("Choose a product")
    if (q <= 0) return toast.error("Enter the quantity")
    if (!r) return toast.error("Enter a reason")
    if (q > p.qty) return toast.error(`Only ${p.qty} recorded in stock. Do a stock count if the number is wrong.`)
    p.qty -= q
    db.S.moves.push({ id: uid(), storeId: db.curStore, pid: p.id, at: now(), userId: db.me!.id, type, qty: -q, after: p.qty, note: r })
    log("Stock " + LOSS[type].toLowerCase(), `${q} ${p.unit} ${p.name} (now ${p.qty})`, { reason: r })
    commit()
    setPid("")
    setQty("")
    setReason("")
    toast("Recorded")
  }
  return (
    <Section title="Record damaged, missing or expired stock" className="max-w-2xl">
      <form id="lf" onSubmit={submit}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="lp">Product</FieldLabel>
            <SimpleSelect id="lp" className="w-full" value={pid} onChange={setPid} placeholder="Choose a product" options={productOptions()} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="lt">What happened</FieldLabel>
              <SimpleSelect id="lt" className="w-full" value={type} onChange={(v) => setType(v as LossType)} options={Object.entries(LOSS) as [string, string][]} />
            </Field>
            <Field>
              <FieldLabel htmlFor="lq">Quantity</FieldLabel>
              <Input id="lq" type="number" min={1} step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="lr">Reason</FieldLabel>
            <Input id="lr" placeholder="e.g. Cartons got wet in the store room" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div>
            <Button type="submit">Remove from stock</Button>
          </div>
        </FieldGroup>
      </form>
    </Section>
  )
}

const counted = (vals: Record<string, string>, p: Product) => vals[p.id] !== undefined && vals[p.id] !== ""
const diffsOf = (vals: Record<string, string>) => products().filter((p) => counted(vals, p) && Math.floor(num(vals[p.id])) !== p.qty)

async function applyCount() {
  const draft = countDraft.get()
  if (!draft) return
  const diffs = diffsOf(draft.vals)
  if (!diffs.length) return
  const short = sum(diffs, (p) => Math.min(0, Math.floor(num(draft.vals[p.id])) - p.qty))
  const r = await ask({
    title: "Apply stock count?",
    text: `${diffs.length} product(s) will be set to the counted quantity${short ? `; ${-short} unit(s) are missing compared with the system` : ""}.`,
    label: "Note (optional)",
    ok: "Apply count",
  })
  if (r == null) return
  let ap = db.me
  if (db.S.settings.approve.count && !can("approve")) {
    ap = await approve("Changing stock to match the count")
    if (!ap) return
  }
  for (const p of diffs) {
    const c = Math.max(0, Math.floor(num(draft.vals[p.id])))
    const d = c - p.qty
    p.qty = c
    db.S.moves.push({ id: uid(), storeId: db.curStore, pid: p.id, at: now(), userId: db.me!.id, type: "count", qty: d, after: c, note: r, approvedBy: ap!.id })
  }
  log("Stock count applied", `${diffs.length} products adjusted: ${diffs.map((p) => p.name).slice(0, 4).join(", ")}${diffs.length > 4 ? "…" : ""}`, { reason: r, approvedBy: ap!.id })
  countDraft.set(null)
  commit()
  toast("Stock updated to match the count")
}

function CountDiff({ v, p }: { v?: string; p: Product }) {
  if (v === undefined || v === "") return null
  const d = Math.floor(num(v)) - p.qty
  if (d === 0) return <Badge variant="secondary">Matches</Badge>
  return <Badge variant={d < 0 ? "destructive" : "warning"}>{(d > 0 ? "+" : "") + d}</Badge>
}

function StockCount() {
  const [draftRaw, setDraft] = countDraft.use()
  const draft = draftRaw && draftRaw.storeId === db.curStore ? draftRaw : { storeId: db.curStore, vals: {} }
  const list = products().sort((a, b) => catName(a.categoryId).localeCompare(catName(b.categoryId)) || a.name.localeCompare(b.name))
  const n = diffsOf(draft.vals).length
  return (
    <Section
      title="Stock count"
      description={`Count what is on the shelf and type it in. Leave a box empty to skip that product.${db.S.settings.approve.count && !can("approve") ? " Applying the count needs manager approval." : ""}`}
      action={
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDraft(null)}>Clear</Button>
          <Button onClick={applyCount} disabled={!n} id="capply">
            Apply {n} difference{n === 1 ? "" : "s"}
          </Button>
        </div>
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Product</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">System qty</TableHead>
            <TableHead className="text-right">Counted</TableHead>
            <TableHead className="text-right">Difference</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="font-medium">{p.name}</TableCell>
              <TableCell>{catName(p.categoryId)}</TableCell>
              <TableCell className="text-right tabular">
                {p.qty} {p.unit}
              </TableCell>
              <TableCell className="text-right">
                <Input
                  data-cnt={p.id}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  className="ml-auto w-24 text-right"
                  aria-label={`Counted quantity of ${p.name}`}
                  value={draft.vals[p.id] ?? ""}
                  onChange={(e) => setDraft({ storeId: db.curStore, vals: { ...draft.vals, [p.id]: e.target.value } })}
                />
              </TableCell>
              <TableCell className="text-right">
                <CountDiff v={draft.vals[p.id]} p={p} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  )
}

function History() {
  const [ui, setUI] = stockUI.use()
  let mv = db.S.moves.filter((x) => x.storeId === db.curStore)
  if (ui.moveP) mv = mv.filter((x) => x.pid === ui.moveP)
  if (ui.moveT) mv = mv.filter((x) => x.type === ui.moveT)
  mv = mv.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 300)
  return (
    <Section>
      <FilterBar>
        <SimpleSelect label="Product" value={ui.moveP} onChange={(v) => setUI({ ...ui, moveP: v })} options={[["", "All products"], ...db.S.products.filter((p) => p.storeId === db.curStore).sort(byName).map((p) => [p.id, p.name] as [string, string])]} />
        <SimpleSelect label="Movement type" value={ui.moveT} onChange={(v) => setUI({ ...ui, moveT: v as MoveType | "" })} options={[["", "All movements"], ...(Object.entries(MOVE) as [string, string][])]} />
      </FilterBar>
      {mv.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Movement</TableHead>
              <TableHead className="text-right">Change</TableHead>
              <TableHead className="text-right">After</TableHead>
              <TableHead>By</TableHead>
              <TableHead>Note</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mv.map((x) => (
              <TableRow key={x.id}>
                <TableCell>{fmtT(x.at)}</TableCell>
                <TableCell>{prod(x.pid)?.name || "?"}</TableCell>
                <TableCell>{MOVE[x.type] || x.type}</TableCell>
                <TableCell className="text-right">
                  <Delta n={x.qty} />
                </TableCell>
                <TableCell className="text-right tabular">{x.after ?? ""}</TableCell>
                <TableCell>
                  {uname(x.userId)}
                  {x.approvedBy && x.approvedBy !== x.userId && <div className="text-xs text-muted-foreground">Approved: {uname(x.approvedBy)}</div>}
                </TableCell>
                <TableCell className="max-w-64 whitespace-normal">
                  {x.ref ? "Receipt " + recNo(x.ref) : ""}
                  {x.note || ""}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyNote>No stock movements yet.</EmptyNote>
      )}
    </Section>
  )
}

function Alerts({ alerts }: { alerts: Product[] }) {
  return (
    <Section>
      {alerts.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">In stock</TableHead>
              <TableHead className="text-right">Low at</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {alerts.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell className="text-right tabular">
                  {p.qty} {p.unit}
                </TableCell>
                <TableCell className="text-right tabular">{p.low}</TableCell>
                <TableCell>
                  <StockBadge p={p} />
                </TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="outline" data-recv={p.id} onClick={() => stockUI.set((x) => ({ ...x, tab: "receive", pre: p.id }))}>
                    Receive stock
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyNote>Nothing is low or out of stock.</EmptyNote>
      )}
    </Section>
  )
}

export function Stock() {
  useStore()
  const [ui, setUI] = stockUI.use()
  const alerts = products().filter((p) => stockState(p) !== "ok").sort((a, b) => a.qty - b.qty)
  const tabs: [string, string][] = [
    ["receive", "Receive stock"],
    ["loss", "Damaged, missing, expired"],
    ["count", "Stock count"],
    ["history", "Movement history"],
    ["alerts", `Low & out of stock${alerts.length ? ` (${alerts.length})` : ""}`],
  ]
  return (
    <>
      <PageHeader title="Stock" description={`${products().length} products · ${alerts.filter((p) => p.qty <= 0).length} out of stock · ${alerts.filter((p) => p.qty > 0).length} low`} />
      <Tabs value={ui.tab} onValueChange={(tab) => setUI({ ...ui, tab })}>
        <div className="max-w-full overflow-x-auto">
          <TabsList>
            {tabs.map(([k, t]) => (
              <TabsTrigger key={k} value={k} data-tab={k}>
                {t}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      {ui.tab === "receive" && <ReceiveForm />}
      {ui.tab === "loss" && <LossForm />}
      {ui.tab === "count" && <StockCount />}
      {ui.tab === "history" && <History />}
      {ui.tab === "alerts" && <Alerts alerts={alerts} />}
    </>
  )
}
