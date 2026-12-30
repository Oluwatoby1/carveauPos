/* Sample store used by the demo accounts and from Settings → Backup & data. */
import { METHODS } from "./constants"
import { DAY, N, dayKey, now, recNo, sod, sum, uid } from "./format"
import { migrate } from "./store"
import type { Method, Product, Sale, SaleItem, State } from "./types"

export function seed(): State {
  const s = migrate({ v: 1, sample: true, business: { name: "Bammy Stores", phone: "0803 123 4567", footer: "Thank you for shopping with us!" } })
  s.stores.push({ id: "st1", name: "Ikeja branch", address: "12 Allen Avenue, Ikeja, Lagos", phone: "0803 123 4567", createdAt: now() })
  s.stores.push({ id: "st2", name: "Yaba branch", address: "30 Herbert Macaulay Way, Yaba, Lagos", phone: "0803 123 4568", createdAt: now() })
  s.users.push(
    { id: "u1", name: "Bamidele Ade", email: "owner@bammy.test", phone: "0803 123 4567", role: "owner", storeId: null, active: true },
    { id: "u2", name: "Ngozi Okafor", code: "IKEJA-1001", phone: "0812 555 0101", role: "manager", storeId: "st1", active: true },
    { id: "u3", name: "Tunde Bakare", code: "IKEJA-1002", phone: "0705 555 0102", role: "cashier", storeId: "st1", active: true },
    { id: "u4", name: "Aisha Bello", code: "IKEJA-1003", phone: "0909 555 0103", role: "stock", storeId: "st1", active: true },
    // the same person in a second store: another ID, another role
    { id: "u5", name: "Tunde Bakare", phone: "0705 555 0102", code: "YABA-2001", role: "manager", storeId: "st2", active: true }
  )
  const cats = ["Beverages", "Provisions", "Grains & flour", "Toiletries", "Snacks"].map((n) => ({ id: uid(), storeId: "st1", name: n }))
  s.categories.push(...cats)
  const C = (n: string) => cats.find((c) => c.name === n)!.id
  const P: [string, string, string, number, number, number][] = [
    ["Peak Milk Powder 400g", "Beverages", "pack", 3100, 3600, 40], ["Milo Refill 500g", "Beverages", "pack", 3800, 4400, 12],
    ["Coca-Cola 50cl", "Beverages", "bottle", 300, 400, 96], ["Eva Water 75cl", "Beverages", "bottle", 180, 250, 120],
    ["Lipton Yellow Label 50 bags", "Beverages", "pack", 1300, 1600, 24], ["Indomie Chicken 70g", "Provisions", "piece", 230, 300, 200],
    ["Indomie Chicken 70g (carton of 40)", "Provisions", "carton", 9000, 10500, 15], ["Dangote Sugar 500g", "Provisions", "pack", 900, 1100, 60],
    ["Kings Vegetable Oil 1L", "Provisions", "bottle", 2700, 3200, 30], ["Golden Penny Semovita 1kg", "Grains & flour", "pack", 1500, 1800, 50],
    ["Mama Gold Rice 5kg", "Grains & flour", "bag", 8800, 9800, 20], ["Close-Up Toothpaste 140g", "Toiletries", "piece", 1000, 1300, 36],
    ["Dettol Soap 110g", "Toiletries", "piece", 600, 800, 48], ["Hypo Bleach 1L", "Toiletries", "bottle", 900, 1150, 14], ["Gala Sausage Roll", "Snacks", "piece", 230, 300, 80],
  ]
  const start = new Date(+sod(new Date()) - 7 * DAY).toISOString()
  P.forEach((r, i) => {
    const p: Product = { id: uid(), storeId: "st1", name: r[0], categoryId: C(r[1]), unit: r[2], cost: r[3], price: r[4], qty: r[5], low: 6, barcode: String(6150000000000 + i * 7919 + 13), createdAt: start }
    s.products.push(p)
    s.moves.push({ id: uid(), storeId: "st1", pid: p.id, at: start, userId: "u1", type: "opening", qty: r[5], after: r[5], note: "Setup upload" })
  })
  s.customers.push(
    { id: "c1", storeId: "st1", name: "Mrs. Funke Adeyemi", phone: "08031112222", address: "7 Opebi Road, Ikeja", note: "Runs a canteen; pays at month end", createdAt: start },
    { id: "c2", storeId: "st1", name: "Chinedu Eze", phone: "08075553333", createdAt: start }
  )
  s.seq.st1 = 0
  s.seq.st2 = 0
  const sellers = ["u3", "u3", "u3", "u2"]
  const meths: Method[] = ["cash", "cash", "transfer", "transfer", "card", "cash"]
  for (let d = 6; d >= 0; d--) {
    const n = d === 0 ? 6 : 7 + ((d * 5) % 6)
    for (let k = 0; k < n; k++) {
      const at =
        d === 0
          ? new Date(Math.max(+sod(new Date()) + 60e3 * (k + 1), Date.now() - (n - k) * 22 * 60e3))
          : new Date(+sod(new Date()) - d * DAY + (8.5 + k * 1.2) * 3600e3)
      if (at > new Date()) continue
      const items: SaleItem[] = []
      const lines = 1 + ((k + d) % 3)
      for (let j = 0; j < lines; j++) {
        const p = s.products[(k * 3 + j * 5 + d) % s.products.length]
        const q = 1 + ((k + j) % 3)
        if (p.qty < q || (p.name.startsWith("Milo") && d < 2) || items.find((i) => i.pid === p.id)) continue
        items.push({ pid: p.id, name: p.name, unit: p.unit, qty: q, price: p.price, cost: p.cost })
      }
      if (!items.length) continue
      const credit = (d === 4 && k === 2) || (d === 1 && k === 4)
      const sub = sum(items, (i) => i.qty * i.price)
      const sale: Sale = {
        id: uid(), storeId: "st1", no: ++s.seq.st1, at: at.toISOString(), userId: sellers[(k + d) % 4], items, subtotal: sub, discount: 0, total: sub,
        method: credit ? "credit" : meths[(k + d) % 6], status: "completed",
      }
      if (credit) {
        sale.customerId = d === 4 ? "c1" : "c2"
        sale.deposit = d === 4 ? 0 : 1000
        sale.owed = sub - sale.deposit
        sale.due = dayKey(+sod(new Date()) + (d === 4 ? -2 : 5) * DAY)
      }
      if (sale.method === "cash") {
        sale.received = Math.ceil(sub / 1000) * 1000
        sale.change = sale.received - sub
      }
      for (const i of items) {
        const p = s.products.find((x) => x.id === i.pid)!
        p.qty -= i.qty
        s.moves.push({ id: uid(), storeId: "st1", pid: p.id, at: sale.at, userId: sale.userId, type: "sale", qty: -i.qty, after: p.qty, ref: sale.no })
      }
      s.sales.push(sale)
      s.activity.push({ id: uid(), storeId: "st1", at: sale.at, userId: sale.userId, action: "Sale", detail: `Receipt ${recNo(sale.no)} · ${N(sale.total)} · ${METHODS[sale.method]}` })
    }
  }
  s.repayments.push({ id: uid(), storeId: "st1", customerId: "c1", amount: 2000, method: "cash", at: new Date(+sod(new Date()) - 2 * DAY + 11 * 3600e3).toISOString(), userId: "u3" })
  const milo = s.products.find((p) => p.name.startsWith("Milo"))!
  const mq = milo.qty
  milo.qty = 0
  s.moves.push({ id: uid(), storeId: "st1", pid: milo.id, at: new Date(+sod(new Date()) - DAY + 18 * 3600e3).toISOString(), userId: "u4", type: "count", qty: -mq, after: 0, note: "Shelf count", approvedBy: "u2" })
  const hypo = s.products.find((p) => p.name.startsWith("Hypo"))!
  hypo.qty = 3
  s.moves.push({ id: uid(), storeId: "st1", pid: hypo.id, at: new Date(+sod(new Date()) - 3 * DAY + 9 * 3600e3).toISOString(), userId: "u4", type: "damaged", qty: -2, after: 3, note: "Bottles leaking" })
  const ex: [number, string, number, string][] = [
    [6, "Generator & fuel", 15000, "Diesel for generator"], [5, "Transport", 4500, "Market run to Oshodi"], [3, "Cleaning", 2500, "Detergent and mop"],
    [2, "Generator & fuel", 12000, "Diesel top-up"], [1, "Staff welfare", 3000, "Lunch for staff"], [0, "Transport", 2000, "Delivery to customer"],
  ]
  for (const [d, c, a, desc] of ex) {
    const at = new Date(+sod(new Date()) - d * DAY + 10 * 3600e3)
    if (at > new Date()) continue
    s.expenses.push({ id: uid(), storeId: "st1", date: dayKey(at), at: at.toISOString(), amount: a, category: c, description: desc, userId: "u2", image: null, history: [] })
  }
  // one of the last transfers has not been seen yet
  const transfers = s.sales.filter((x) => x.method === "transfer")
  for (const x of transfers) x.transfer = { status: "confirmed", by: x.userId, at: x.at }
  if (transfers.length) transfers[transfers.length - 1].transfer = { status: "waiting" }
  const yaba = { id: uid(), storeId: "st2", name: "Beverages" }
  s.categories.push(yaba)
  for (const [i, r] of P.slice(0, 5).entries()) {
    const p: Product = { id: uid(), storeId: "st2", name: r[0], categoryId: yaba.id, unit: r[2], cost: r[3], price: r[4], qty: r[5], low: 6, barcode: String(6150000000000 + i * 7919 + 13), createdAt: start }
    s.products.push(p)
    s.moves.push({ id: uid(), storeId: "st2", pid: p.id, at: start, userId: "u1", type: "opening", qty: r[5], after: r[5], note: "Setup upload" })
  }
  s.activity.sort((a, b) => (a.at < b.at ? -1 : 1))
  return s
}
