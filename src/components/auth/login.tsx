"use client"
import * as React from "react"
import Link from "next/link"
import { AuthLayout } from "@/components/auth/auth-layout"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AuthError, DEMO_PASSWORD, demoAccounts, emailOK, login } from "@/lib/auth"

export function Login() {
  const [f, setF] = React.useState({ email: "", password: "" })
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!emailOK(f.email)) return setError("Enter your email address")
    if (!f.password) return setError("Enter your password")
    setError("")
    setBusy(true)
    try {
      await login(f.email, f.password) // AuthGate then opens the app
    } catch (x) {
      setBusy(false)
      setF((v) => ({ ...v, password: "" }))
      if (!(x instanceof AuthError)) console.error(x)
      setError(x instanceof AuthError ? x.message : "Could not sign in. Try again.")
    }
  }

  return (
    <AuthLayout title="Sign in" description="Owners and staff sign in here with their email.">
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" autoComplete="username" autoFocus value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input id="password" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            <FieldDescription>Staff who forget their password can ask the business owner to set a new one.</FieldDescription>
          </Field>
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
            <Button size="lg" variant="secondary" asChild>
              <Link href="/signup">Create a business account</Link>
            </Button>
          </div>
        </FieldGroup>
      </form>
      <Alert>
        <AlertDescription className="flex flex-col gap-2">
          Or try the demo store. Pick an account, then sign in.
          <span className="flex flex-wrap gap-2">
            {demoAccounts().map((d) => (
              <Button key={d.id} type="button" size="sm" variant="outline" data-demo={d.id} onClick={() => setF({ email: d.email, password: DEMO_PASSWORD })}>
                {d.label}
              </Button>
            ))}
          </span>
        </AlertDescription>
      </Alert>
    </AuthLayout>
  )
}
