"use client"
import * as React from "react"
import { toast } from "sonner"
import { SimpleSelect, onEnter } from "@/components/shared/common"
import { Modal, ask, openModal } from "@/components/shared/dialogs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { UNITS } from "@/lib/constants"
import { N, now, num, parseCSV, toCSV, uid } from "@/lib/format"
import { copyText } from "@/lib/io"
import { categories, commit, db, log, products, update, useStore } from "@/lib/store"
import type { Product } from "@/lib/types"

export function addCat(name: string) {
  const n = name.trim()
  const ex = categories().find((c) => c.name.toLowerCase() === n.toLowerCase())
  if (ex) return ex
  const c = { id: uid(), storeId: db.curStore, name: n }
  db.S.categories.push(c)
  log("Category added", n)
  commit()
  return c
}

const NEW_CAT = "__new"

function ProductForm({ p, close }: { p: Product | null; close: () => void }) {
  useStore()
  const isNew = !p
  const [f, setF] = React.useState({
    name: p?.name || "",
    cat: p?.categoryId || "",
    unit: p?.unit || "piece",
    cost: p ? String(p.cost) : "",
    price: p ? String(p.price) : "",
    barcode: p?.barcode || "",
    qty: p ? String(p.qty) : "0",
    low: String(p ? p.low : db.S.settings.lowDefault),
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const c = num(f.cost), pr = num(f.price)
  const margin = pr ? `Margin ${N(pr - c)} per unit (${c ? Math.round(((pr - c) / pr) * 100) : 100}%)` : ""

  const pickCat = async (v: string) => {
    if (v !== NEW_CAT) return setF((x) => ({ ...x, cat: v }))
    const n = await ask({ title: "New category", label: "Category name", required: true, ok: "Add" })
    if (n) {
      const cat = addCat(n)
      setF((x) => ({ ...x, cat: cat.id }))
    }
  }
  const archive = async () => {
    close()
    const r = await ask({ title: `Archive ${p!.name}?`, text: "It will be hidden from checkout and lists. Its sales and stock history are kept.", ok: "Archive", danger: true })
    if (r == null) return
    update(p!, { archived: true })
    log("Product archived", p!.name)
    commit()
  }
  const save = () => {
    const name = f.name.trim(), price = num(f.price), cost = num(f.cost), bc = f.barcode.trim()
    if (!name) return toast.error("Enter the product name")
    if (f.price.trim() === "" || price < 0) return toast.error("Enter a selling price")
    if (bc && products().some((x) => x.barcode === bc && x !== p)) return toast.error("Another product already uses this barcode")
    const low = Math.floor(num(f.low))
    if (!p) {
      const q = Math.floor(num(f.qty))
      const np: Product = { id: uid(), storeId: db.curStore, name, categoryId: f.cat, unit: f.unit, cost, price, qty: q, low, barcode: bc, createdAt: now() }
      db.S.products.push(np)
      if (q) db.S.moves.push({ id: uid(), storeId: db.curStore, pid: np.id, at: now(), userId: db.me!.id, type: "opening", qty: q, after: q })
      log("Product added", `${name} · ${N(price)} · ${q} ${np.unit}`)
    } else {
      const ch: string[] = []
      if (p.price !== price) ch.push(`price ${N(p.price)} → ${N(price)}`)
      if (p.cost !== cost) ch.push(`cost ${N(p.cost)} → ${N(cost)}`)
      if (p.name !== name) ch.push(`name "${p.name}" → "${name}"`)
      update(p, { name, categoryId: f.cat, unit: f.unit, cost, price, low, barcode: bc })
      log(ch.some((x) => x.startsWith("price")) ? "Price changed" : "Product edited", `${name}${ch.length ? ": " + ch.join(", ") : ""}`)
    }
    commit()
    close()
    toast(isNew ? "Product added" : "Saved")
  }

  return (
    <Modal
      title={isNew ? "Add product" : "Edit product"}
      close={close}
      footer={
        <>
          {!isNew && (
            <Button variant="destructive" className="sm:mr-auto" onClick={archive}>
              Archive product
            </Button>
          )}
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} data-ok>{isNew ? "Add product" : "Save changes"}</Button>
        </>
      }
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="pn">Product name</FieldLabel>
          <Input id="pn" autoFocus value={f.name} onChange={set("name")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="pcat">Category</FieldLabel>
            <SimpleSelect id="pcat" value={f.cat} onChange={pickCat} className="w-full" options={[["", "Uncategorised"], ...categories().map((x) => [x.id, x.name] as [string, string]), [NEW_CAT, "+ New category"]]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="pu">Unit</FieldLabel>
            <SimpleSelect id="pu" value={f.unit} onChange={(v) => setF({ ...f, unit: v })} className="w-full" options={UNITS.map((u) => [u, u])} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="pco">Cost price (₦)</FieldLabel>
            <Input id="pco" type="number" min={0} step="any" inputMode="decimal" value={f.cost} onChange={set("cost")} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ppr">Selling price (₦)</FieldLabel>
            <Input id="ppr" type="number" min={0} step="any" inputMode="decimal" value={f.price} onChange={set("price")} />
            {margin && <FieldDescription id="pmargin">{margin}</FieldDescription>}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="pbc">Barcode</FieldLabel>
            <Input id="pbc" inputMode="numeric" placeholder="Scan or type" value={f.barcode} onChange={set("barcode")} />
          </Field>
          <Field data-disabled={!isNew || undefined}>
            <FieldLabel htmlFor="pq0">{isNew ? "Opening quantity" : "In stock"}</FieldLabel>
            <Input id="pq0" type="number" step={1} inputMode="numeric" value={f.qty} onChange={set("qty")} disabled={!isNew} />
          </Field>
          <Field>
            <FieldLabel htmlFor="plo">Low-stock level</FieldLabel>
            <Input id="plo" type="number" min={0} step={1} inputMode="numeric" value={f.low} onChange={set("low")} />
          </Field>
        </div>
        {!isNew && <FieldDescription>To change the quantity, use Stock: receive stock, record a loss or do a stock count.</FieldDescription>}
      </FieldGroup>
    </Modal>
  )
}

export function prodForm(p: Product | null) {
  openModal((close) => <ProductForm p={p} close={close} />)
}

/* ---------- categories ---------- */
function CategoryRow({ id, name, count }: { id: string; name: string; count: number }) {
  const [v, setV] = React.useState(name)
  const rename = () => {
    const c = db.S.categories.find((x) => x.id === id)
    const n = v.trim()
    if (!c || !n || n === c.name) return
    log("Category renamed", `${c.name} → ${n}`)
    c.name = n
    commit()
  }
  return (
    <TableRow>
      <TableCell>
        <Input value={v} aria-label="Category name" onChange={(e) => setV(e.target.value)} onBlur={rename} onKeyDown={onEnter(() => rename())} />
      </TableCell>
      <TableCell className="text-right text-muted-foreground">{count} products</TableCell>
    </TableRow>
  )
}
function CategoriesDialog({ close }: { close: () => void }) {
  useStore()
  const [nv, setNv] = React.useState("")
  const add = () => {
    if (!nv.trim()) return
    addCat(nv)
    setNv("")
  }
  return (
    <Modal title="Categories" close={close}>
      <Table>
        <TableBody>
          {categories().map((c) => (
            <CategoryRow key={c.id} id={c.id} name={c.name} count={products().filter((p) => p.categoryId === c.id).length} />
          ))}
        </TableBody>
      </Table>
      <div className="flex gap-2">
        <Input id="cnew" placeholder="New category name" value={nv} onChange={(e) => setNv(e.target.value)} onKeyDown={onEnter(() => add())} />
        <Button onClick={add}>Add</Button>
      </div>
    </Modal>
  )
}
export const openCategories = () => openModal((close) => <CategoriesDialog close={close} />)

/* ---------- CSV import ---------- */
interface ImportRow {
  name: string
  cat: string
  bc: string
  unit: string
  cost: number
  price: number
  qty: number
  low: number
  err: string
  existing?: Product
}
const TEMPLATE = toCSV([
  ["name", "category", "barcode", "unit", "cost_price", "selling_price", "quantity", "low_stock"],
  ["Peak Milk Powder 400g", "Beverages", "6150000000013", "pack", "3100", "3600", "40", "6"],
  ["Indomie Chicken 70g", "Provisions", "", "piece", "230", "300", "200", "20"],
])
function parseImport(text: string): { rows: ImportRow[]; error: string } {
  const g = parseCSV(text)
  if (g.length < 2) return { rows: [], error: text.trim() ? "Need a header row and at least one product row." : "" }
  const h = g[0].map((x) => x.trim().toLowerCase().replace(/\s+/g, "_"))
  const col = (...k: string[]) => h.findIndex((x) => k.includes(x))
  const ix = { name: col("name", "product", "product_name"), cat: col("category"), bc: col("barcode"), unit: col("unit", "unit_type"), cost: col("cost_price", "cost"), price: col("selling_price", "price"), qty: col("quantity", "qty", "stock"), low: col("low_stock", "low") }
  if (ix.name < 0 || ix.price < 0) return { rows: [], error: 'The first row must include "name" and "selling_price" columns.' }
  const rows = g.slice(1).map((r) => {
    const get = (k: keyof typeof ix) => (ix[k] >= 0 ? (r[ix[k]] || "").trim() : "")
    const row: ImportRow = {
      name: get("name"), cat: get("cat"), bc: get("bc"), unit: get("unit").toLowerCase() || "piece", cost: num(get("cost")), price: num(get("price")),
      qty: Math.floor(num(get("qty"))), low: get("low") === "" ? db.S.settings.lowDefault : Math.floor(num(get("low"))), err: "",
    }
    if (!row.name) row.err = "Missing name"
    else if (get("price") === "" || isNaN(parseFloat(get("price").replace(/,/g, "")))) row.err = "Missing selling price"
    else if (row.qty < 0) row.err = "Negative quantity"
    row.existing = products().find((p) => (row.bc && p.barcode === row.bc) || p.name.toLowerCase() === row.name.toLowerCase())
    return row
  })
  return { rows, error: "" }
}
function ImportDialog({ close }: { close: () => void }) {
  const [text, setText] = React.useState("")
  const { rows, error } = React.useMemo(() => parseImport(text), [text])
  const bad = rows.filter((r) => r.err).length
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const r = new FileReader()
    r.onload = () => setText(String(r.result))
    r.readAsText(file)
  }
  const run = () => {
    let n = 0, u = 0
    const me = db.me!
    for (const r of rows.filter((x) => !x.err)) {
      const catId = r.cat ? addCat(r.cat).id : ""
      if (r.existing) {
        const p = r.existing
        Object.assign(p, { price: r.price, cost: r.cost || p.cost, unit: r.unit || p.unit, low: r.low, categoryId: catId || p.categoryId, barcode: r.bc || p.barcode })
        if (r.qty) {
          p.qty += r.qty
          db.S.moves.push({ id: uid(), storeId: db.curStore, pid: p.id, at: now(), userId: me.id, type: "received", qty: r.qty, after: p.qty, note: "CSV upload" })
        }
        u++
      } else {
        const p: Product = { id: uid(), storeId: db.curStore, name: r.name, categoryId: catId, unit: r.unit, cost: r.cost, price: r.price, qty: r.qty, low: r.low, barcode: r.bc, createdAt: now() }
        db.S.products.push(p)
        if (r.qty) db.S.moves.push({ id: uid(), storeId: db.curStore, pid: p.id, at: now(), userId: me.id, type: "opening", qty: r.qty, after: r.qty, note: "CSV upload" })
        n++
      }
    }
    log("Products uploaded", `${n} new, ${u} updated from CSV`)
    commit()
    close()
    toast(`${n} added, ${u} updated`)
  }
  return (
    <Modal
      wide
      title="Upload products from CSV"
      close={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={run} disabled={!(rows.length - bad)} data-ok>Import</Button>
        </>
      }
    >
      <p className="text-sm">
        Use these column names in the first row: <code className="rounded bg-muted px-1 font-mono text-xs">name, category, barcode, unit, cost_price, selling_price, quantity, low_stock</code>. Only <b>name</b> and <b>selling_price</b> are required. A product whose barcode (or name) already exists is updated, and its quantity is added as stock received.
      </p>
      <div className="flex flex-wrap gap-2">
        <Input id="cf" type="file" accept=".csv,text/csv" className="min-w-56 flex-1" onChange={onFile} />
        <Button variant="outline" onClick={() => copyText(TEMPLATE)}>Copy template</Button>
      </div>
      <Field>
        <FieldLabel htmlFor="ct">Or paste the CSV here</FieldLabel>
        <Textarea id="ct" placeholder={TEMPLATE} value={text} onChange={(e) => setText(e.target.value)} className="min-h-28 font-mono text-xs" />
      </Field>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {rows.length > 0 && (
        <>
          <Alert variant={bad ? "warning" : "default"}>
            <AlertDescription>
              {rows.length - bad} ready to import{bad ? ` · ${bad} with problems will be skipped` : ""} · {rows.filter((r) => !r.err && r.existing).length} will update existing products
            </AlertDescription>
          </Alert>
          <div className="max-h-72 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead><TableHead>Category</TableHead><TableHead>Unit</TableHead>
                  <TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">Qty</TableHead><TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={i}>
                    <TableCell>{r.name}</TableCell><TableCell>{r.cat}</TableCell><TableCell>{r.unit}</TableCell>
                    <TableCell className="text-right tabular">{N(r.cost)}</TableCell><TableCell className="text-right tabular">{N(r.price)}</TableCell><TableCell className="text-right tabular">{r.qty}</TableCell>
                    <TableCell>{r.err ? <Badge variant="destructive">{r.err}</Badge> : r.existing ? <Badge variant="warning">Update</Badge> : <Badge variant="secondary">New</Badge>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </Modal>
  )
}
export const openImport = () => openModal((close) => <ImportDialog close={close} />)
