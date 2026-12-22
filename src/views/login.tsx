import * as React from "react"
import { DeleteIcon, StoreIcon } from "lucide-react"
import { toast } from "sonner"

import { SimpleSelect } from "@/components/common"
import { ThemeToggle } from "@/components/theme-toggle"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { ROLES } from "@/lib/constants"
import { db, signIn, storeById, syslog, user } from "@/lib/store"
import { go } from "@/lib/router"
import { cn } from "@/lib/utils"

const HOME = { owner: "dashboard", manager: "dashboard", cashier: "sell", stock: "stock" } as const

export function Logo() {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
      <StoreIcon className="size-4" />
    </span>
  )
}

export function Login() {
  const S = db.S
  const users = S.users.filter((u) => u.active)
  const [account, setAccount] = React.useState(users[0]?.id || "")
  const [pin, setPin] = React.useState("")
  const [shake, setShake] = React.useState(false)

  const pinRef = React.useRef("")
  const key = React.useCallback(
    (k: string) => {
      const cur = pinRef.current
      const next = k === "c" ? "" : k === "b" ? cur.slice(0, -1) : cur.length < 4 ? cur + k : cur
      pinRef.current = next.length === 4 ? "" : next
      setPin(pinRef.current)
      if (next.length < 4) return
      const u = user(account)
      if (u && u.active && u.pin === next) {
        signIn(u)
        go(HOME[u.role])
        return
      }
      syslog("warn", "Failed sign-in", `Wrong PIN for ${u ? u.name : "unknown account"}`, true)
      toast.error("Wrong PIN")
      setShake(true)
      setTimeout(() => setShake(false), 300)
    },
    [account]
  )

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest("[role=dialog],[role=alertdialog],[role=listbox],[role=combobox]")) return
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        key(e.key)
      } else if (e.key === "Backspace") {
        e.preventDefault()
        key("b")
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [key])

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-muted p-10 lg:flex">
        <div className="flex items-center gap-2">
          <Logo />
          <div className="flex flex-col leading-tight">
            <b>Carveau</b>
            <small className="text-muted-foreground">Store management</small>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <h1 className="text-4xl font-semibold tracking-tight">{S.business.name}</h1>
          <p className="max-w-md text-muted-foreground">
            Record sales, manage stock and expenses, and see today's numbers for your store.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">Founding Business Plan · up to 5 stores and 15 staff</p>
      </div>
      <div className="relative flex items-center justify-center p-6">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1">
            <div className="mb-4 flex items-center gap-2 lg:hidden">
              <Logo />
              <b>{S.business.name}</b>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
            <p className="text-sm text-muted-foreground">Choose your account and enter your 4-digit PIN.</p>
          </div>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="lu">Account</FieldLabel>
              <SimpleSelect
                id="lu"
                value={account}
                onChange={(v) => {
                  setAccount(v)
                  pinRef.current = ""
                  setPin("")
                }}
                className="w-full"
                options={users.map((u) => [u.id, `${u.name} · ${ROLES[u.role]}${u.storeId ? " · " + (storeById(u.storeId)?.name || "") : ""}`])}
              />
            </Field>
            <Field>
              <FieldLabel>PIN</FieldLabel>
              <div className={cn("flex justify-center gap-3 py-2", shake && "animate-pulse")} aria-live="polite" aria-label={`${pin.length} of 4 digits entered`}>
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={cn("size-3.5 rounded-full border-2 border-foreground/40", pin.length > i && "border-primary bg-primary")} />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "c", "0", "b"].map((k) => (
                  <Button
                    key={k}
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-14 text-lg"
                    data-pin={k}
                    aria-label={k === "c" ? "Clear" : k === "b" ? "Delete" : k}
                    onClick={() => key(k)}
                  >
                    {k === "c" ? "C" : k === "b" ? <DeleteIcon /> : k}
                  </Button>
                ))}
              </div>
            </Field>
          </FieldGroup>
          {S.sample && (
            <Alert>
              <AlertDescription>
                Sample accounts: Owner <b>1234</b> · Manager <b>2222</b> · Cashier <b>3333</b> · Stock Officer <b>4444</b>
              </AlertDescription>
            </Alert>
          )}
        </div>
      </div>
    </div>
  )
}
