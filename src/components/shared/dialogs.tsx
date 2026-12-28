"use client"

import * as React from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { can, db, flushPendingRemote, setModalProbe, syslog, useStore } from "@/lib/store"
import type { User } from "@/lib/types"
import { uiState } from "@/lib/ui-state"

/* ---------- dialog stack ----------
   Dialogs are opened imperatively, like the original app's modal(): openModal()
   pushes a render function, and the host renders every open dialog. */
type Entry = { id: number; render: (close: () => void) => React.ReactNode; onClose?: () => void }
const stack = uiState<Entry[]>([])
let nextId = 1

export function openModal(render: Entry["render"], onClose?: () => void) {
  const id = nextId++
  stack.set((s) => [...s, { id, render, onClose }])
  return () => closeModal(id)
}
function closeModal(id: number) {
  const e = stack.get().find((x) => x.id === id)
  if (!e) return
  stack.set((s) => s.filter((x) => x.id !== id))
  e.onClose?.()
  if (!stack.get().length) flushPendingRemote()
}
export function closeAllModals() {
  for (const e of [...stack.get()].reverse()) closeModal(e.id)
}
setModalProbe(() => stack.get().length > 0)

export function DialogHost() {
  useStore()
  const [entries] = stack.use()
  return (
    <>
      {entries.map((e) => (
        <React.Fragment key={e.id}>{e.render(() => closeModal(e.id))}</React.Fragment>
      ))}
    </>
  )
}

/* ---------- standard dialog layout ---------- */
export function Modal({
  title,
  description,
  close,
  children,
  footer,
  wide = false,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  close: () => void
  children: React.ReactNode
  footer?: React.ReactNode
  wide?: boolean
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className={cn("max-h-[92svh] grid-rows-[auto_minmax(0,1fr)_auto]", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={cn(!description && "sr-only")}>
            {description ?? title}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 flex min-h-0 flex-col gap-4 overflow-y-auto px-4 py-1">{children}</div>
        {footer && <DialogFooter className="flex-wrap">{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}

/* ---------- ask: confirmation with an optional text answer ---------- */
interface AskOptions {
  title: string
  text?: React.ReactNode
  label?: string
  required?: boolean
  ok?: string
  danger?: boolean
  type?: "text" | "textarea"
  value?: string
}
function AskDialog({ o, close, done }: { o: AskOptions; close: () => void; done: (v: string) => void }) {
  const [v, setV] = React.useState(o.value ?? "")
  const go = () => {
    const val = o.label ? v.trim() : ""
    if (o.required && !val) {
      toast.error("Please fill in: " + o.label)
      return
    }
    done(val)
  }
  return (
    <AlertDialog open onOpenChange={(x) => !x && close()}>
      <AlertDialogContent onEscapeKeyDown={() => close()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{o.title}</AlertDialogTitle>
          <AlertDialogDescription className={cn(!o.text && "sr-only")}>{o.text ?? o.title}</AlertDialogDescription>
        </AlertDialogHeader>
        {o.label && (
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="askv">{o.label}</FieldLabel>
              {o.type === "textarea" ? (
                <Textarea id="askv" autoFocus value={v} onChange={(e) => setV(e.target.value)} className="max-h-60" />
              ) : (
                <Input id="askv" autoFocus value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => {
                  if (e.key !== "Enter") return
                  e.preventDefault()
                  go()
                }} />
              )}
            </Field>
          </FieldGroup>
        )}
        <AlertDialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button variant={o.danger ? "destructive" : "default"} onClick={go} data-ok>
            {o.ok ?? "Confirm"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
/** resolves with the typed answer ("" with no field), or null when cancelled */
export function ask(o: AskOptions): Promise<string | null> {
  return new Promise((res) => {
    let finished = false
    openModal(
      (close) => (
        <AskDialog
          o={o}
          close={close}
          done={(v) => {
            finished = true
            res(v)
            close()
          }}
        />
      ),
      () => {
        if (!finished) res(null)
      }
    )
  })
}

/* ---------- approve: a manager or the owner types their own PIN ---------- */
function ApproveDialog({ what, list, close, done }: { what: string; list: User[]; close: () => void; done: (u: User) => void }) {
  const [pin, setPin] = React.useState("")
  const ref = React.useRef<HTMLInputElement>(null)
  const go = () => {
    const u = list.find((x) => x.pin && x.pin === pin)
    if (!u) {
      syslog("warn", "Approval PIN rejected", what, true)
      toast.error("PIN not recognised for a manager or the owner")
      setPin("")
      ref.current?.focus()
      return
    }
    done(u)
  }
  return (
    <AlertDialog open onOpenChange={(x) => !x && close()}>
      <AlertDialogContent onEscapeKeyDown={() => close()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Approval needed</AlertDialogTitle>
          <AlertDialogDescription className="sr-only">{what} needs approval</AlertDialogDescription>
        </AlertDialogHeader>
        <Alert variant="warning">
          <AlertDescription>{what} needs a manager or the owner to approve.</AlertDescription>
        </Alert>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="app">Manager or owner PIN</FieldLabel>
            <Input
              id="app"
              ref={ref}
              autoFocus
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              onKeyDown={(e) => {
                  if (e.key !== "Enter") return
                  e.preventDefault()
                  go()
                }}
            />
            <FieldDescription>Can approve: {list.map((u) => u.name).join(", ")}</FieldDescription>
          </Field>
        </FieldGroup>
        <AlertDialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={go} data-ok>
            Approve
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
/** resolves with the approving user, or null when cancelled */
export function approve(what: string): Promise<User | null> {
  return new Promise((res) => {
    if (can("approve")) return res(db.me)
    const list = db.S.users.filter((u) => u.active && u.pin && (u.role === "owner" || (u.role === "manager" && u.storeId === db.curStore)))
    let finished = false
    openModal(
      (close) => (
        <ApproveDialog
          what={what}
          list={list}
          close={close}
          done={(u) => {
            finished = true
            res(u)
            close()
          }}
        />
      ),
      () => {
        if (!finished) res(null)
      }
    )
  })
}
