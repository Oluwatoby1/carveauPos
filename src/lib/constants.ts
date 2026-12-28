import type { LossType, Method, MoveType, Role } from "./types"

export const APP_NAME = "CarveauPOS"
export const APP_VERSION = "2.0.0"

export const ROLES: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  stock: "Stock Officer",
}

export type Permission =
  | "dash"
  | "sell"
  | "sales"
  | "allsales"
  | "products"
  | "editProducts"
  | "stock"
  | "expenses"
  | "customers"
  | "reports"
  | "activity"
  | "audit"
  | "syslog"
  | "staff"
  | "stores"
  | "settings"
  | "approve"
  | "approvals"
  | "discount"

export const CAN: Record<Role, Permission[]> = {
  owner: ["dash", "sell", "sales", "allsales", "approvals", "products", "editProducts", "stock", "expenses", "customers", "reports", "activity", "audit", "syslog", "staff", "stores", "settings", "approve", "discount"],
  manager: ["dash", "sell", "sales", "allsales", "approvals", "products", "editProducts", "stock", "expenses", "customers", "reports", "activity", "approve", "discount"],
  cashier: ["sell", "sales", "approvals", "customers", "discount"],
  stock: ["products", "stock", "approvals"],
}

export const UNITS = ["piece", "pack", "carton", "bottle", "bag", "sachet", "tin", "dozen", "kg", "litre"]
export const EXP_CATS = ["Transport", "Generator & fuel", "Electricity", "Rent", "Staff welfare", "Repairs", "Cleaning", "Supplies", "Security", "Other"]
export const METHODS: Record<Method, string> = { cash: "Cash", transfer: "Transfer", card: "Card (POS)", credit: "Credit" }
export const LOSS: Record<LossType, string> = { damaged: "Damaged", missing: "Missing", expired: "Expired" }
export const MOVE: Record<MoveType, string> = {
  opening: "Opening stock",
  received: "Stock received",
  sale: "Sold",
  refund: "Refund returned",
  damaged: "Damaged",
  missing: "Missing",
  expired: "Expired",
  count: "Count adjustment",
  edit: "Manual edit",
}
export const LIMITS = { stores: 5, staff: 15 }

export type PeriodKind = "today" | "yesterday" | "week" | "month" | "lastmonth" | "custom" | "all"
export const PERIODS: [PeriodKind, string][] = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["week", "Last 7 days"],
  ["month", "This month"],
  ["lastmonth", "Last month"],
  ["custom", "Custom dates"],
]
