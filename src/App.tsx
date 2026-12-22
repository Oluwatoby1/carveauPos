import * as React from "react"

import { AppShell, VIEW_META, type ViewKey } from "@/components/app-shell"
import { DialogHost, closeAllModals } from "@/components/dialogs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { go, useView } from "@/lib/router"
import { can, db, syslog, useStore } from "@/lib/store"
import { Activity } from "@/views/activity"
import { AuditLog } from "@/views/audit-log"
import { Customers } from "@/views/customers"
import { Dashboard } from "@/views/dashboard"
import { Expenses } from "@/views/expenses"
import { Login } from "@/views/login"
import { Products } from "@/views/products"
import { Reports } from "@/views/reports"
import { Sales } from "@/views/sales"
import { Sell } from "@/views/sell"
import { Settings } from "@/views/settings"
import { Staff } from "@/views/staff"
import { Stock } from "@/views/stock"
import { Stores } from "@/views/stores"
import { SystemLog } from "@/views/system-log"

const VIEWS: Record<ViewKey, React.ComponentType> = {
  dashboard: Dashboard, sell: Sell, sales: Sales, products: Products, stock: Stock, expenses: Expenses, customers: Customers,
  reports: Reports, activity: Activity, audit: AuditLog, syslog: SystemLog, staff: Staff, stores: Stores, settings: Settings,
}
const HOME: Record<string, ViewKey> = { owner: "dashboard", manager: "dashboard", cashier: "sell", stock: "stock" }

class ViewBoundary extends React.Component<{ view: string; children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(e: Error) {
    console.error(e)
    syslog("error", "Screen failed to load", `${this.props.view || "home"}: ${e.message}`, true)
  }
  componentDidUpdate(prev: { view: string }) {
    if (prev.view !== this.props.view && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <Alert variant="destructive">
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-2">
          {this.state.error.message}
          <Button variant="outline" size="sm" onClick={() => location.reload()}>Reload</Button>
        </AlertDescription>
      </Alert>
    )
  }
}

export function App() {
  useStore()
  const path = useView()

  // a new screen closes any open dialog, like the original app
  React.useEffect(() => closeAllModals(), [path])

  let view = path as ViewKey
  if (db.me && (!VIEW_META[view] || !can(VIEW_META[view].p))) view = HOME[db.me.role]
  React.useEffect(() => {
    if (db.me) go(view, true)
  }, [view])
  React.useEffect(() => {
    document.title = db.me ? `${VIEW_META[view].t} · ${db.S.business.name}` : `${db.S.business.name} · Carveau`
  })

  const View = VIEWS[view]
  return (
    <TooltipProvider>
      {db.me ? (
        <AppShell view={view}>
          <ViewBoundary view={view}>
            <View />
          </ViewBoundary>
        </AppShell>
      ) : (
        <Login />
      )}
      <DialogHost />
      <Toaster position="bottom-center" visibleToasts={1} />
    </TooltipProvider>
  )
}

export default App
