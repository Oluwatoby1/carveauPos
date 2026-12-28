"use client"
import * as React from "react"
import { useRouter } from "next/navigation"
import { PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { LoadingScreen } from "@/components/layout/app-providers"
import { AuthLayout } from "@/components/auth/auth-layout"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { landingPath } from "@/lib/auth"
import { APP_NAME, LIMITS, ROLES } from "@/lib/constants"
import { addStore, db, signOut, staffCount, storeById, useStore } from "@/lib/store"
import { staffForm } from "@/components/pos/staff"

function FirstStore() {
  const [f, setF] = React.useState({ name: "", address: "", phone: "" })
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return toast.error("Enter the store name")
    addStore(f)
  }
  return (
    <AuthLayout title="Add your first store" description={`Step 1 of 2. You can add up to ${LIMITS.stores} stores later.`}>
      <form onSubmit={save}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="stn">Store name</FieldLabel>
            <Input id="stn" autoFocus placeholder="e.g. Ikeja branch" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="sta">Address</FieldLabel>
            <Input id="sta" autoComplete="street-address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="stp">Phone on receipts</FieldLabel>
            <Input id="stp" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Button type="submit" size="lg">Add store</Button>
        </FieldGroup>
      </form>
      <Button variant="link" onClick={signOut}>Sign out</Button>
    </AuthLayout>
  )
}

function FirstStaff() {
  const router = useRouter()
  const staff = db.S.users.filter((u) => u.role !== "owner")
  return (
    <AuthLayout title="Add your staff" description="Step 2 of 2. Each person signs in with their own email. You can also do this later.">
      {staff.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {staff.map((u) => (
            <li key={u.id} className="flex flex-col px-3 py-2 text-sm">
              <b>{u.name}</b>
              <span className="break-all text-muted-foreground">{u.email}</span>
              <span className="text-muted-foreground">{ROLES[u.role]} · {storeById(u.storeId)?.name}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2">
        <Button size="lg" variant={staff.length ? "outline" : "default"} disabled={staffCount() >= LIMITS.staff} onClick={() => staffForm(null)}>
          <PlusIcon data-icon="inline-start" />
          {staff.length ? "Add another person" : "Add staff"}
        </Button>
        <Button size="lg" variant={staff.length ? "default" : "ghost"} onClick={() => router.push("/dashboard")}>
          {staff.length ? "Go to dashboard" : "Skip for now"}
        </Button>
      </div>
    </AuthLayout>
  )
}

/** first steps for a new business: its store, then its staff */
export function Onboarding() {
  useStore()
  const router = useRouter()
  const redirect = !db.me ? "/" : db.me.role !== "owner" ? landingPath() : null
  React.useEffect(() => {
    if (redirect) router.replace(redirect)
  }, [redirect, router])
  if (redirect) return <LoadingScreen />
  return (
    <>
      <title>{`Set up your business · ${APP_NAME}`}</title>
      {db.S.stores.length ? <FirstStaff /> : <FirstStore />}
    </>
  )
}
