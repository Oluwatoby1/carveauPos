/* Accounts. Owners sign in with an email and password. Staff sign in with a staff ID and
   a 4-digit PIN; one ID belongs to one person in one store.

   This is a stand-in until the backend exists: accounts live in this browser only. When the
   API is ready, replace the function bodies here with calls to it. The rules (hashing, the
   5-try lock, unique IDs, permission checks) must then be enforced by the server. */
import { LIMITS } from "./constants"
import { uid } from "./format"
import { homePath } from "./screens"
import { seed } from "./seed"
import { ACCOUNTS_KEY, DEMO_BIZ, can, canWork, commit, createBusiness, dataKey, db, log, lsGet, lsSet, migrate, openBusiness, signIn, staffCount, storeById, syncTabs, syslog } from "./store"
import type { State, User } from "./types"

const OLD_ACCOUNTS_KEY = "carveau-accounts" // everyone signed in by email
export const MIN_PASSWORD = 8
export const MAX_TRIES = 5
export const LOCK_MINUTES = 15

interface Tries {
  n: number
  /** locked until this time (ms) */
  until: number
}
/** kept apart from the business records, so secrets never reach backups or the audit log */
interface Account {
  /** the email, or the staff ID without its dash; unique across all businesses */
  key: string
  biz: string
  userId: string
  salt: string
  /** an owner's password, or a staff member's PIN */
  hash: string
  /** owners only: the PIN they approve with */
  pinHash?: string
  /** the PIN was generated, so its holder must choose their own */
  temp?: boolean
  /** wrong tries; approvals are counted apart so a till cannot lock a manager out of signing in */
  login?: Tries
  approve?: Tries
}

/** an error whose message can be shown to the user */
export class AuthError extends Error {}

const DEMO_PASSWORD = "demo1234"
const DEMO_OWNER = "owner@bammy.test"
const DEMO_STAFF: Record<string, { code: string; pin: string }> = {
  u2: { code: "IKEJA-1001", pin: "2222" },
  u3: { code: "IKEJA-1002", pin: "3333" },
  u4: { code: "IKEJA-1003", pin: "4444" },
  u5: { code: "YABA-2001", pin: "5555" },
}
const DEMO = [
  { id: "u1", label: "Owner", login: DEMO_OWNER, secret: DEMO_PASSWORD },
  { id: "u2", label: "Manager", login: DEMO_STAFF.u2.code, secret: DEMO_STAFF.u2.pin },
  { id: "u3", label: "Cashier", login: DEMO_STAFF.u3.code, secret: DEMO_STAFF.u3.pin },
  { id: "u4", label: "Stock officer", login: DEMO_STAFF.u4.code, secret: DEMO_STAFF.u4.pin },
]

export const cleanEmail = (e: string) => e.trim().toLowerCase()
export const emailOK = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail(e))
const codeKey = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "")
/** why a chosen PIN is not acceptable, or "" */
export const pinProblem = (p: string) =>
  !/^\d{4}$/.test(p) ? "The PIN must be 4 digits" : /^(\d)\1{3}$/.test(p) || p === "1234" ? "That PIN is too easy to guess" : ""

/* ---------- storage ---------- */
function parse<T>(json: string | null, empty: T): T {
  try {
    return (JSON.parse(json || "null") as T) ?? empty
  } catch {
    return empty
  }
}
const read = () => parse<Account[]>(lsGet(ACCOUNTS_KEY), [])
function write(list: Account[]) {
  if (!lsSet(ACCOUNTS_KEY, JSON.stringify(list))) throw new AuthError("Browser storage is off or full, so the account could not be saved")
}
const patch = (key: string, p: Partial<Account>) => write(read().map((a) => (a.key === key ? { ...a, ...p } : a)))
const accountOf = (userId: string) => read().find((a) => a.biz === db.biz && a.userId === userId)

async function hashSecret(secret: string, salt: string) {
  if (!globalThis.crypto?.subtle) throw new AuthError("Sign-in needs a secure address. Open the app over https or on localhost.")
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100_000 }, key, 256)
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("")
}
const newSalt = () => uid() + uid()

/* ---------- wrong tries ---------- */
const isLocked = (t?: Tries) => !!t && t.until > Date.now()
function countWrong(key: string, kind: "login" | "approve") {
  const old = read().find((a) => a.key === key)?.[kind]
  const n = (old && !(old.until && old.until <= Date.now()) ? old.n : 0) + 1
  const locked = n >= MAX_TRIES
  patch(key, { [kind]: { n, until: locked ? Date.now() + LOCK_MINUTES * 60_000 : 0 } })
  return locked
}

