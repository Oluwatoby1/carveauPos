export type Role = "owner" | "manager" | "cashier" | "stock"
export type Method = "cash" | "transfer" | "card" | "credit"
export type LossType = "damaged" | "missing" | "expired"
export type MoveType =
  | "opening"
  | "received"
  | "sale"
  | "refund"
  | LossType
  | "count"
  | "edit"
export type Level = "info" | "warn" | "error"

export interface User {
  id: string
  name: string
  /** owners sign in with this; see lib/auth.ts */
  email?: string
  /** staff sign in with this ID, such as IKEJA-4827; it never changes or moves to someone else */
  code?: string
  phone?: string
  role: Role
  /** the one store a staff ID works in; null for the owner */
  storeId: string | null
  active: boolean
  lastLogin?: string
}

export interface Store {
  id: string
  name: string
  address?: string
  phone?: string
  createdAt?: string
  /** closed by the owner: its staff cannot sign in and it cannot sell, but its records stay */
  closedAt?: string
}

export interface Category {
  id: string
  storeId: string
  name: string
}

export interface Product {
  id: string
  storeId: string
  name: string
  categoryId: string
  unit: string
  cost: number
  price: number
  qty: number
  low: number
  barcode?: string
  createdAt?: string
  archived?: boolean
}

export interface SaleItem {
  pid: string
  name: string
  unit: string
  qty: number
  price: number
  cost: number
}

export interface CartLine {
  pid: string
  qty: number
  price: number
}

export interface Cart {
  lines: CartLine[]
  discount: string
  dtype: "amt" | "pct"
  method: Method
  received: string
  customerId: string
  due: string
  deposit: string
  ref: string
  /** transfer: the money has been seen in the account */
  arrived?: boolean
  /** a discount up to this amount was approved through a request */
  approved?: { by: string; amount: number }
}

export interface Sale {
  id: string
  storeId: string
  no: number
  at: string
  userId: string
  items: SaleItem[]
  subtotal: number
  discount: number
  total: number
  method: Method
  status: "completed" | "refunded" | "held"
  customerId?: string | null
  approvedBy?: string
  received?: number
  change?: number
  ref?: string
  due?: string
  deposit?: number
  owed?: number
  refund?: { at: string; by: string; reason: string; approvedBy?: string }
  prints?: number
  /** transfers only: whether someone has seen the money arrive; older sales have none */
  transfer?: { status: "waiting" | "confirmed"; by?: string; at?: string }
  /** only on held sales */
  cart?: Cart
}

export interface Move {
  id: string
  storeId: string
  pid: string
  at: string
  userId: string
  type: MoveType
  qty: number
  after: number
  note?: string
  ref?: number
  approvedBy?: string
}

export interface Expense {
  id: string
  storeId: string
  date: string
  at: string
  amount: number
  category: string
  description: string
  userId: string
  image: string | null
  history: { at: string; by: string; change: string }[]
}

export interface Customer {
  id: string
  storeId: string
  name: string
  phone?: string
  address?: string
  note?: string
  createdAt?: string
}

export interface Repayment {
  id: string
  storeId: string
  customerId: string
  amount: number
  method: Method
  at: string
  userId: string
}

export interface Activity {
  id: string
  storeId: string | null
  at: string
  userId: string | null
  action: string
  detail: string
  reason?: string
  approvedBy?: string
}

export interface Change {
  f: string
  from: string
  to: string
}

export interface AuditEntry {
  id: string
  at: string
  userId: string | null
  storeId: string | null
  entity: string
  entityId: string | null
  action: string
  label: string
  changes: Change[]
  cause: string
  prev: string
  hash: string
}

export interface SysEntry {
  id: string
  at: string
  level: Level
  event: string
  detail: string
  userId: string | null
  storeId: string | null
  device: string
}

export interface CountRow {
  pid: string
  name: string
  /** counted minus system quantity */
  diff: number
}

/** a cashier or stock officer asking a manager or the owner to agree; see lib/approvals.ts */
export interface Approval {
  id: string
  storeId: string
  kind: "refund" | "discount" | "count"
  title: string
  reason: string
  at: string
  by: string
  status: "pending" | "approved" | "rejected" | "cancelled"
  amount?: number
  saleId?: string
  heldId?: string
  rows?: CountRow[]
  decidedBy?: string
  decidedAt?: string
  /** why it was rejected */
  note?: string
  /** the person who asked has been told the answer */
  seen?: boolean
}

export interface Settings {
  approve: { discount: boolean; refund: boolean; count: boolean }
  lowDefault: number
  printer: { paper: "80" | "58"; copies: number; auto: boolean }
}

export interface State {
  v: number
  sample?: boolean
  savedAt?: string
  business: { name: string; phone: string; footer: string }
  settings: Settings
  stores: Store[]
  users: User[]
  categories: Category[]
  products: Product[]
  sales: Sale[]
  moves: Move[]
  expenses: Expense[]
  customers: Customer[]
  repayments: Repayment[]
  approvals: Approval[]
  activity: Activity[]
  audit: AuditEntry[]
  syslog: SysEntry[]
  seq: Record<string, number>
}
