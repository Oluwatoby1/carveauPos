import * as React from "react"
import {
  ActivityIcon,
  ArchiveIcon,
  ChartColumnIcon,
  LayoutDashboardIcon,
  LogOutIcon,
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

import { SimpleSelect } from "@/components/common"
import { ThemeToggle } from "@/components/theme-toggle"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { Logo } from "@/views/login"
import { ROLES, type Permission } from "@/lib/constants"
import { initials } from "@/lib/format"
import { can, db, products, signOut, stockState, storeById, switchStore } from "@/lib/store"
import { href } from "@/lib/router"

export type ViewKey =
  | "dashboard" | "sell" | "sales" | "products" | "stock" | "expenses" | "customers"
  | "reports" | "activity" | "audit" | "syslog" | "staff" | "stores" | "settings"

export const VIEW_META: Record<ViewKey, { t: string; p: Permission; icon: LucideIcon }> = {
  dashboard: { t: "Dashboard", p: "dash", icon: LayoutDashboardIcon },
  sell: { t: "Checkout", p: "sell", icon: ShoppingCartIcon },
  sales: { t: "Sales", p: "sales", icon: ReceiptTextIcon },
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

const NAVGROUPS: [string, ViewKey[]][] = [
  ["Sell", ["dashboard", "sell", "sales"]],
  ["Inventory", ["products", "stock"]],
  ["Money", ["expenses", "customers", "reports"]],
  ["Records", ["activity", "audit", "syslog"]],
  ["Admin", ["staff", "stores", "settings"]],
]

/** closes the phone menu whenever the screen changes */
function CloseMobileOnNavigate({ view }: { view: string }) {
  const { setOpenMobile } = useSidebar()
  React.useEffect(() => setOpenMobile(false), [view, setOpenMobile])
  return null
}

export function AppShell({ view, children }: { view: ViewKey; children: React.ReactNode }) {
  const S = db.S
  const me = db.me!
  const alerts = products().filter((p) => stockState(p) !== "ok").length
  const groups = NAVGROUPS.map(([g, ks]) => [g, ks.filter((k) => can(VIEW_META[k].p))] as const).filter(([, ks]) => ks.length)

  return (
    <SidebarProvider>
      <CloseMobileOnNavigate view={view} />
      <Sidebar aria-label="Sections">
        <SidebarHeader>
          <div className="flex items-center gap-2 px-1 py-1.5">
            <Logo />
            <div className="flex min-w-0 flex-col leading-tight">
              <b className="truncate text-sm">{S.business.name}</b>
              <small className="truncate text-xs text-muted-foreground">Carveau · Founding plan</small>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          {groups.map(([g, ks]) => (
            <SidebarGroup key={g}>
              <SidebarGroupLabel>{g}</SidebarGroupLabel>
              <SidebarMenu>
                {ks.map((k) => {
                  const Icon = VIEW_META[k].icon
                  return (
                    <SidebarMenuItem key={k}>
                      <SidebarMenuButton asChild isActive={k === view}>
                        <a href={href(k)} aria-current={k === view ? "page" : undefined}>
                          <Icon />
                          <span>{VIEW_META[k].t}</span>
                        </a>
                      </SidebarMenuButton>
                      {k === "stock" && alerts > 0 && <SidebarMenuBadge title="Low or out of stock">{alerts}</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarContent>
        <SidebarFooter>
          <p className="px-2 text-xs text-muted-foreground" id="sync">
            {db.syncNote}
          </p>
          <div className="flex items-center gap-2 rounded-lg p-1.5">
            <Avatar className="size-8">
              <AvatarFallback>{initials(me.name)}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col leading-tight">
              <b className="truncate text-sm">{me.name}</b>
              <span className="truncate text-xs text-muted-foreground">{ROLES[me.role]}</span>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={signOut} title="Sign out" aria-label="Sign out" data-act="logout">
              <LogOutIcon />
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" aria-label="Open menu" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList>
              <BreadcrumbItem className="hidden truncate sm:inline-flex">{storeById(db.curStore)?.name || ""}</BreadcrumbItem>
              <BreadcrumbSeparator className="hidden sm:block" />
              <BreadcrumbItem>
                <BreadcrumbPage>{VIEW_META[view].t}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-center gap-2">
            {me.role === "owner" && S.stores.length > 1 && (
              <SimpleSelect label="Store" value={db.curStore} onChange={switchStore} options={S.stores.map((s) => [s.id, s.name])} />
            )}
            <ThemeToggle />
          </div>
        </header>
        {S.sample && can("settings") && (
          <Alert className="rounded-none border-x-0 border-t-0">
            <AlertDescription>
              Sample data is loaded so you can try everything. Clear it in{" "}
              <a className="underline underline-offset-4" href={href("settings")}>
                Settings
              </a>{" "}
              before real use.
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-1 flex-col gap-4 p-4 md:p-6" id="view">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
