import { useSyncExternalStore } from "react"
import { toast } from "sonner"

import { auditDiff, resetAuditBase } from "./audit"
import { APP_VERSION, CAN, ROLES, type Permission } from "./constants"
import { fmtT, inR, isFramed, now, phoneOK, round2, sum, todayKey, uid, type Range } from "./format"
import { seed } from "./seed"
import type { Activity, Level, Product, State, SysEntry, User } from "./types"
import { go } from "./router"
import { cartState } from "./ui-state"

/* ---------- state ---------- */
export const KEY = "carveau-pos-v1"
const ME_KEY = "carveau-me"
const STORE_KEY = "carveau-store"
const SYS_MAX = 1000

export const DEVICE = (() => {
  const ua = navigator.userAgent || ""
  const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser"
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : ""
  return `${b}${os ? " on " + os : ""} · ${screen.width}×${screen.height}`
})()

/**
 * All records live in one mutable object, as in the original app. Changes are made
 * in place and then `commit()` saves them, writes the audit trail and re-renders.
 */
export const db = {
  S: null as unknown as State,
  me: null as User | null,
  curStore: "",
  syncNote: "Saved on this device",
  storageOk: true,
  syncOk: null as boolean | null,
  inCommit: false,
}

let version = 0
const listeners = new Set<() => void>()
export function notify() {
  version++
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
/** re-render the calling component whenever records or the session change */
export const useStore = () => useSyncExternalStore(subscribe, () => version)

/* ---------- storage ---------- */
export function lsGet(k: string) {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
export function lsSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v)
    return true
  } catch {
    return false
  }
}
function ssGet(k: string) {
  try {
    return sessionStorage.getItem(k)
  } catch {
    return null
  }
}
function ssSet(k: string, v: string | null) {
  try {
    if (v == null) sessionStorage.removeItem(k)
    else sessionStorage.setItem(k, v)
  } catch {
    /* ignore */
  }
}

/* ---------- system log ---------- */
let sysQueue: SysEntry[] = []
export function syslog(level: Level, event: string, detail: unknown = "", save = false) {
  const e: SysEntry = {
    id: uid(),
    at: now(),
    level,
    event,
    detail: String(detail ?? "").slice(0, 500),
    userId: db.me ? db.me.id : null,
    storeId: db.curStore || null,
    device: DEVICE,
  }
  if (!db.S) {
    sysQueue.push(e)
    return
  }
  db.S.syslog.push(e)
  if (db.S.syslog.length > SYS_MAX) db.S.syslog.splice(0, db.S.syslog.length - SYS_MAX)
  if (save && !db.inCommit) {
    try {
      commit()
    } catch {
      /* ignore */
    }
  }
}
window.addEventListener("error", (e) =>
  syslog("error", "Script error", `${e.message || "Unknown error"}${e.lineno ? " (line " + e.lineno + ")" : ""}`, true)
)
window.addEventListener("unhandledrejection", (e) =>
  syslog("error", "Unhandled error", (e.reason && (e.reason.message || String(e.reason))) || "Unknown", true)
)

/* ---------- saving & online sync ---------- */
interface RemoteDoc {
  get(): Promise<unknown>
  set(v: { json: string; at?: string }): Promise<unknown>
  onSnapshot?: (cb: (snap: unknown) => void) => void
}
interface ClaudeRuntime {
  use?: (name: string) => Promise<unknown>
}
export const claudeRuntime = () => (window as unknown as { claude?: ClaudeRuntime }).claude

let dbDoc: RemoteDoc | null = null
let saveTimer: ReturnType<typeof setTimeout> | undefined
let lastJSON = ""
let pendingRemote: string | null = null
/** set by the dialog host: remote updates wait until no dialog is open */
let isModalOpen: () => boolean = () => false
export const setModalProbe = (f: () => boolean) => {
  isModalOpen = f
}

