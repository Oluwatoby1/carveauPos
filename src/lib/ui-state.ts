import { useSyncExternalStore } from "react"
import type { PeriodKind } from "./constants"
import type { Cart, LossType, Method, MoveType } from "./types"
import { todayKey } from "./format"

/**
 * Screen state that outlives a screen (filters, the cart, open tabs), the way the
 * original app kept it in module variables. Each value is a tiny external store.
 */
export function uiState<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  const get = () => value
  const set = (v: T | ((prev: T) => T)) => {
    value = typeof v === "function" ? (v as (p: T) => T)(value) : v
    listeners.forEach((l) => l())
  }
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }
  const use = () => [useSyncExternalStore(subscribe, get, get), set] as const
  return { get, set, use, reset: () => set(initial) }
}

export const newCart = (): Cart => ({
  lines: [],
  discount: "",
  dtype: "amt",
  method: "cash",
  received: "",
  customerId: "",
  due: "",
  deposit: "",
  ref: "",
})

export const cartState = uiState<Cart>(newCart())
export const posFilter = uiState({ cat: "", q: "" })
export const salesFilter = uiState({
  when: "today" as PeriodKind,
  from: "",
  to: "",
  method: "" as Method | "",
  staff: "",
  q: "",
})
export const productFilter = uiState({ q: "", cat: "", state: "" })
export const stockUI = uiState({
  tab: "receive",
  pre: null as string | null,
  moveP: "",
  moveT: "" as MoveType | "",
  lossType: "damaged" as LossType,
})
export const countDraft = uiState<{ storeId: string; vals: Record<string, string> } | null>(null)
export const expenseMonth = uiState(todayKey().slice(0, 7))
export const customerQuery = uiState("")
export const reportFilter = uiState({ when: "today" as PeriodKind, from: "", to: "" })
export const activityFilter = uiState({ when: "week" as PeriodKind, staff: "", action: "" })
export const auditFilter = uiState({
  when: "week" as PeriodKind,
  entity: "",
  user: "",
  q: "",
  all: false,
})
export const auditCheck = uiState<{ ok: boolean; text: string } | null>(null)
export const sysFilter = uiState({ level: "", q: "" })
export const settingsTab = uiState("general")

/** forget the cart, filters and drafts, so the next person signing in starts clean */
export function resetScreens() {
  const all = [cartState, posFilter, salesFilter, productFilter, stockUI, countDraft, expenseMonth, customerQuery, reportFilter, activityFilter, auditFilter, auditCheck, sysFilter, settingsTab]
  all.forEach((s) => s.reset())
}
