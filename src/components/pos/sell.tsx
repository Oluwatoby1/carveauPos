"use client"
import * as React from "react"
import Link from "next/link"
import { BanIcon, MinusIcon, PauseIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { EmptyNote, SimpleSelect, onEnter } from "@/components/shared/common"
import { custForm } from "@/components/pos/customer-dialogs"
import { Modal, approve, ask, openModal } from "@/components/shared/dialogs"
import { showReceipt } from "@/components/pos/receipt-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { dropHeldRequest, forHeld, requestDiscount } from "@/lib/approvals"
import { METHODS } from "@/lib/constants"
import { N, fmtT, now, num, recNo, round2, sum, todayKey, uid } from "@/lib/format"
import { can, catName, categories, commit, creditReady, customer, customers, db, dropHeld, heldSales, log, prod, products, storeById, syncTabs, uname, useStore } from "@/lib/store"
import type { Cart, Method, Product, Sale } from "@/lib/types"
import { cartState, newCart, posFilter } from "@/lib/ui-state"
import { cn } from "@/lib/utils"

const getCart = cartState.get
const setCart = cartState.set

export function calc(cart: Cart = getCart()) {
  const subtotal = round2(sum(cart.lines, (l) => l.qty * l.price))
  const dv = num(cart.discount)
  const discount = round2(Math.min(subtotal, Math.max(0, cart.dtype === "pct" ? (subtotal * Math.min(dv, 100)) / 100 : dv)))
  const total = round2(subtotal - discount)
  const received = num(cart.received)
  return { subtotal, discount, total, received, change: round2(Math.max(0, received - total)), deposit: Math.min(total, Math.max(0, num(cart.deposit))) }
}

function addLine(pid: string, n = 1) {
  const p = prod(pid)
  if (!p) return
  const cart = getCart()
  const l = cart.lines.find((x) => x.pid === pid)
  const want = (l ? l.qty : 0) + n
  if (want > p.qty) {
    toast.error(p.qty <= 0 ? `${p.name} is out of stock` : `Only ${p.qty} ${p.name} in stock`)
    return
  }
  setCart({ ...cart, lines: l ? cart.lines.map((x) => (x === l ? { ...x, qty: want } : x)) : [...cart.lines, { pid, qty: n, price: p.price }] })
}
const setLineQty = (i: number, qty: number) =>
  setCart((c) => ({ ...c, lines: qty <= 0 ? c.lines.filter((_, j) => j !== i) : c.lines.map((l, j) => (j === i ? { ...l, qty } : l)) }))
const patch = (p: Partial<Cart>) => setCart((c) => ({ ...c, ...p }))

function tileList(q: string, cat: string) {
  const s = q.trim().toLowerCase()
  return products()
    .filter((p) => (!cat || p.categoryId === cat) && (!s || p.name.toLowerCase().includes(s) || (p.barcode || "").includes(s) || catName(p.categoryId).toLowerCase().includes(s)))
    .sort((a, b) => a.name.localeCompare(b.name))
}

function notEnough(cart: Cart) {
  for (const l of cart.lines) {
    const p = prod(l.pid)
    if (!p || l.qty > p.qty) return `Not enough ${p ? p.name : "stock"} left`
  }
  return ""
}

async function complete() {
  syncTabs()
  const cart = getCart()
  const c = calc(cart)
  if (storeById(db.curStore)?.closedAt) return toast.error("This store is closed. Reopen it in Stores to sell.")
  if (!cart.lines.length) return toast.error("Add products first")
  const short = notEnough(cart)
  if (short) return toast.error(short)
  if (cart.method === "cash" && cart.received !== "" && c.received < c.total) return toast.error("Amount received is less than the total")
  if (cart.method === "credit") {
    if (!cart.customerId) return toast.error("Choose the customer buying on credit")
    const sc = customer(cart.customerId)
    if (!creditReady(sc)) {
      toast.error(`Add ${sc ? sc.name + "'s" : "the customer's"} full name and phone number before selling on credit`)
      if (sc) custForm(sc, undefined, true)
      return
    }
    if (!cart.due) return toast.error("Set when the customer will pay")
    if (c.deposit >= c.total) return toast.error("Paid in full: use Cash instead of Credit")
  }
  let approvedBy: string | null = null
  if (c.discount > 0 && db.S.settings.approve.discount && !can("approve")) {
    if (cart.approved && c.discount <= cart.approved.amount) approvedBy = cart.approved.by
    else {
      const a = await approve(`A discount of ${N(c.discount)}`, () => sendDiscount(cart))
      if (!a) return
      approvedBy = a.id
      syncTabs() // stock may have sold in another tab while the PIN was typed
      const gone = notEnough(cart)
      if (gone) return toast.error(gone)
    }
  }
  if (!db.me) return
  const S = db.S
  const me = db.me
  const cur = db.curStore
  S.seq[cur] = (S.seq[cur] || 0) + 1
  const sale: Sale = {
    id: uid(), storeId: cur, no: S.seq[cur], at: now(), userId: me.id,
    items: cart.lines.map((l) => {
      const p = prod(l.pid)!
      return { pid: p.id, name: p.name, unit: p.unit, qty: l.qty, price: l.price, cost: p.cost }
    }),
    subtotal: c.subtotal, discount: c.discount, total: c.total, method: cart.method, status: "completed", customerId: cart.customerId || null,
  }
  if (approvedBy) sale.approvedBy = approvedBy
  if (cart.method === "cash") {
    sale.received = cart.received === "" ? c.total : c.received
    sale.change = round2(sale.received - c.total)
  }
  if (cart.method === "transfer") sale.transfer = cart.arrived ? { status: "confirmed", by: me.id, at: sale.at } : { status: "waiting" }
  if (cart.ref) sale.ref = cart.ref.trim()
  if (cart.method === "credit") {
    sale.due = cart.due
    sale.deposit = c.deposit
    sale.owed = round2(c.total - c.deposit)
  }
  for (const i of sale.items) {
    const p = prod(i.pid)!
    p.qty -= i.qty
    S.moves.push({ id: uid(), storeId: cur, pid: p.id, at: sale.at, userId: me.id, type: "sale", qty: -i.qty, after: p.qty, ref: sale.no })
  }
  S.sales.push(sale)
  log("Sale", `Receipt ${recNo(sale.no)} · ${N(sale.total)} · ${METHODS[sale.method]}${sale.customerId ? " · " + (customer(sale.customerId)?.name || "") : ""}`)
  if (sale.discount) log("Discount given", `${N(sale.discount)} on receipt ${recNo(sale.no)}`, { approvedBy: approvedBy || me.id })
  commit()
  setCart(newCart())
  showReceipt(sale, true)
}

/** the sale waits under "Held sales" until a manager or the owner answers */
async function sendDiscount(cart: Cart) {
  const c = calc(cart)
  const reason = await ask({ title: `Ask for a discount of ${N(c.discount)}`, text: "The sale is held, so you can serve the next customer. Resume it once the discount is approved.", label: "Reason", required: true, ok: "Send request" })
  if (reason == null) return
  requestDiscount(cart, c.total, c.discount, reason)
  setCart(newCart())
  toast("Request sent. The sale is on hold.")
}

function hold() {
  const cart = getCart()
  if (!cart.lines.length) return
  const total = calc(cart).total
  db.S.sales.push({ id: uid(), storeId: db.curStore, no: 0, at: now(), userId: db.me!.id, status: "held", cart: JSON.parse(JSON.stringify(cart)), total, items: [], subtotal: 0, discount: 0, method: cart.method })
  log("Sale held", `${sum(cart.lines, "qty")} items · ${N(total)}`)
  commit()
  setCart(newCart())
  toast('Sale held. Resume it from "Held sales".')
}

async function cancelSale() {
  const cart = getCart()
  if (!cart.lines.length) return
  const r = await ask({ title: "Cancel this sale?", text: "The items will be cleared. This is recorded in the activity history.", label: "Reason", required: true, ok: "Cancel sale", danger: true })
  if (r == null) return
  log("Sale cancelled", `${sum(cart.lines, "qty")} items · ${N(calc(cart).total)}`, { reason: r })
  commit()
  setCart(newCart())
}

/** empty the cart in one go, after a quick confirmation */
async function clearAll() {
  const cart = getCart()
  if (!cart.lines.length) return
  const n = sum(cart.lines, "qty")
  const ok = await ask({ title: "Clear all items?", text: n === 1 ? "This removes the item from the current sale." : `This removes all ${n} items from the current sale.`, ok: "Clear all", danger: true })
  if (ok == null) return
  log("Sale cleared", `${n} item${n === 1 ? "" : "s"} · ${N(calc(cart).total)}`)
  commit()
  setCart(newCart())
}

function HeldDialog({ close }: { close: () => void }) {
  useStore()
  const held = heldSales().sort((a, b) => (a.at < b.at ? 1 : -1))
  const resume = (h: Sale) => {
    if (getCart().lines.length) return toast.error("Finish or hold the current sale first")
    if (forHeld(h.id)?.status === "pending") return toast.error("Wait for the discount to be approved")
    setCart({ ...newCart(), ...h.cart!, lines: h.cart!.lines.filter((l) => prod(l.pid)) })
    dropHeld(h.id)
    log("Held sale resumed", N(h.total))
    commit()
    close()
  }
  const cancel = async (h: Sale) => {
    close()
    const r = await ask({ title: "Cancel held sale?", label: "Reason", required: true, ok: "Cancel sale", danger: true })
    if (r == null) return
    dropHeldRequest(h.id)
    dropHeld(h.id)
    log("Sale cancelled", `Held sale · ${N(h.total)}`, { reason: r })
    commit()
  }
  return (
    <Modal title="Held sales" close={close}>
      {held.length ? (
        <Table>
          <TableBody>
            {held.map((h) => {
              const ask = forHeld(h.id)
              const waiting = ask?.status === "pending"
              return (
              <TableRow key={h.id}>
                <TableCell>
                  {fmtT(h.at)}
                  <div className="text-xs text-muted-foreground">
                    {uname(h.userId)} · {sum(h.cart!.lines, "qty")} items
                  </div>
                  {ask && ask.status !== "cancelled" && (
                    <Badge variant={waiting ? "warning" : ask.status === "approved" ? "success" : "destructive"}>
                      Discount {waiting ? "waiting for approval" : ask.status}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular">{N(h.total)}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" onClick={() => resume(h)} disabled={waiting} data-res>Resume</Button>
                    <Button size="sm" variant="destructive" onClick={() => cancel(h)} data-del>Cancel</Button>
                  </div>
                </TableCell>
              </TableRow>
              )
            })}
          </TableBody>
        </Table>
      ) : (
        <EmptyNote>No held sales.</EmptyNote>
      )}
    </Modal>
  )
}

function Tile({ p }: { p: Product }) {
  const out = p.qty <= 0
  return (
    <button
      type="button"
      data-add={p.id}
      aria-disabled={out || undefined}
      onClick={() => addLine(p.id)}
      className={cn(
        "flex min-h-26 flex-col gap-1 rounded-xl bg-card p-3.5 text-left ring-1 ring-foreground/10 transition-shadow outline-none hover:ring-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        out && "cursor-not-allowed opacity-50"
      )}
    >
      <span className="text-sm leading-snug font-medium">{p.name}</span>
      <span className="text-xs text-muted-foreground">{out ? "Out of stock" : `${p.qty} ${p.unit}${p.qty === 1 ? "" : "s"} left`}</span>
      <span className="mt-auto font-semibold tabular">{N(p.price)}</span>
    </button>
  )
}

function CartPanel() {
  const [cart] = cartState.use()
  const c = calc(cart)
  const items = sum(cart.lines, "qty")
  const sc = customer(cart.customerId)
  const credit = cart.method === "credit"
  return (
    <Card id="cart" aria-label="Current sale" className="lg:sticky lg:top-18">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Current sale</CardTitle>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">
            {items} item{items === 1 ? "" : "s"}
          </Badge>
          {cart.lines.length > 0 && (
            <Button variant="destructive" size="sm" onClick={clearAll} data-act="clearAll">
              <Trash2Icon data-icon="inline-start" />
              Clear all
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col divide-y">
          {cart.lines.length ? (
            cart.lines.map((l, i) => {
              const p = prod(l.pid)
              return (
                <div key={l.pid} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-3 py-2.5">
                  <div>
                    <div className="text-sm font-medium">{p?.name || "?"}</div>
                    <div className="text-xs text-muted-foreground">
                      {N(l.price)} / {p?.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon-sm" aria-label="One less" onClick={() => setLineQty(i, l.qty - 1)}>
                      <MinusIcon />
                    </Button>
                    <Input
                      className="h-7 w-12 text-center tabular"
                      inputMode="numeric"
                      aria-label="Quantity"
                      data-q={i}
                      defaultValue={l.qty}
                      key={l.qty}
                      onBlur={(e) => {
                        let v = Math.floor(num(e.target.value))
                        if (p && v > p.qty) {
                          toast.error(`Only ${p.qty} in stock`)
                          v = p.qty
                        }
                        setLineQty(i, v)
                      }}
                      onKeyDown={onEnter(() => (document.activeElement as HTMLElement)?.blur())}
                    />
                    <Button variant="outline" size="icon-sm" aria-label="One more" onClick={() => addLine(l.pid)}>
                      <PlusIcon />
                    </Button>
                  </div>
                  <b className="text-right tabular">{N(l.qty * l.price)}</b>
                  <Button variant="destructive" size="icon-sm" aria-label={`Remove ${p?.name || "item"}`} title="Remove item" onClick={() => setLineQty(i, 0)}>
                    <Trash2Icon />
                  </Button>
                </div>
              )
            })
          ) : (
            <EmptyNote>Tap a product or scan a barcode to start.</EmptyNote>
          )}
        </div>
        <div className="flex justify-between text-sm">
          <span>Subtotal</span>
          <span className="tabular" id="cSub">{N(c.subtotal)}</span>
        </div>
        {can("discount") && (
          <>
            <div className="flex items-center gap-2">
              <label htmlFor="disc" className="flex-1 text-sm font-medium">Discount</label>
              <Input id="disc" className="w-28" type="number" min={0} inputMode="decimal" placeholder="0" value={cart.discount} onChange={(e) => patch({ discount: e.target.value })} />
              <ToggleGroup type="single" variant="choice" size="sm" value={cart.dtype} onValueChange={(v) => v && patch({ dtype: v as Cart["dtype"] })} aria-label="Discount type">
                <ToggleGroupItem value="amt" aria-label="Naira amount">₦</ToggleGroupItem>
                <ToggleGroupItem value="pct" aria-label="Percent">%</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>{db.S.settings.approve.discount && !can("approve") ? cart.approved && c.discount > 0 && c.discount <= cart.approved.amount ? "Discount approved" : "Discounts need manager approval" : "Discount applied"}</span>
              <span className="tabular" id="cDisc">−{N(c.discount)}</span>
            </div>
          </>
        )}
        <Separator />
        <div className="flex items-baseline justify-between">
          <span className="font-medium">Total</span>
          <span className="text-2xl font-semibold tabular" id="cTot">{N(c.total)}</span>
        </div>
        <ToggleGroup
          type="single"
          variant="choice"
          className="w-full"
          value={cart.method}
          onValueChange={(v) => v && patch({ method: v as Method })}
          aria-label="Payment method"
        >
          {(Object.entries(METHODS) as [Method, string][]).map(([k, t]) => (
            <ToggleGroupItem key={k} value={k} className="flex-1" data-m={k}>
              {t.replace(" (POS)", "")}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <FieldGroup className="gap-4">
          {cart.method === "cash" && (
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="rcv">Amount received</FieldLabel>
                <Input id="rcv" type="number" min={0} inputMode="decimal" placeholder={String(c.total)} value={cart.received} onChange={(e) => patch({ received: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>Change</FieldLabel>
                <div className="text-2xl font-semibold tabular" id="cChg">{N(c.change)}</div>
              </Field>
            </div>
          )}
          {(cart.method === "transfer" || cart.method === "card") && (
            <>
              {cart.method === "transfer" ? (
                <Field orientation="horizontal">
                  <Checkbox id="arrived" checked={!!cart.arrived} onCheckedChange={(v) => patch({ arrived: v === true })} />
                  <FieldContent>
                    <FieldLabel htmlFor="arrived">The money is in our account</FieldLabel>
                    <FieldDescription>Check the bank, not the customer's alert. If it has not arrived, leave this empty: the sale stays marked until someone confirms it.</FieldDescription>
                  </FieldContent>
                </Field>
              ) : (
                <Alert variant="warning">
                  <AlertDescription>Confirm the POS slip shows "Approved" before completing.</AlertDescription>
                </Alert>
              )}
              <Field>
                <FieldLabel htmlFor="ref">Reference (optional)</FieldLabel>
                <Input id="ref" value={cart.ref} placeholder={cart.method === "transfer" ? "Sender name or session ID" : "POS terminal ref"} onChange={(e) => patch({ ref: e.target.value })} />
              </Field>
            </>
          )}
          <Field>
            <FieldLabel htmlFor="cust">Customer {credit ? "(required for credit)" : "(optional)"}</FieldLabel>
            <div className="flex gap-2">
              <SimpleSelect
                id="cust"
                className="flex-1"
                value={cart.customerId}
                onChange={(v) => patch({ customerId: v })}
                options={[["", credit ? "Choose the customer" : "Walk-in customer"], ...customers().map((x) => [x.id, x.name + (x.phone ? " · " + x.phone : "") + (credit && !creditReady(x) ? " (details missing)" : "")] as [string, string])]}
              />
              <Button variant="outline" onClick={() => custForm(null, (nc) => patch({ customerId: nc.id }), credit)}>
                <PlusIcon data-icon="inline-start" />
                New
              </Button>
            </div>
          </Field>
          {credit &&
            (!sc ? (
              <Alert>
                <AlertDescription>Credit sales need the customer's full name and phone number. Pick them above or add them with New.</AlertDescription>
              </Alert>
            ) : !creditReady(sc) ? (
              <Alert variant="destructive">
                <AlertDescription>
                  {sc.name} has no valid phone number on file.{" "}
                  <Button variant="link" className="h-auto p-0" onClick={() => custForm(sc, undefined, true)}>Complete details</Button>
                </AlertDescription>
              </Alert>
            ) : !sc.address ? (
              <Alert variant="warning">
                <AlertDescription>
                  No address on file for {sc.name}.{" "}
                  <Button variant="link" className="h-auto p-0" onClick={() => custForm(sc, undefined, true)}>Add address</Button> (recommended)
                </AlertDescription>
              </Alert>
            ) : null)}
          {credit && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="due">Payment due</FieldLabel>
                  <Input id="due" type="date" min={todayKey()} value={cart.due} onChange={(e) => patch({ due: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="dep">Paid now in cash</FieldLabel>
                  <Input id="dep" type="number" min={0} inputMode="decimal" placeholder="0" value={cart.deposit} onChange={(e) => patch({ deposit: e.target.value })} />
                </Field>
              </div>
              <div className="flex justify-between text-sm">
                <span>Customer will owe</span>
                <span className="tabular" id="cOwe">{N(c.total - c.deposit)}</span>
              </div>
            </>
          )}
        </FieldGroup>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={hold} disabled={!cart.lines.length} data-act="hold">
          <PauseIcon data-icon="inline-start" />
          Hold
        </Button>
        <Button variant="ghost" onClick={cancelSale} disabled={!cart.lines.length} data-act="cancelSale">
          <BanIcon data-icon="inline-start" />
          Cancel
        </Button>
        <Button size="lg" className="min-w-44 flex-1" onClick={complete} disabled={!cart.lines.length} data-act="complete">
          Complete sale · {N(c.total)}
        </Button>
      </CardFooter>
    </Card>
  )
}

export function Sell() {
  useStore()
  const [f, setF] = posFilter.use()
  const [cart] = cartState.use()
  const list = tileList(f.q, f.cat)
  const held = heldSales()
  const qRef = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    if (matchMedia("(min-width: 1024px)").matches) qRef.current?.focus()
  }, [])
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return
    e.preventDefault()
    const v = f.q.trim()
    if (!v) return
    const hit = products().find((p) => p.barcode && p.barcode === v) || (list.length === 1 ? list[0] : null)
    if (hit) {
      addLine(hit.id)
      setF({ ...f, q: "" })
    } else toast.error('No product matches "' + v + '"')
  }
  const items = sum(cart.lines, "qty")
  const ed = can("editProducts")

  return (
    <div className="grid items-start gap-4 pb-16 lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)] lg:pb-0">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <InputGroup className="min-w-56 flex-1">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              id="q"
              ref={qRef}
              autoComplete="off"
              placeholder="Search products or scan a barcode"
              aria-label="Search products or scan a barcode"
              value={f.q}
              onChange={(e) => setF({ ...f, q: e.target.value })}
              onKeyDown={onSearchKey}
            />
          </InputGroup>
          <Button variant="outline" onClick={() => openModal((close) => <HeldDialog close={close} />)} data-act="held">
            <PauseIcon data-icon="inline-start" />
            Held sales
            {held.length > 0 && <Badge variant="warning">{held.length}</Badge>}
          </Button>
        </div>
        <ToggleGroup
          type="single"
          variant="choice"
          size="sm"
          className="flex-wrap justify-start"
          value={f.cat || "all"}
          onValueChange={(v) => v && setF({ ...f, cat: v === "all" ? "" : v })}
          aria-label="Category"
        >
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          {categories().map((c) => (
            <ToggleGroupItem key={c.id} value={c.id}>
              {c.name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3" id="tiles">
          {list.length ? (
            list.map((p) => <Tile key={p.id} p={p} />)
          ) : (
            <EmptyNote className="col-span-full">
              No products found.{" "}
              {ed && (
                <Link className="underline underline-offset-4" href="/products">
                  Add products
                </Link>
              )}
            </EmptyNote>
          )}
        </div>
      </div>
      <CartPanel />
      <Button
        size="lg"
        className="fixed inset-x-4 bottom-4 z-10 shadow-lg lg:hidden"
        onClick={() => document.getElementById("cart")?.scrollIntoView({ behavior: "smooth", block: "start" })}
      >
        {items ? `View sale · ${items} item${items === 1 ? "" : "s"} · ${N(calc(cart).total)}` : "View sale"}
      </Button>
    </div>
  )
}