export function commit() {
  if (db.inCommit) return
  db.inCommit = true
  let json = ""
  try {
    try {
      auditDiff()
    } catch (e) {
      console.error(e)
      syslog("error", "Audit capture failed", (e as Error).message)
    }
    db.S.savedAt = now()
    json = JSON.stringify(db.S)
    const ok = lsSet(KEY, json)
    if (ok !== db.storageOk) {
      db.storageOk = ok
      syslog(ok ? "info" : "error", ok ? "Browser storage working again" : "Browser storage unavailable", ok ? "" : "Records are not being saved on this device. Check private browsing or free up space.")
      json = JSON.stringify(db.S)
      lsSet(KEY, json)
    }
    if (!ok) db.syncNote = "Not saved: browser storage is off"
  } finally {
    db.inCommit = false
  }
  if (dbDoc) {
    const doc = dbDoc
    clearTimeout(saveTimer)
    saveTimer = setTimeout(async () => {
      if (json === lastJSON) return
      try {
        await doc.set({ json, at: db.S.savedAt })
        lastJSON = json
        setSync("Synced online")
        if (db.syncOk === false) syslog("info", "Online sync working again")
        db.syncOk = true
      } catch (e) {
        setSync("Saved on this device (online sync failed)")
        const err = e as { code?: string; message?: string }
        if (db.syncOk !== false) syslog("error", "Online sync failed", (err && (err.code || err.message)) || "Unknown error")
        db.syncOk = false
      }
    }, 700)
  }
  notify()
}
function setSync(t: string) {
  db.syncNote = t
  notify()
}
const snapVal = (s: unknown): { json?: string; at?: string } | null => {
  if (!s) return null
  const x = s as { data?: unknown; exists?: boolean }
  if (typeof x.data === "function") return (x.data as () => { json?: string; at?: string })()
  if (x.exists === false) return null
  return (x.data !== undefined ? x.data : s) as { json?: string; at?: string }
}

export async function connectDB() {
  try {
    const rt = claudeRuntime()
    if (!rt || typeof rt.use !== "function") {
      syslog("info", "Online sync not available", "Saving on this device only")
      return
    }
    const remoteDb = (await rt.use("db")) as { doc(path: string): RemoteDoc } | null
    if (!remoteDb) {
      syslog("warn", "Online sync not available", "Not signed in or not granted. Saving on this device only.")
      return
    }
    const doc = remoteDb.doc("pos/state")
    const timer = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 10000))
    const remote = snapVal(await Promise.race([doc.get(), timer]))
    dbDoc = doc
    if (remote && remote.json && (!db.S.savedAt || (remote.at && remote.at > db.S.savedAt))) {
      db.S = migrate(JSON.parse(remote.json))
      lastJSON = remote.json
      lsSet(KEY, remote.json)
      resetAuditBase()
      refreshMe()
      syslog("info", "Loaded newer records from online copy", `Saved ${fmtT(remote.at || now())}`)
      notify()
    } else commit()
    setSync("Synced online")
    db.syncOk = true
    syslog("info", "Online sync connected")
    if (typeof doc.onSnapshot === "function")
      doc.onSnapshot((sn) => {
        const v = snapVal(sn)
        if (!v || !v.json || v.json === lastJSON || (db.S.savedAt && v.at && v.at <= db.S.savedAt)) return
        lastJSON = v.json
        if (isModalOpen()) {
          pendingRemote = v.json
          return
        }
        applyRemote(v.json)
      })
  } catch (e) {
    setSync("Saved on this device")
    syslog("warn", "Online sync could not connect", (e as Error)?.message || "Unknown")
  }
}
/** called by the dialog host once the last dialog closes */
export function flushPendingRemote() {
  if (pendingRemote) {
    const j = pendingRemote
    pendingRemote = null
    applyRemote(j)
  }
}
function applyRemote(json: string) {
  db.S = migrate(JSON.parse(json))
  lsSet(KEY, json)
  resetAuditBase()
  refreshMe()
  syslog("info", "Records updated from another device")
  notify()
  toast("Updated from another device")
}
export function refreshMe() {
  if (db.me) {
    const id = db.me.id
    db.me = db.S.users.find((u) => u.id === id && u.active) || null
    if (!db.me) ssSet(ME_KEY, null)
  }
}

export function migrate(s: Partial<State> & Record<string, unknown>): State {
  const st = s as State
  st.settings = Object.assign({ approve: { discount: true, refund: true, count: true }, lowDefault: 5 }, st.settings || {})
  st.settings.approve = Object.assign({ discount: true, refund: true, count: true }, st.settings.approve)
  st.settings.printer = Object.assign({ paper: "80", copies: 1, auto: false }, st.settings.printer)
  for (const k of ["stores", "users", "categories", "products", "sales", "moves", "expenses", "customers", "repayments", "activity", "audit", "syslog"] as const)
    (st as unknown as Record<string, unknown[]>)[k] = (st[k] as unknown[]) || []
  st.seq = st.seq || {}
  return st
}

