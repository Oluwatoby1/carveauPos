"use client"

import * as React from "react"
import { KeyRoundIcon } from "lucide-react"
import { toast } from "sonner"

import { Modal, openModal } from "@/components/shared/dialogs"
import { PasswordInput } from "@/components/shared/password-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { AuthError, changePin } from "@/lib/auth"
import { ROLES } from "@/lib/constants"
import { fmtT } from "@/lib/format"
import { db, signOut, storeById } from "@/lib/store"
import type { User } from "@/lib/types"

/** `first`: the PIN was generated, so the current one is not asked for */
function PinForm({ me, first, onSaved, cancel }: { me: User; first: boolean; onSaved: () => void; cancel: React.ReactNode }) {
  const [f, setF] = React.useState({ current: "", next: "", again: "" })
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const pin = (k: keyof typeof f) => ({
    id: k, inputMode: "numeric" as const, maxLength: 4, autoComplete: "off", value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }),
  })
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (f.next !== f.again) return setError("The two PINs are not the same")
    setError("")
    setBusy(true)
    try {
      await changePin(f.current, f.next)
      onSaved()
    } catch (x) {
      setBusy(false)
      if (!(x instanceof AuthError)) console.error(x)
      setError(x instanceof AuthError ? x.message : "Could not save the PIN. Try again.")
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <FieldGroup>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {!first && (
          <Field>
            <FieldLabel htmlFor="current">Current PIN</FieldLabel>
            <PasswordInput {...pin("current")} autoFocus />
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="next">New 4-digit PIN</FieldLabel>
          <PasswordInput {...pin("next")} autoFocus={first} />
          <FieldDescription>
            Never share it: everything done with your staff ID is recorded under your name.
            {me.role === "manager" && " You also type it to approve refunds, discounts and stock counts."}
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="again">Type it again</FieldLabel>
          <PasswordInput {...pin("again")} />
        </Field>
        <div className="flex justify-end gap-2">
          {cancel}
          <Button type="submit" disabled={busy} data-save-pin>{busy ? "Saving…" : "Save PIN"}</Button>
        </div>
      </FieldGroup>
    </form>
  )
}

/** covers the app until someone with a generated PIN chooses their own; it cannot be closed */
export function FirstPin({ me }: { me: User }) {
  return (
    <Dialog open>
      <DialogContent showCloseButton={false} onEscapeKeyDown={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Welcome, {me.name}. Choose your own PIN</DialogTitle>
          <DialogDescription>The PIN you were given works only once. Pick one that only you know.</DialogDescription>
        </DialogHeader>
        <PinForm
          me={me}
          first
          onSaved={() => toast("PIN saved. Use it next time you sign in.")}
          cancel={<Button type="button" variant="outline" onClick={signOut}>Sign out</Button>}
        />
      </DialogContent>
    </Dialog>
  )
}

/** a staff member's own details, read only: only the owner can change or deactivate them */
function Profile({ me, close }: { me: User; close: () => void }) {
  const [changing, setChanging] = React.useState(false)
  if (changing)
    return (
      <Modal title="Change your PIN" description="You will be signed out, then sign in with the new PIN." close={close}>
        <PinForm
          me={me}
          first={false}
          onSaved={() => {
            close()
            signOut()
            toast("PIN changed. Sign in with your new PIN.")
          }}
          cancel={<Button type="button" variant="outline" onClick={() => setChanging(false)}>Back</Button>}
        />
      </Modal>
    )
  const rows = [
    ["Name", me.name],
    ["Staff ID", me.code],
    ["Role", ROLES[me.role]],
    ["Store", storeById(me.storeId)?.name],
    ["Phone", me.phone || "Not set"],
    ["Signed in", me.lastLogin && fmtT(me.lastLogin)],
  ]
  return (
    <Modal
      title="Your profile"
      close={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>Close</Button>
          <Button onClick={() => setChanging(true)} data-change-pin>
            <KeyRoundIcon data-icon="inline-start" />
            Change PIN
          </Button>
        </>
      }
    >
      <dl className="divide-y rounded-lg border">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-3 py-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium">{v || "—"}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground">Something wrong? Only the owner can change these details.</p>
    </Modal>
  )
}
export const openProfile = () => {
  const me = db.me
  if (me) openModal((close) => <Profile me={me} close={close} />)
}
