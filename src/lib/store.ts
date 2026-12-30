import { useSyncExternalStore } from "react"
import { toast } from "sonner"
import { auditDiff, resetAuditBase } from "./audit"
import { APP_VERSION, CAN, LIMITS, ROLES, type Permission } from "./constants"
import { fmtT, inR, isFramed, now, phoneOK, round2, sum, todayKey, uid, type Range } from "./format"
import type { Activity, Level, Product, State, Store, SysEntry, User } from "./types"
import { resetScreens } from "./ui-state"

/* ---------- state ---------- */
/** the sample business; it keeps the storage key used before accounts existed */
export const DEMO_BIZ = "demo"
/** where a business's records are saved in this browser */
export const dataKey = (biz: string) => (biz === DEMO_BIZ ? "carveau-pos-v1" : `carveau-pos-v1:${biz}`)
const BIZ_KEY = "carveau-biz"
/** sign-in details, kept apart from the records; see auth.ts */
export const ACCOUNTS_KEY = "carveau-accounts-v2"
const ME_KEY = "carveau-me"
const STORE_KEY = "carveau-store"
const SYS_MAX = 1000

export const DEVICE = (() => {
  if (typeof window === "undefined") return "" // module is also loaded on the server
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
  /** id of the open business */
  biz: "",
  /** records of the open business; not set until someone signs in */
  S: null as unknown as State,
  me: null as User | null,
  curStore: "",
  syncNote: "Saved on this device",
  storageOk: true,
  syncOk: null as boolean | null,
  inCommit: false,
  /** make a user the signed-in one */
  setUser(u: User | null) {
    db.me = u
    ssSet(ME_KEY, u ? u.id : null)
    ssSet(BIZ_KEY, u ? db.biz : null)
  },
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
/** re-render the calling component whenever records or the session change.
    Every screen must call this: layouts do not re-render the page inside them. */
export const useStore = () => useSyncExternalStore(subscribe, () => version, () => 0)
let booted = false
/** true once boot() has restored the session; always false on the server */
export const useBooted = () => useSyncExternalStore(subscribe, () => booted, () => false)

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
function captureErrors() {
  window.addEventListener("error", (e) =>
    syslog("error", "Script error", `${e.message || "Unknown error"}${e.lineno ? " (line " + e.lineno + ")" : ""}`, true)
  )
  window.addEventListener("unhandledrejection", (e) =>
    syslog("error", "Unhandled error", (e.reason && (e.reason.message || String(e.reason))) || "Unknown", true)
  )
}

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
    const ok = lsSet(dataKey(db.biz), json)
    if (ok !== db.storageOk) {
      db.storageOk = ok
      syslog(ok ? "info" : "error", ok ? "Browser storage working again" : "Browser storage unavailable", ok ? "" : "Records are not being saved on this device. Check private browsing or free up space.")
      json = JSON.stringify(db.S)
      lsSet(dataKey(db.biz), json)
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

async function connectDB() {
  const biz = db.biz
  dbDoc = null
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
    const doc = remoteDb.doc(biz === DEMO_BIZ ? "pos/state" : `pos/${biz}`)
    const timer = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 10000))
    const remote = snapVal(await Promise.race([doc.get(), timer]))
    if (db.biz !== biz) return // someone signed in to another business meanwhile
    dbDoc = doc
    if (remote && remote.json && (!db.S.savedAt || (remote.at && remote.at > db.S.savedAt))) {
      db.S = migrate(JSON.parse(remote.json))
      lastJSON = remote.json
      lsSet(dataKey(db.biz), remote.json)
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
        if (db.biz !== biz || !v || !v.json || v.json === lastJSON || (db.S.savedAt && v.at && v.at <= db.S.savedAt)) return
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
  syncTabs()
  if (pendingRemote) {
    const j = pendingRemote
    pendingRemote = null
    applyRemote(j)
  }
}
function applyRemote(json: string) {
  db.S = migrate(JSON.parse(json))
  lsSet(dataKey(db.biz), json)
  resetAuditBase()
  refreshMe()
  syslog("info", "Records updated from another device")
  notify()
  toast("Updated from another device")
}
/** load records another tab of this browser has saved since; each tab has its own sign-in */
export function syncTabs() {
  const json = db.S && lsGet(dataKey(db.biz))
  if (!json) return
  const s = JSON.parse(json) as State
  if (!s.savedAt || (db.S.savedAt && s.savedAt <= db.S.savedAt)) return
  db.S = migrate(s as unknown as Record<string, unknown>)
  resetAuditBase()
  refreshMe()
  notify()
}
/** may use the app: active, and their store is not closed */
export const canWork = (u: User) => u.active && (u.role === "owner" || !storeById(u.storeId)?.closedAt)
export function refreshMe() {
  if (db.me) {
    const id = db.me.id
    db.me = db.S.users.find((u) => u.id === id && canWork(u)) || null
    if (!db.me) db.setUser(null)
  }
}

export function migrate(s: Partial<State> & Record<string, unknown>): State {
  const st = s as State
  st.settings = Object.assign({ approve: { discount: true, refund: true, count: true }, lowDefault: 5 }, st.settings || {})
  st.settings.approve = Object.assign({ discount: true, refund: true, count: true }, st.settings.approve)
  st.settings.printer = Object.assign({ paper: "80", copies: 1, auto: false }, st.settings.printer)
  for (const k of ["stores", "users", "categories", "products", "sales", "moves", "expenses", "customers", "repayments", "approvals", "activity", "audit", "syslog"] as const)
    (st as unknown as Record<string, unknown[]>)[k] = (st[k] as unknown[]) || []
  st.seq = st.seq || {}
  return st
}

/* ---------- session ---------- */
const ownerStore = () => {
  const saved = lsGet(STORE_KEY)
  return db.S.stores.find((s) => s.id === saved) ? (saved as string) : (openStores()[0] ?? db.S.stores[0])?.id || ""
}
export function signIn(u: User) {
  resetScreens()
  db.setUser(u)
  u.lastLogin = now()
  db.curStore = u.role === "owner" ? ownerStore() : u.storeId || ""
  log("Signed in", ROLES[u.role], { storeId: db.curStore })
  syslog("info", "Session started", `${u.name} · ${ROLES[u.role]}`)
  commit()
  connectDB()
}
export function signOut() {
  if (db.me) {
    log("Signed out", "")
    syslog("info", "Session ended", db.me.name)
    commit()
  }
  db.setUser(null)
  resetScreens()
  notify()
}
export function switchStore(id: string) {
  db.curStore = id
  lsSet(STORE_KEY, id)
  resetScreens()
  notify()
}
/** make a business's records the open ones */
function setRecords(biz: string, s: State) {
  db.biz = biz
  db.S = s
  db.S.syslog.push(...sysQueue)
  sysQueue = []
  resetAuditBase()
}
/** load a saved business; false when its records are not in this browser */
export function openBusiness(biz: string) {
  let saved: State | null = null
  try {
    saved = JSON.parse(lsGet(dataKey(biz)) || "null")
  } catch {
    /* unreadable */
  }
  if (!saved?.users) return false
  setRecords(biz, migrate(saved as unknown as Record<string, unknown>))
  return true
}
/** open a brand-new business; the first commit() saves it */
export const createBusiness = (biz: string, s: State) => setRecords(biz, s)

/** restore the session after a refresh; runs once, in the browser */
export function boot() {
  if (booted) return
  booted = true
  captureErrors()
  window.addEventListener("storage", (e) => {
    // dialogs hold on to records, so wait until they close; see flushPendingRemote()
    if (db.S && e.key === dataKey(db.biz) && !isModalOpen()) syncTabs()
  })
  const biz = ssGet(BIZ_KEY)
  const mid = ssGet(ME_KEY)
  // a session from before staff IDs existed has to sign in again
  if (biz && mid && lsGet(ACCOUNTS_KEY) && openBusiness(biz)) {
    const u = db.S.users.find((x) => x.id === mid && canWork(x))
    if (u) {
      db.me = u
      db.curStore = u.role === "owner" ? ownerStore() : u.storeId || ""
      const kb = Math.round(JSON.stringify(db.S).length / 1024)
      syslog("info", "App started", `Version ${APP_VERSION} · ${kb} KB of records · ${isFramed() ? "inside a viewer" : "own browser tab"}`)
      if (kb > 3000) syslog("warn", "Records are getting large", `${kb} KB: consider exporting and archiving old data`)
      connectDB()
    }
  }
  notify()
}

/** add a store to the open business; false when the plan is full */
export function addStore(d: { name: string; address: string; phone: string }) {
  if (openStores().length >= LIMITS.stores) return false
  const s: Store = { id: uid(), createdAt: now(), name: d.name.trim(), address: d.address.trim(), phone: d.phone.trim() }
  db.S.stores.push(s)
  db.S.seq[s.id] = 0
  if (!db.curStore) db.curStore = s.id
  log("Store added", s.name, { storeId: s.id })
  commit()
  return true
}

/** stops the store selling and its staff signing in; nothing is deleted. Returns why not, or "" */
export function closeStore(id: string, reason: string) {
  syncTabs()
  const s = storeById(id)
  if (!s || s.closedAt || !can("stores")) return "This store cannot be closed"
  s.closedAt = now()
  log("Store closed", s.name, { storeId: id, reason })
  commit()
  return ""
}
/** returns why not, or "" */
export function reopenStore(id: string) {
  syncTabs()
  const s = storeById(id)
  if (!s?.closedAt || !can("stores")) return "This store cannot be reopened"
  if (openStores().length >= LIMITS.stores) return `Your plan allows ${LIMITS.stores} open stores`
  const staff = db.S.users.filter((u) => u.active && u.storeId === id).length
  if (staffCount() + staff > LIMITS.staff) return `Its ${staff} staff would take you over the plan limit of ${LIMITS.staff}. Deactivate some first.`
  delete s.closedAt
  log("Store reopened", s.name, { storeId: id })
  commit()
  return ""
}

/* ---------- lookups ---------- */
export const can = (p: Permission) => !!db.me && CAN[db.me.role].includes(p)
export const user = (id?: string | null) => db.S.users.find((u) => u.id === id)
export const uname = (id?: string | null) => user(id)?.name || "—"
export const prod = (id?: string) => db.S.products.find((p) => p.id === id)
export const storeById = (id?: string | null) => db.S.stores.find((s) => s.id === id)
export const openStores = () => db.S.stores.filter((s) => !s.closedAt)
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
/** staff who count towards the plan: not the deactivated, nor those of closed stores */
export const staffCount = () => db.S.users.filter((u) => u.role !== "owner" && canWork(u)).length

/** change a record in place (records are plain objects inside db.S); call commit() after */
export function update<T extends object>(rec: T, p: Partial<T>) {
  Object.assign(rec, p)
}
/** take a held sale off the list (resumed or cancelled) */
/** held sales of the open store; cashiers see only their own */
export const heldSales = () =>
  db.S.sales.filter((s) => s.storeId === db.curStore && s.status === "held" && (can("allsales") || s.userId === db.me?.id))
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
  let unconfirmed = 0
  for (const s of done) {
    sales += s.total
    discount += s.discount || 0
    if (s.transfer?.status === "waiting") unconfirmed += s.total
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
    /** part of the transfers: money nobody has seen arrive yet */
    unconfirmed,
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
