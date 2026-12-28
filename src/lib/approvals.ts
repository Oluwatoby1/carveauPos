/* Refunds, discounts and stock counts that need a manager or the owner to agree.

   Someone nearby types their PIN on the spot (approve() in shared/dialogs.tsx). Otherwise a
   request waits here until a manager of the store, or the owner, decides on their own screen.
   The first decision wins. On the backend, that must be one transaction that only updates
   the request while its status is still "pending". */
import { N, now, recNo, sum, uid } from "./format"
import { can, commit, db, log, prod, syncTabs, uname } from "./store"
import type { Approval, Cart, CountRow, Sale } from "./types"

export const KIND: Record<Approval["kind"], string> = { refund: "Refund", discount: "Discount", count: "Stock count" }
export const STATUS: Record<Approval["status"], string> = { pending: "Waiting", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" }

/* ---------- lists ---------- */
/** requests of the open store: all of them for approvers, otherwise only your own */
export const requests = () =>
  db.S.approvals.filter((a) => a.storeId === db.curStore && (can("approve") || a.by === db.me?.id)).sort((a, b) => (a.at < b.at ? 1 : -1))
/** waiting requests this person can decide on; the owner's cover every store */
export const toDecide = () =>
  can("approve") ? db.S.approvals.filter((a) => a.status === "pending" && (db.me!.role === "owner" || a.storeId === db.me!.storeId)) : []
export const pendingRefund = (saleId: string) => db.S.approvals.find((a) => a.status === "pending" && a.saleId === saleId && a.kind === "refund")
export const forHeld = (heldId: string) => db.S.approvals.findLast((a) => a.heldId === heldId)

/* ---------- the actions themselves ---------- */
export function doRefund(s: Sale, reason: string, by: string, approvedBy: string) {
  s.status = "refunded"
  s.refund = { at: now(), by, reason, approvedBy }
  for (const i of s.items) {
    const p = prod(i.pid)
    if (!p) continue
    p.qty += i.qty
    db.S.moves.push({ id: uid(), storeId: s.storeId, pid: p.id, at: s.refund.at, userId: by, type: "refund", qty: i.qty, after: p.qty, ref: s.no })
  }
  // someone approved on the spot while a request was waiting
  const waiting = pendingRefund(s.id)
  if (waiting) close(waiting, "approved", approvedBy)
  log("Refund", `Receipt ${recNo(s.no)} · ${N(s.total)}`, { userId: by, storeId: s.storeId, reason, approvedBy })
}
/** adds the difference that was found, so sales made since the count are not lost */
export function doCount(rows: CountRow[], storeId: string, note: string, by: string, approvedBy: string) {
  for (const r of rows) {
    const p = prod(r.pid)
    if (!p) continue
    const after = Math.max(0, p.qty + r.diff)
    const qty = after - p.qty
    p.qty = after
    db.S.moves.push({ id: uid(), storeId, pid: p.id, at: now(), userId: by, type: "count", qty, after, note, approvedBy })
  }
  log("Stock count applied", `${rows.length} products adjusted: ${rows.map((r) => r.name).slice(0, 4).join(", ")}${rows.length > 4 ? "…" : ""}`, { userId: by, storeId, reason: note, approvedBy })
}

/* ---------- sending a request ---------- */
function send(a: Pick<Approval, "kind" | "reason" | "title"> & Partial<Approval>) {
  db.S.approvals.push({ id: uid(), storeId: db.curStore, at: now(), by: db.me!.id, status: "pending", ...a })
  log("Approval requested", `${KIND[a.kind]}: ${a.title}`, { reason: a.reason })
  commit()
}
/** false when someone already asked for this refund */
export function requestRefund(s: Sale, reason: string) {
  if (pendingRefund(s.id)) return false
  send({ kind: "refund", title: `Receipt ${recNo(s.no)}`, amount: s.total, saleId: s.id, reason })
  return true
}
/** holds the sale, so the cashier can serve the next customer */
export function requestDiscount(cart: Cart, total: number, discount: number, reason: string) {
  const held: Sale = { id: uid(), storeId: db.curStore, no: 0, at: now(), userId: db.me!.id, status: "held", cart: structuredClone(cart), total, items: [], subtotal: 0, discount: 0, method: cart.method }
  db.S.sales.push(held)
  send({ kind: "discount", title: `${sum(cart.lines, "qty")} items · ${N(total)} after discount`, amount: discount, heldId: held.id, reason })
}
export function requestCount(rows: CountRow[], reason: string) {
  send({ kind: "count", title: `${rows.length} product${rows.length === 1 ? "" : "s"}`, rows, reason })
}

/* ---------- deciding ---------- */
function close(a: Approval, status: Approval["status"], by: string, note = "") {
  Object.assign(a, { status, decidedBy: by, decidedAt: now(), note })
}
/** approve or reject; the result says what to tell the person */
export function decide(id: string, approve: boolean, note = ""): { ok: boolean; text: string } {
  syncTabs() // someone may have decided a moment ago
  const a = db.S.approvals.find((x) => x.id === id)
  const me = db.me
  if (!a || !me || !can("approve") || (me.role !== "owner" && me.storeId !== a.storeId)) return { ok: false, text: "You cannot decide on this request" }
  if (a.status !== "pending") return { ok: false, text: a.status === "cancelled" ? "This request was cancelled" : `Already ${a.status} by ${uname(a.decidedBy)}` }

  const sale = db.S.sales.find((s) => s.id === (a.saleId ?? a.heldId))
  if (approve) {
    if (a.kind === "refund") {
      if (sale?.status !== "completed") return { ok: false, text: "This sale is already refunded" }
      doRefund(sale, a.reason, a.by, me.id)
    } else if (a.kind === "discount") {
      if (!sale?.cart) return { ok: false, text: "This held sale no longer exists" }
      sale.cart.approved = { by: me.id, amount: a.amount || 0 }
    } else doCount(a.rows || [], a.storeId, a.reason, a.by, me.id)
  } else if (a.kind === "discount" && sale?.cart) sale.cart.discount = ""
  if (a.status === "pending") close(a, approve ? "approved" : "rejected", me.id, note)
  log(approve ? "Request approved" : "Request rejected", `${KIND[a.kind]}: ${a.title} · asked by ${uname(a.by)}`, { storeId: a.storeId, reason: note })
  commit()
  return { ok: true, text: approve ? `${KIND[a.kind]} approved` : `${KIND[a.kind]} rejected` }
}
/** the person who asked takes it back */
export function cancelRequest(id: string) {
  syncTabs()
  const a = db.S.approvals.find((x) => x.id === id)
  if (!a || a.status !== "pending") return false
  close(a, "cancelled", db.me!.id)
  log("Request cancelled", `${KIND[a.kind]}: ${a.title}`, { storeId: a.storeId })
  commit()
  return true
}
/** a held sale was cancelled, so nobody needs to decide on its discount */
export function dropHeldRequest(heldId: string) {
  const a = forHeld(heldId)
  if (a?.status === "pending") close(a, "cancelled", db.me!.id)
}