/* ---------- session ---------- */
const ownerStore = () => {
  const saved = lsGet(STORE_KEY)
  return db.S.stores.find((s) => s.id === saved) ? (saved as string) : db.S.stores[0]?.id || ""
}
export function signIn(u: User) {
  db.me = u
  u.lastLogin = now()
  ssSet(ME_KEY, u.id)
  db.curStore = u.role === "owner" ? ownerStore() : u.storeId || ""
  log("Signed in", ROLES[u.role], { storeId: db.curStore })
  syslog("info", "Session started", `${u.name} · ${ROLES[u.role]}`)
  commit()
}
export function signOut() {
  if (db.me) {
    log("Signed out", "")
    syslog("info", "Session ended", db.me.name)
    commit()
  }
  db.me = null
  ssSet(ME_KEY, null)
  cartState.reset()
  notify()
  go("")
}
export function switchStore(id: string) {
  db.curStore = id
  lsSet(STORE_KEY, id)
  cartState.reset()
  notify()
}
/** sign in as a user without a PIN (sample data loaded by the owner) */
export function setSessionUser(id: string, storeId: string) {
  db.me = db.S.users.find((u) => u.id === id) || null
  db.curStore = storeId
  ssSet(ME_KEY, db.me ? id : null)
}

export function boot() {
  let saved: State | null = null
  try {
    saved = JSON.parse(lsGet(KEY) || "null")
  } catch {
    /* ignore */
  }
  db.S = saved && saved.users ? migrate(saved as unknown as Record<string, unknown>) : seed()
  db.S.syslog.push(...sysQueue)
  sysQueue = []
  resetAuditBase()
  const kb = Math.round(JSON.stringify(db.S).length / 1024)
  syslog("info", "App started", `Version ${APP_VERSION} · ${kb} KB of records · ${isFramed() ? "inside a viewer" : "own browser tab"}`)
  if (kb > 3000) syslog("warn", "Records are getting large", `${kb} KB: consider exporting and archiving old data`)
  if (!saved) commit()
  const mid = ssGet(ME_KEY)
  const u = mid && db.S.users.find((x) => x.id === mid && x.active)
  if (u) {
    db.me = u
    db.curStore = u.role === "owner" ? ownerStore() : u.storeId || ""
  }
  connectDB()
}

/* ---------- lookups ---------- */
export const can = (p: Permission) => !!db.me && CAN[db.me.role].includes(p)
export const user = (id?: string | null) => db.S.users.find((u) => u.id === id)
export const uname = (id?: string | null) => user(id)?.name || "—"
export const prod = (id?: string) => db.S.products.find((p) => p.id === id)
export const storeById = (id?: string | null) => db.S.stores.find((s) => s.id === id)
export const catName = (id?: string) => db.S.categories.find((c) => c.id === id)?.name || "Uncategorised"
export const customer = (id?: string | null) => db.S.customers.find((c) => c.id === id)
/** live products of the open store */
export const products = () => db.S.products.filter((p) => p.storeId === db.curStore && !p.archived)
export const categories = () =>
  db.S.categories.filter((c) => c.storeId === db.curStore).sort((a, b) => a.name.localeCompare(b.name))
export const customers = () =>
  db.S.customers.filter((c) => c.storeId === db.curStore).sort((a, b) => a.name.localeCompare(b.name))
export const creditReady = (c?: { name?: string; phone?: string } | null) =>
  !!(c && c.name && c.name.trim() && phoneOK(c.phone))
export const hasCredit = (id: string) => db.S.sales.some((s) => s.customerId === id && s.method === "credit")
export type StockState = "out" | "low" | "ok"
export const stockState = (p: Product): StockState => (p.qty <= 0 ? "out" : p.qty <= p.low ? "low" : "ok")
export const staffCount = () => db.S.users.filter((u) => u.role !== "owner").length

