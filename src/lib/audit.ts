/* Audit trail: compares records with the last save and writes one tamper-evident
   entry per changed record. Ported unchanged from the original app. */
import { METHODS, ROLES } from "./constants"
import { N, fmtT, now, recNo, uid } from "./format"
import { catName, db, storeById, uname } from "./store"
import type { AuditEntry, Change, Method, Role } from "./types"

type Rec = Record<string, unknown> & { id: string }

export const TRACK: Record<string, { name: string; label: (x: Rec) => string }> = {
  products: { name: "Product", label: (x) => String(x.name) },
  categories: { name: "Category", label: (x) => String(x.name) },
  customers: { name: "Customer", label: (x) => String(x.name) },
  users: { name: "Staff account", label: (x) => String(x.name) },
  stores: { name: "Store", label: (x) => String(x.name) },
  expenses: { name: "Expense", label: (x) => `${x.description} (${N(x.amount as number)})` },
  sales: { name: "Sale", label: (x) => "Receipt " + recNo(x.no as number) },
  repayments: {
    name: "Repayment",
    label: (x) => `${db.S.customers.find((c) => c.id === x.customerId)?.name || "Customer"} · ${N(x.amount as number)}`,
  },
}
export const SINGLE: Record<string, string> = { business: "Business details", settings: "Settings" }
const IGNORE: Record<string, string[]> = { users: ["lastLogin"], sales: ["prints", "cart"], expenses: ["history"] }
const CREATE_SKIP = ["at", "storeId", "userId", "no", "status", "history", "createdAt", "received", "change", "subtotal"]
const FLABEL: Record<string, string> = {
  qty: "quantity", cost: "cost price", price: "selling price", low: "low-stock level", categoryId: "category", storeId: "store", pin: "PIN", role: "role",
  active: "active", archived: "archived", barcode: "barcode", unit: "unit", name: "name", email: "email", code: "staff ID", phone: "phone", amount: "amount", date: "date", category: "category",
  description: "description", image: "receipt photo", method: "payment", total: "total", discount: "discount", items: "items", customerId: "customer", due: "due date",
  deposit: "paid now", owed: "owed", status: "status", footer: "receipt message", lowDefault: "default low-stock level", address: "address", approvedBy: "approved by", ref: "reference",
  closedAt: "closed", transfer: "transfer",
}
const MONEYF = ["cost", "price", "amount", "total", "subtotal", "discount", "deposit", "owed", "received", "change"]

let prevSnap: Record<string, unknown> | null = null
let prevActLen = 0
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o ?? null))
const S = () => db.S as unknown as Record<string, unknown>

