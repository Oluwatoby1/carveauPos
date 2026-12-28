/* Accounts: business sign-up, and email sign-in for owners and staff.

   This is a stand-in until the backend exists. Accounts live in this browser only, so
   nobody can sign in from another device, and no emails are sent. When the API is ready,
   replace the bodies of signUp, login, saveAccount and syncAccounts with calls to it. */
import { seed } from "./seed"
import { uid } from "./format"
import { homePath } from "./screens"
import { DEMO_BIZ, createBusiness, dataKey, db, log, lsGet, lsSet, migrate, openBusiness, signIn, syslog } from "./store"
import type { State, User } from "./types"

const ACCOUNTS_KEY = "carveau-accounts"
export const MIN_PASSWORD = 8

/** kept apart from the business records, so passwords never reach backups or the audit log */
interface Account {
  email: string
  biz: string
  userId: string
  salt: string
  hash: string
}

/** an error whose message can be shown to the user */
export class AuthError extends Error {}

export const DEMO_PASSWORD = "demo1234"
export const DEMO: { id: string; email: string; label: string }[] = [
  { id: "u1", email: "owner@bammy.test", label: "Owner" },
  { id: "u2", email: "manager@bammy.test", label: "Manager" },
  { id: "u3", email: "cashier@bammy.test", label: "Cashier" },
  { id: "u4", email: "stock@bammy.test", label: "Stock officer" },
]

export const cleanEmail = (e: string) => e.trim().toLowerCase()
export const emailOK = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail(e))

function read(): Account[] {
  try {
    return JSON.parse(lsGet(ACCOUNTS_KEY) || "[]")
  } catch {
    return []
  }
}
function write(list: Account[]) {
  if (!lsSet(ACCOUNTS_KEY, JSON.stringify(list))) throw new AuthError("Browser storage is off or full, so the account could not be saved")
}

async function hashPassword(password: string, salt: string) {
  if (!globalThis.crypto?.subtle) throw new AuthError("Sign-in needs a secure address. Open the app over https or on localhost.")
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100_000 }, key, 256)
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("")
}
async function newAccount(email: string, biz: string, userId: string, password: string): Promise<Account> {
  const salt = uid() + uid()
  return { email: cleanEmail(email), biz, userId, salt, hash: await hashPassword(password, salt) }
}

/* ---------- demo business ---------- */
let demoReady: Promise<void> | null = null
/** gives the sample business (or records saved before email sign-in existed) its accounts */
function ensureDemo() {
  demoReady ??= createDemo().catch((e) => {
    demoReady = null
    throw e
  })
  return demoReady
}
async function createDemo() {
  if (read().some((a) => a.biz === DEMO_BIZ)) return
  let s: State | null = null
  try {
    s = JSON.parse(lsGet(dataKey(DEMO_BIZ)) || "null")
  } catch {
    /* unreadable: start from the sample */
  }
  s = s?.users ? migrate(s as unknown as Record<string, unknown>) : seed()
  for (const u of s.users) u.email ||= u.role === "owner" ? DEMO[0].email : DEMO.find((d) => d.id === u.id)?.email
  const made = await Promise.all(s.users.filter((u) => u.email).map((u) => newAccount(u.email!, DEMO_BIZ, u.id, DEMO_PASSWORD)))
  lsSet(dataKey(DEMO_BIZ), JSON.stringify(s))
  write([...read(), ...made])
}
/** demo sign-ins that still exist (clearing the sample data removes its staff) */
export function demoAccounts() {
  const demo = read().filter((a) => a.biz === DEMO_BIZ)
  return demo.length ? DEMO.filter((d) => demo.some((a) => a.email === d.email)) : DEMO
}

/* ---------- sign-up and sign-in ---------- */
export async function signUp(f: { business: string; name: string; email: string; password: string; pin: string }) {
  await ensureDemo()
  const email = cleanEmail(f.email)
  const biz = uid()
  const owner: User = { id: uid(), name: f.name.trim(), email, phone: "", role: "owner", storeId: null, pin: f.pin, active: true }
  const account = await newAccount(email, biz, owner.id, f.password)
  const list = read()
  if (list.some((a) => a.email === email)) throw new AuthError("An account with this email already exists. Sign in instead.")
  write([...list, account])
  createBusiness(biz, migrate({ v: 1, business: { name: f.business.trim(), phone: "", footer: "Thank you for shopping with us!" }, users: [owner] }))
  log("Business account created", f.business.trim(), { storeId: null })
  signIn(owner)
}

export async function login(email: string, password: string) {
  await ensureDemo()
  const a = read().find((x) => x.email === cleanEmail(email))
  // hash even when the email is unknown, so both failures look the same
  const hash = await hashPassword(password, a?.salt ?? "none")
  if (!a) throw new AuthError("Wrong email or password")
  if (!openBusiness(a.biz)) throw new AuthError("This business's records are missing from this browser")
  const u = db.S.users.find((x) => x.id === a.userId)
  if (hash !== a.hash || !u) {
    syslog("warn", "Failed sign-in", `Wrong password for ${a.email}`, true)
    throw new AuthError("Wrong email or password")
  }
  if (!u.active) {
    syslog("warn", "Failed sign-in", `${a.email} is deactivated`, true)
    throw new AuthError("This account is deactivated. Ask the business owner to turn it back on.")
  }
  signIn(u)
}

/** where a signed-in user starts; a new business adds its first store before anything else */
export const landingPath = () => (db.S.stores.length ? homePath(db.me!.role) : "/onboarding")

/* ---------- managing accounts of the open business ---------- */
export const hasAccount = (userId: string) => read().some((a) => a.biz === db.biz && a.userId === userId)

/** create or change a person's sign-in; an empty password keeps the current one */
export async function saveAccount(userId: string, email: string, password: string) {
  const biz = db.biz
  const made = password ? await newAccount(email, biz, userId, password) : null
  const list = read()
  const mine = (a: Account) => a.biz === biz && a.userId === userId
  if (list.some((a) => a.email === cleanEmail(email) && !mine(a))) throw new AuthError("That email is already used by another account")
  const old = list.find(mine)
  if (!made && !old) throw new AuthError("Set a password for this person")
  write([...list.filter((a) => !mine(a)), made ?? { ...old!, email: cleanEmail(email) }])
}

/** after records are replaced: drop sign-ins of people who are gone, and re-link the rest */
export function syncAccounts() {
  const list = read()
  for (const u of db.S.users) if (u.email && list.some((a) => a.email === u.email && a.biz !== db.biz)) u.email = undefined
  write(
    list.flatMap((a) => {
      if (a.biz !== db.biz) return [a]
      const u = db.S.users.find((x) => x.email === a.email)
      return u ? [{ ...a, userId: u.id }] : []
    })
  )
}

/** swap in a backup or the sample; the signed-in owner stays the owner */
export function replaceRecords(next: State) {
  const me = db.me!
  let owner = next.users.find((u) => u.role === "owner")
  if (!owner) next.users.unshift((owner = { ...me }))
  Object.assign(owner, { name: me.name, email: me.email, phone: me.phone, pin: me.pin, active: true })
  db.S = next
  db.setUser(owner)
  if (!next.stores.some((s) => s.id === db.curStore)) db.curStore = next.stores[0]?.id || ""
  syncAccounts()
}
