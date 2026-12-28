import {
  ActivityIcon,
  ArchiveIcon,
  BadgeCheckIcon,
  ChartColumnIcon,
  LayoutDashboardIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  SlidersHorizontalIcon,
  SquareTerminalIcon,
  StoreIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react"
import type { Permission } from "./constants"
import type { User } from "./types"

/* Every screen: its URL (/key), title, permission and menu icon. */
export type ViewKey =
  | "dashboard" | "sell" | "sales" | "approvals" | "products" | "stock" | "expenses" | "customers"
  | "reports" | "activity" | "audit" | "syslog" | "staff" | "stores" | "settings"

export const VIEW_META: Record<ViewKey, { t: string; p: Permission; icon: LucideIcon }> = {
  dashboard: { t: "Dashboard", p: "dash", icon: LayoutDashboardIcon },
  sell: { t: "Checkout", p: "sell", icon: ShoppingCartIcon },
  sales: { t: "Sales", p: "sales", icon: ReceiptTextIcon },
  approvals: { t: "Approvals", p: "approvals", icon: BadgeCheckIcon },
  products: { t: "Products", p: "products", icon: PackageIcon },
  stock: { t: "Stock", p: "stock", icon: ArchiveIcon },
  expenses: { t: "Expenses", p: "expenses", icon: WalletIcon },
  customers: { t: "Customers", p: "customers", icon: UsersIcon },
  reports: { t: "Reports", p: "reports", icon: ChartColumnIcon },
  activity: { t: "Activity", p: "activity", icon: ActivityIcon },
  audit: { t: "Audit log", p: "audit", icon: ShieldCheckIcon },
  syslog: { t: "System log", p: "syslog", icon: SquareTerminalIcon },
  staff: { t: "Staff", p: "staff", icon: UserIcon },
  stores: { t: "Stores", p: "stores", icon: StoreIcon },
  settings: { t: "Settings", p: "settings", icon: SlidersHorizontalIcon },
}

export const isViewKey = (k: string | undefined): k is ViewKey => !!k && Object.hasOwn(VIEW_META, k)

const HOME: Record<User["role"], ViewKey> = { owner: "dashboard", manager: "dashboard", cashier: "sell", stock: "stock" }
/** where each role lands after signing in */
export const homePath = (role: User["role"]) => `/${HOME[role]}`