function snap() {
  const o: Record<string, unknown> = {}
  for (const k of Object.keys(TRACK))
    o[k] = clone((S()[k] as Rec[]).filter((x) => !(k === "sales" && x.status === "held")))
  for (const k of Object.keys(SINGLE)) o[k] = clone(S()[k] || {})
  return o
}
export function resetAuditBase() {
  prevSnap = snap()
  prevActLen = db.S.activity.length
}
function fmtVal(f: string, v: unknown): string {
  if (v === undefined || v === null || v === "") return "—"
  if (f === "pin") return "••••"
  if (f === "image") return "photo attached"
  if (f === "categoryId") return catName(v as string)
  if (f === "storeId") return storeById(v as string)?.name || "—"
  if (f === "customerId") return db.S.customers.find((c) => c.id === v)?.name || "—"
  if (f === "approvedBy" || f === "userId") return uname(v as string)
  if (MONEYF.includes(f)) return N(v as number)
  if (f === "closedAt") return fmtT(v as string)
  if (f === "transfer") return (v as { status: string }).status
  if (f === "role") return ROLES[v as Role] || String(v)
  if (f === "method") return METHODS[v as Method] || String(v)
  if (f === "items")
    return Array.isArray(v) ? v.map((i: { qty: number; name: string }) => `${i.qty}× ${i.name}`).join(", ").slice(0, 160) : ""
  if (typeof v === "boolean") return v ? "yes" : "no"
  if (typeof v === "object") return JSON.stringify(v).slice(0, 160)
  return String(v).slice(0, 160)
}
function diffObj(k: string, a: Record<string, unknown> | null, b: Record<string, unknown> | null): Change[] {
  const ch: Change[] = []
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})])
  for (const f of keys) {
    if (f === "id" || (IGNORE[k] || []).includes(f) || (!a && CREATE_SKIP.includes(f))) continue
    const x = a ? a[f] : undefined
    const y = b ? b[f] : undefined
    if (JSON.stringify(x) === JSON.stringify(y)) continue
    if (!a && (y === "" || y === null || y === undefined || y === false || y === 0)) continue
    if (f === "pin") {
      ch.push({ f: "PIN", from: "—", to: a ? "changed" : "set" })
      continue
    }
    if (f === "approve" && x && y) {
      const X = x as Record<string, boolean>
      const Y = y as Record<string, boolean>
      for (const s of Object.keys(Y)) if (X[s] !== Y[s]) ch.push({ f: "approval for " + s, from: X[s] ? "on" : "off", to: Y[s] ? "on" : "off" })
      continue
    }
    if (f === "printer" && x && y) {
      const X = x as Record<string, unknown>
      const Y = y as Record<string, unknown>
      for (const s of Object.keys(Y)) if (X[s] !== Y[s]) ch.push({ f: "printer " + s, from: fmtVal(s, X[s]), to: fmtVal(s, Y[s]) })
      continue
    }
    if (f === "refund" && y && b) {
      const r = y as { reason: string; approvedBy?: string }
      ch.push({ f: "refund", from: "—", to: `${N(b.total as number)} · reason: ${r.reason}${r.approvedBy ? " · approved by " + uname(r.approvedBy) : ""}` })
      continue
    }
    ch.push({ f: FLABEL[f] || f, from: a ? fmtVal(f, x) : "—", to: fmtVal(f, y) })
  }
  return ch
}
function fnv(str: string) {
  let h1 = 0x811c9dc5
  let h2 = 0x6a09e667
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619)
    h2 = Math.imul(h2 ^ c, 0x5bd1e995)
    h2 ^= h2 >>> 15
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")
}
const auditBody = (e: Omit<AuditEntry, "hash">) =>
  JSON.stringify([e.id, e.at, e.userId, e.storeId, e.entity, e.entityId, e.action, e.label, e.changes, e.cause])

export function auditAdd(entity: string, entityId: string | null, action: string, label: string, changes: Change[], cause = "", storeId: string | null = null) {
  const A = db.S.audit
  const prev = A.length ? A[A.length - 1].hash : "start"
  const e = { id: uid(), at: now(), userId: db.me ? db.me.id : null, storeId, entity, entityId, action, label, changes, cause, prev } as AuditEntry
  e.hash = fnv(prev + auditBody(e))
  A.push(e)
}
/** index of the first broken entry, or -1 when the chain is intact */
export function verifyAudit() {
  let prev = "start"
  const A = db.S.audit
  for (let i = 0; i < A.length; i++) {
    const e = A[i]
    if (e.prev !== prev || e.hash !== fnv(prev + auditBody(e))) return i
    prev = e.hash
  }
  return -1
}
export function auditDiff() {
  if (!prevSnap) {
    resetAuditBase()
    return
  }
  const cur = snap()
  const cause = [...new Set(db.S.activity.slice(prevActLen).map((a) => a.action))].join(", ")
  for (const k of Object.keys(TRACK)) {
    const A = new Map((prevSnap[k] as Rec[]).map((x) => [x.id, x]))
    const B = new Map((cur[k] as Rec[]).map((x) => [x.id, x]))
    const sid = (x: Rec) => (k === "stores" ? x.id : ((x.storeId as string) ?? null))
    for (const [id, b] of B) {
      const a = A.get(id)
      if (!a) {
        auditAdd(k, id, "created", TRACK[k].label(b), diffObj(k, null, b), cause, sid(b))
        continue
      }
      const ch = diffObj(k, a, b)
      if (!ch.length) continue
      const act =
        k === "products" && b.archived && !a.archived
          ? "archived"
          : k === "users" && a.active !== b.active
            ? b.active
              ? "activated"
              : "deactivated"
            : k === "sales" && b.status === "refunded" && a.status !== "refunded"
              ? "refunded"
              : "updated"
      auditAdd(k, id, act, TRACK[k].label(b), ch, cause, sid(b))
    }
    for (const [id, a] of A) if (!B.has(id)) auditAdd(k, id, "deleted", TRACK[k].label(a), [], cause, sid(a))
  }
  for (const k of Object.keys(SINGLE)) {
    const ch = diffObj(k, prevSnap[k] as Record<string, unknown>, cur[k] as Record<string, unknown>)
    if (ch.length) auditAdd(k, null, "updated", SINGLE[k], ch, cause, null)
  }
  prevSnap = cur
  prevActLen = db.S.activity.length
}
