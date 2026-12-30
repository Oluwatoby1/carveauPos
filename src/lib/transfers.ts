/* Bank transfers that were recorded before the money was seen in the account. */
import { N, now, recNo } from "./format"
import { can, commit, db, log, syncTabs } from "./store"
import type { Sale } from "./types"

export const isWaiting = (s: Sale) => s.status === "completed" && s.transfer?.status === "waiting"
/** transfers of the open store still to confirm; cashiers see only their own */
export const waitingTransfers = () => db.S.sales.filter((s) => s.storeId === db.curStore && isWaiting(s) && (can("allsales") || s.userId === db.me?.id))

/** the cashier who sold it, a manager or the owner has seen the money arrive */
export function confirmTransfer(id: string) {
  syncTabs()
  const s = waitingTransfers().find((x) => x.id === id)
  if (!s) return false
  s.transfer = { status: "confirmed", by: db.me!.id, at: now() }
  log("Transfer confirmed", `Receipt ${recNo(s.no)} · ${N(s.total)}`)
  commit()
  return true
}
