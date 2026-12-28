"use client"
import * as React from "react"
import { CheckIcon } from "lucide-react"
import { toast } from "sonner"
import { Section } from "@/components/shared/common"
import { PasswordInput } from "@/components/shared/password-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AuthError, updateOwner } from "@/lib/auth"
import { db } from "@/lib/store"

/** the owner's own sign-in and approval PIN */
export function AccountSettings() {
  const [f, setF] = React.useState({ email: db.me!.email || "", password: "", pin: "", current: "" })
  const [error, setError] = React.useState("")
  const bind = (k: keyof typeof f) => ({ id: `ac-${k}`, value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) })
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    try {
      await updateOwner(f)
      setF((v) => ({ ...v, password: "", pin: "", current: "" }))
      toast("Saved")
    } catch (x) {
      if (!(x instanceof AuthError)) console.error(x)
      setError(x instanceof AuthError ? x.message : "Could not save. Try again.")
    }
  }
  return (
    <Section title="Your account" description="How you sign in, and the PIN you type on a staff member's screen to approve something.">
      <form onSubmit={save} noValidate>
        <FieldGroup>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="ac-email">Email</FieldLabel>
            <Input {...bind("email")} type="email" autoComplete="username" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="ac-password">New password</FieldLabel>
              <PasswordInput {...bind("password")} autoComplete="new-password" />
              <FieldDescription>Leave empty to keep the current one.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="ac-pin">New 4-digit approval PIN</FieldLabel>
              <PasswordInput {...bind("pin")} inputMode="numeric" maxLength={4} autoComplete="off" />
              <FieldDescription>Leave empty to keep the current one.</FieldDescription>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="ac-current">Current password, to confirm</FieldLabel>
            <PasswordInput {...bind("current")} autoComplete="current-password" />
          </Field>
          <div>
            <Button type="submit">
              <CheckIcon data-icon="inline-start" />
              Save changes
            </Button>
          </div>
        </FieldGroup>
      </form>
    </Section>
  )
}
