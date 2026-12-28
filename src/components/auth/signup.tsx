"use client"
import * as React from "react"
import Link from "next/link"
import { AuthLayout } from "@/components/auth/auth-layout"
import { PasswordInput } from "@/components/shared/password-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AuthError, MIN_PASSWORD, emailOK, pinProblem, signUp } from "@/lib/auth"

export function Signup() {
  const [f, setF] = React.useState({ business: "", name: "", email: "", password: "", pin: "" })
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const bind = (k: keyof typeof f) => ({ id: k, value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.business.trim()) return setError("Enter the business name")
    if (!f.name.trim()) return setError("Enter your name")
    if (!emailOK(f.email)) return setError("Enter a valid email address")
    if (f.password.length < MIN_PASSWORD) return setError(`Use a password of at least ${MIN_PASSWORD} characters`)
    if (pinProblem(f.pin)) return setError(pinProblem(f.pin))
    setError("")
    setBusy(true)
    try {
      await signUp(f) // AuthGate then opens the first-store step
    } catch (x) {
      setBusy(false)
      if (!(x instanceof AuthError)) console.error(x)
      setError(x instanceof AuthError ? x.message : "Could not create the account. Try again.")
    }
  }

  return (
    <AuthLayout title="Create a business account" description="You will be the owner. Next, you add your store and staff.">
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="business">Business name</FieldLabel>
            <Input {...bind("business")} autoComplete="organization" autoFocus />
          </Field>
          <Field>
            <FieldLabel htmlFor="name">Your name</FieldLabel>
            <Input {...bind("name")} autoComplete="name" />
          </Field>
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input {...bind("email")} type="email" autoComplete="username" />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <PasswordInput {...bind("password")} autoComplete="new-password" />
            <FieldDescription>At least {MIN_PASSWORD} characters.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="pin">4-digit approval PIN</FieldLabel>
            <PasswordInput {...bind("pin")} inputMode="numeric" maxLength={4} autoComplete="off" />
            <FieldDescription>You type this on a staff member's screen to approve a refund, discount or stock count.</FieldDescription>
          </Field>
          <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating account…" : "Create account"}</Button>
        </FieldGroup>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/" className="font-medium text-foreground underline underline-offset-4">Sign in</Link>
      </p>
    </AuthLayout>
  )
}