/* ---------- staff IDs and PINs ---------- */
const digits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10_000).padStart(4, "0")
/** store name plus random digits, such as IKEJA-4827; unique across every business */
function newCode(storeName: string, taken: Set<string>) {
  const word = storeName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().split(/\s+/)[0]
  const prefix = codeKey(word).slice(0, 8) || "STORE"
  for (;;) {
    const code = `${prefix}-${digits()}`
    if (!taken.has(codeKey(code))) return code
  }
}
const takenCodes = (s: State = db.S) => new Set([...read().map((a) => a.key), ...s.users.flatMap((u) => (u.code ? [codeKey(u.code)] : []))])
function randomPin(): string {
  const p = digits()
  return pinProblem(p) ? randomPin() : p
}

/* ---------- first use: demo business, and records from older versions ---------- */
let ready: Promise<void> | null = null
function ensureReady() {
  ready ??= prepare().catch((e) => {
    ready = null
    throw e
  })
  return ready
}
type OldUser = User & { pin?: string }
async function prepare() {
  if (read().length) return
  const old = parse<{ email: string; biz: string; userId: string; salt: string; hash: string }[]>(lsGet(OLD_ACCOUNTS_KEY), [])
  const made: Account[] = []
  for (const biz of new Set([DEMO_BIZ, ...old.map((a) => a.biz)])) {
    const saved = parse<State | null>(lsGet(dataKey(biz)), null)
    if (!saved?.users && biz !== DEMO_BIZ) continue
    const s = saved?.users ? migrate(saved as unknown as Record<string, unknown>) : seed()
    for (const u of s.users as OldUser[]) {
      const demo = biz === DEMO_BIZ ? DEMO_STAFF[u.id] : undefined
      if (u.role === "owner") {
        const was = old.find((a) => a.biz === biz && a.userId === u.id)
        const salt = was?.salt ?? newSalt()
        const pin = u.pin || (biz === DEMO_BIZ ? "1234" : "")
        u.email = was?.email ?? DEMO_OWNER
        made.push({ key: u.email, biz, userId: u.id, salt, hash: was?.hash ?? (await hashSecret(DEMO_PASSWORD, salt)), pinHash: pin ? await hashSecret(pin, salt) : undefined })
      } else {
        // staff used to have an email; now they need an ID, and a PIN from the owner
        delete u.email
        u.code ||= demo?.code ?? newCode(s.stores.find((x) => x.id === u.storeId)?.name || "", takenCodes(s))
        if (demo) {
          const salt = newSalt()
          made.push({ key: codeKey(u.code), biz, userId: u.id, salt, hash: await hashSecret(demo.pin, salt) })
        }
      }
      delete u.pin
    }
    lsSet(dataKey(biz), JSON.stringify(s))
  }
  write(made)
  try {
    localStorage.removeItem(OLD_ACCOUNTS_KEY)
  } catch {
    /* ignore */
  }
}
/** demo sign-ins that still exist (clearing the sample data removes its staff) */
export function demoAccounts() {
  const demo = read().filter((a) => a.biz === DEMO_BIZ)
  return demo.length ? DEMO.filter((d) => demo.some((a) => a.key === d.login || a.key === codeKey(d.login))) : DEMO
}

/* ---------- sign-up and sign-in ---------- */
export async function signUp(f: { business: string; name: string; email: string; password: string; pin: string }) {
  await ensureReady()
  const email = cleanEmail(f.email)
  const biz = uid()
  const owner: User = { id: uid(), name: f.name.trim(), email, phone: "", role: "owner", storeId: null, active: true }
  const salt = newSalt()
  const [hash, pinHash] = await Promise.all([hashSecret(f.password, salt), hashSecret(f.pin, salt)])
  const list = read()
  if (list.some((a) => a.key === email)) throw new AuthError("An account with this email already exists. Sign in instead.")
  write([...list, { key: email, biz, userId: owner.id, salt, hash, pinHash }])
  createBusiness(biz, migrate({ v: 1, business: { name: f.business.trim(), phone: "", footer: "Thank you for shopping with us!" }, users: [owner] }))
  log("Business account created", f.business.trim(), { storeId: null })
  signIn(owner)
}

