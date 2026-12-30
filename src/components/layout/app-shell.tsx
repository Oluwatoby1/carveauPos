"use client"
import * as React from "react"
import Link from "next/link"
import { LogOutIcon } from "lucide-react"
import { SimpleSelect } from "@/components/shared/common"
import { ThemeToggle } from "@/components/layout/theme-toggle"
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
import { ApprovalAlerts } from "@/components/layout/approval-alerts"
import { FirstPin, openProfile } from "@/components/layout/profile"
import { Logo } from "@/components/layout/logo"
import { openStore } from "@/components/shared/open-store"
import { requests, toDecide } from "@/lib/approvals"
import { mustChangePin } from "@/lib/auth"
import { APP_NAME, ROLES } from "@/lib/constants"
import { waitingTransfers } from "@/lib/transfers"
import { initials } from "@/lib/format"
import { settingsTab } from "@/lib/ui-state"
import { can, db, products, signOut, stockState, storeById } from "@/lib/store"
import { VIEW_META, type ViewKey } from "@/lib/screens"

const NAVGROUPS: [string, ViewKey[]][] = [
  ["Daily work", ["dashboard", "sell", "sales", "approvals"]],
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
  const waiting = can("approve") ? toDecide().length : requests().filter((a) => a.status === "pending").length
  const transfers = waitingTransfers().length
  const store = storeById(db.curStore)
  const groups = NAVGROUPS.map(([g, ks]) => [g, ks.filter((k) => can(VIEW_META[k].p))] as const).filter(([, ks]) => ks.length)

  const who = (
    <>
      <Avatar className="size-8">
        <AvatarFallback>{initials(me.name)}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <b className="truncate text-sm">{me.name}</b>
        <span className="truncate text-xs font-normal text-muted-foreground">{ROLES[me.role]}{me.code ? ` · ${me.code}` : ""}</span>
      </span>
    </>
  )

  return (
    <SidebarProvider>
      <CloseMobileOnNavigate view={view} />
      <ApprovalAlerts />
      {mustChangePin(me) && <FirstPin me={me} />}
      <Sidebar aria-label="Sections">
        <SidebarHeader>
          <div className="flex items-center gap-2 px-1 py-1.5">
            <Logo />
            <div className="flex min-w-0 flex-col leading-tight">
              <b className="truncate text-sm">{S.business.name}</b>
              <small className="truncate text-xs text-muted-foreground">{APP_NAME} · Founding plan</small>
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
                        <Link href={`/${k}`} aria-current={k === view ? "page" : undefined}>
                          <Icon />
                          <span>{VIEW_META[k].t}</span>
                        </Link>
                      </SidebarMenuButton>
                      {k === "approvals" && waiting > 0 && <SidebarMenuBadge title="Waiting for approval">{waiting}</SidebarMenuBadge>}
                      {k === "sales" && transfers > 0 && <SidebarMenuBadge title="Transfers to confirm">{transfers}</SidebarMenuBadge>}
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
            <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-2 px-1 py-1 text-left" asChild={me.role === "owner"} {...(me.role === "owner" ? {} : { onClick: openProfile })} title="Your profile" data-act="profile">
              {me.role === "owner" ? (
                <Link href="/settings" onClick={() => settingsTab.set("account")}>{who}</Link>
              ) : (
                who
              )}
            </Button>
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
              <BreadcrumbItem className="hidden truncate sm:inline-flex">{store?.name || ""}</BreadcrumbItem>
              <BreadcrumbSeparator className="hidden sm:block" />
              <BreadcrumbItem>
                <BreadcrumbPage>{VIEW_META[view].t}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-center gap-2">
            {me.role === "owner" && S.stores.length > 1 && (
              <SimpleSelect label="Store" value={db.curStore} onChange={openStore} options={S.stores.map((s) => [s.id, s.name + (s.closedAt ? " (closed)" : "")])} />
            )}
            <ThemeToggle />
          </div>
        </header>
        {store?.closedAt && (
          <Alert variant="warning" className="rounded-none border-x-0 border-t-0">
            <AlertDescription>
              {store.name} is closed. You can look at its records, but it cannot sell and its staff cannot sign in. Reopen it in{" "}
              <Link className="underline underline-offset-4" href="/stores">
                Stores
              </Link>
              .
            </AlertDescription>
          </Alert>
        )}
        {S.sample && can("settings") && (
          <Alert className="rounded-none border-x-0 border-t-0">
            <AlertDescription>
              Sample data is loaded so you can try everything. Clear it in{" "}
              <Link className="underline underline-offset-4" href="/settings">
                Settings
              </Link>{" "}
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