/** change a record in place (records are plain objects inside db.S); call commit() after */
export function update<T extends object>(rec: T, p: Partial<T>) {
  Object.assign(rec, p)
}
/** take a held sale off the list (resumed or cancelled) */
export function dropHeld(id: string) {
  db.S.sales = db.S.sales.filter((s) => s.id !== id)
}

export function log(action: string, detail: string, extra: Partial<Activity> = {}) {
  db.S.activity.push(
    Object.assign(
      {
        id: uid(),
        storeId: extra.storeId === undefined ? db.curStore : extra.storeId,
        at: now(),
        userId: db.me ? db.me.id : null,
        action,
        detail,
      },
      extra
    ) as Activity
  )
}

/* customer balances: repayments settle oldest credit first */
export function custLedger(cid: string) {
  const credits = db.S.sales
    .filter((s) => s.customerId === cid && s.method === "credit" && s.status === "completed")
    .sort((a, b) => (a.at < b.at ? -1 : 1))
  const paid = sum(db.S.repayments.filter((r) => r.customerId === cid), "amount")
  const owedTotal = sum(credits, (c) => c.owed || 0)
  let left = paid
  let nextDue: string | null = null
  for (const c of credits) {
    const settle = Math.min(left, c.owed || 0)
    left -= settle
    if ((c.owed || 0) - settle > 0.001 && !nextDue) nextDue = c.due || null
  }
  const balance = round2(Math.max(0, owedTotal - paid))
  return {
    credits,
    paid,
    owedTotal,
    balance,
    nextDue: balance > 0 ? nextDue : null,
    overdue: !!(balance > 0 && nextDue && nextDue < todayKey()),
  }
}
export const storeDebt = () => sum(customers(), (c) => custLedger(c.id).balance)

export interface StaffStat {
  n: number
  total: number
  discount: number
  refunds: number
  acts: number
}
export function metrics(r: Range) {
  const S = db.S
  const cur = db.curStore
  const mine = S.sales.filter((s) => s.storeId === cur)
  const done = mine.filter((s) => s.status === "completed" && inR(s.at, r))
  const pay = { cash: 0, transfer: 0, card: 0, credit: 0 }
  const staff: Record<string, StaffStat> = {}
  const prods: Record<string, { name: string; qty: number; total: number; profit: number }> = {}
  const st = (id: string) => staff[id] || (staff[id] = { n: 0, total: 0, discount: 0, refunds: 0, acts: 0 })
  let sales = 0
  let cogs = 0
  let discount = 0
  let credit = 0
  for (const s of done) {
    sales += s.total
    discount += s.discount || 0
    cogs += sum(s.items, (i) => i.cost * i.qty)
    if (s.method === "credit") {
      pay.credit += s.owed || 0
      pay.cash += s.deposit || 0
      credit += s.owed || 0
    } else pay[s.method] += s.total
    const x = st(s.userId)
    x.n++
    x.total += s.total
    x.discount += s.discount || 0
    for (const i of s.items) {
      const p = prods[i.pid] || (prods[i.pid] = { name: i.name, qty: 0, total: 0, profit: 0 })
      p.qty += i.qty
      p.total += i.qty * i.price
      p.profit += i.qty * (i.price - i.cost)
    }
  }
  const refundList = mine.filter((s) => s.status === "refunded" && s.refund && inR(s.refund.at, r))
  const refunds = sum(refundList, "total")
  for (const s of refundList) st(s.refund!.by).refunds += s.total
  for (const a of S.activity.filter((a) => a.storeId === cur && inR(a.at, r) && a.userId)) st(a.userId!).acts++
  const profit = sales - cogs
  const expList = S.expenses.filter((e) => e.storeId === cur && inR(e.date + "T12:00:00", r))
  const exp = sum(expList, "amount")
  return {
    count: done.length,
    sales,
    cogs,
    discount,
    credit,
    pay,
    staff,
    prods,
    refundList,
    refunds,
    profit,
    expList,
    exp,
    net: profit - exp,
    moves: S.moves.filter((x) => x.storeId === cur && inR(x.at, r)),
    held: S.sales.filter((s) => s.storeId === cur && s.status === "held"),
    cancelled: S.activity.filter((a) => a.storeId === cur && a.action === "Sale cancelled" && inR(a.at, r)).length,
  }
}
export type Metrics = ReturnType<typeof metrics>