/** `id` is an owner's email or a staff ID; `secret` is the password or PIN */
export async function login(id: string, secret: string) {
  await ensureReady()
  const byEmail = id.includes("@")
  const wrong = byEmail ? "Wrong email or password" : "Wrong staff ID or PIN"
  const lockedText = `Too many wrong tries. Wait ${LOCK_MINUTES} minutes${byEmail ? "" : ", or ask the owner to reset your PIN"}.`
  const a = read().find((x) => x.key === (byEmail ? cleanEmail(id) : codeKey(id)))
  if (a && isLocked(a.login)) throw new AuthError(lockedText)
  // hash even when the account is unknown, so both failures take as long
  const hash = await hashSecret(secret, a?.salt ?? "none")
  if (!a) throw new AuthError(wrong)
  if (!openBusiness(a.biz)) throw new AuthError("This business's records are missing from this browser")
  const u = db.S.users.find((x) => x.id === a.userId)
  if (hash !== a.hash || !u) {
    const locked = countWrong(a.key, "login")
    const who = u?.code ?? a.key
    syslog("warn", locked ? "Sign-in locked" : "Failed sign-in", locked ? `${who}: ${MAX_TRIES} wrong tries` : `Wrong ${byEmail ? "password" : "PIN"} for ${who}`, true)
    throw new AuthError(locked ? lockedText : wrong)
  }
  if (!u.active) {
    syslog("warn", "Failed sign-in", `${u.code} is deactivated`, true)
    throw new AuthError("This staff ID is deactivated. Ask the owner to turn it back on.")
  }
  if (!canWork(u)) {
    syslog("warn", "Failed sign-in", `${u.code}: the store is closed`, true)
    throw new AuthError("This store is closed. Speak to the owner.")
  }
  patch(a.key, { login: undefined })
  signIn(u)
}

/** true while a staff member still has the PIN the app generated */
export const mustChangePin = (u: User) => u.role !== "owner" && !!accountOf(u.id)?.temp

/** where a signed-in user starts */
export const landingPath = () => (db.S.stores.length ? homePath(db.me!.role) : "/onboarding")

/* ---------- forgotten password (screens only) ----------
   The backend must email a link with a one-time code that expires, then check that code before
   changing anything. Until then these do nothing: without the email, anyone could take over an account. */
/** never say whether the email has an account */
export async function requestPasswordReset(email: string) {
  if (!emailOK(email)) throw new AuthError("Enter a valid email address")
}
export async function resetForgottenPassword(password: string, again: string) {
  if (password.length < MIN_PASSWORD) throw new AuthError(`Use a password of at least ${MIN_PASSWORD} characters`)
  if (password !== again) throw new AuthError("The two passwords are not the same")
}

/* ---------- staff accounts, managed by the owner ---------- */
export type SignInState = "none" | "temp" | "locked" | "ready"
export function signInState(u: User): SignInState {
  const a = accountOf(u.id)
  return !a ? "none" : isLocked(a.login) ? "locked" : a.temp ? "temp" : "ready"
}
/** a new staff member of the open store, with a generated ID; call resetPin() next */
export function addStaff(f: { name: string; phone: string; role: User["role"] }) {
  const store = storeById(db.curStore)!
  const u: User = { id: uid(), name: f.name.trim(), phone: f.phone.trim(), role: f.role, storeId: store.id, code: newCode(store.name, takenCodes()), active: true }
  db.S.users.push(u)
  return u
}
/** only the owner can stop a staff ID from working, or turn it back on */
export function setStaffActive(id: string, active: boolean, reason = "") {
  syncTabs()
  const u = db.S.users.find((x) => x.id === id)
  if (!u || u.role === "owner" || !can("staff")) throw new AuthError("Only the owner can do this")
  if (active && !u.active && !storeById(u.storeId)?.closedAt && staffCount() >= LIMITS.staff) throw new AuthError(`Your plan allows ${LIMITS.staff} active staff`)
  u.active = active
  log(active ? "Staff reactivated" : "Staff deactivated", `${u.name} · ${u.code}`, { storeId: u.storeId, reason })
  commit()
}
/** give a staff member a new temporary PIN and unlock their ID; returns the PIN, to show once */
export async function resetPin(u: User) {
  const pin = randomPin()
  const salt = newSalt()
  const hash = await hashSecret(pin, salt)
  const mine = (a: Account) => a.biz === db.biz && a.userId === u.id
  write([...read().filter((a) => !mine(a)), { key: codeKey(u.code!), biz: db.biz, userId: u.id, salt, hash, temp: true }])
  return pin
}

/* ---------- your own account ---------- */
/** staff choose their own PIN; the current one is needed unless it was generated */
export async function changePin(current: string, next: string) {
  const a = accountOf(db.me!.id)
  if (!a) throw new AuthError("Ask the owner to reset your PIN")
  const problem = pinProblem(next)
  if (problem) throw new AuthError(problem)
  if (!a.temp && (await hashSecret(current, a.salt)) !== a.hash) throw new AuthError("Your current PIN is wrong")
  if ((await hashSecret(next, a.salt)) === a.hash) throw new AuthError("Choose a PIN different from the current one")
  const salt = newSalt()
  patch(a.key, { salt, hash: await hashSecret(next, salt), temp: false, approve: undefined })
  log("PIN changed", db.me!.name, { storeId: db.me!.storeId })
  commit()
}
/** owners change their email, password or approval PIN; empty fields stay as they are */
export async function updateOwner(f: { email: string; current: string; password: string; pin: string }) {
  const me = db.me!
  const a = accountOf(me.id)!
  const email = cleanEmail(f.email)
  if (!emailOK(email)) throw new AuthError("Enter a valid email address")
  if (f.password && f.password.length < MIN_PASSWORD) throw new AuthError(`Use a password of at least ${MIN_PASSWORD} characters`)
  const problem = f.pin && pinProblem(f.pin)
  if (problem) throw new AuthError(problem)
  if ((await hashSecret(f.current, a.salt)) !== a.hash) throw new AuthError("Your current password is wrong")
  if (email !== a.key && read().some((x) => x.key === email)) throw new AuthError("That email is already used by another account")
  const next: Partial<Account> = { key: email }
  if (f.pin) Object.assign(next, { pinHash: await hashSecret(f.pin, a.salt), approve: undefined })
  if (f.password) next.hash = await hashSecret(f.password, a.salt)
  patch(a.key, next)
  me.email = email
  log("Owner account changed", [email !== a.key && "email", f.password && "password", f.pin && "approval PIN"].filter(Boolean).join(", ") || "no change", { storeId: null })
  commit()
}

/* ---------- approving with a PIN on someone else's screen ---------- */
/** people who can type a PIN to approve something in the open store; managers first */
export function approvers() {
  const ok = (u: User) => {
    const a = accountOf(u.id)
    return u.active && !!a && (u.role === "owner" ? !!a.pinHash : u.role === "manager" && u.storeId === db.curStore && !a.temp)
  }
  return db.S.users.filter(ok).sort((a, b) => Number(a.role === "owner") - Number(b.role === "owner"))
}
export async function checkApprovalPin(u: User, pin: string) {
  const a = accountOf(u.id)
  if (!a) throw new AuthError("This person has no PIN")
  const lockedText = `Too many wrong PINs for ${u.name}. Wait ${LOCK_MINUTES} minutes, or send a request instead.`
  if (isLocked(a.approve)) throw new AuthError(lockedText)
  if ((await hashSecret(pin, a.salt)) !== (u.role === "owner" ? a.pinHash : a.hash)) throw new AuthError(countWrong(a.key, "approve") ? lockedText : `Wrong PIN for ${u.name}`)
  if (a.approve) patch(a.key, { approve: undefined })
}

/* ---------- replacing records ---------- */
/** drop sign-ins of people who are gone, re-link the rest, and give everyone a free ID */
export function syncAccounts() {
  const list = read()
  const taken = takenCodes()
  for (const u of db.S.users as OldUser[]) {
    delete u.pin
    if (u.role === "owner") continue
    delete u.email
    if (u.code && !list.some((a) => a.key === codeKey(u.code!) && a.biz !== db.biz)) continue
    u.code = newCode(storeById(u.storeId)?.name || "", taken)
    taken.add(codeKey(u.code))
  }
  write(
    list.flatMap((a) => {
      if (a.biz !== db.biz) return [a]
      const u = db.S.users.find((x) => (x.role === "owner" ? x.email : codeKey(x.code!)) === a.key)
      return u ? [{ ...a, userId: u.id }] : []
    })
  )
}
/** swap in a backup or the sample; the signed-in owner stays the owner */
export function replaceRecords(next: State) {
  const me = db.me!
  let owner = next.users.find((u) => u.role === "owner")
  if (!owner) next.users.unshift((owner = { ...me }))
  Object.assign(owner, { name: me.name, email: me.email, phone: me.phone, active: true })
  db.S = next
  db.setUser(owner)
  if (!next.stores.some((s) => s.id === db.curStore)) db.curStore = next.stores[0]?.id || ""
  syncAccounts()
}
