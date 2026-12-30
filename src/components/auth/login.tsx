"use client"
import * as React from "react"
import Link from "next/link"
import { AuthLayout } from "@/components/auth/auth-layout"
import { PasswordInput } from "@/components/shared/password-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AuthError, demoAccounts, login } from "@/lib/auth"

export function Login() {
  const [f, setF] = React.useState({ id: "", secret: "" })
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.id.trim()) return setError("Enter your email or staff ID")
    if (!f.secret) return setError("Enter your password or PIN")
    setError("")
    setBusy(true)
    try {
      await login(f.id, f.secret) // AuthGate then opens the app
    } catch (x) {
      setBusy(false)
      setF((v) => ({ ...v, secret: "" }))
      if (!(x instanceof AuthError)) console.error(x)
      setError(x instanceof AuthError ? x.message : "Could not sign in. Try again.")
    }
  }

  return (
    <AuthLayout title="Sign in" description="Owners use their email. Staff use the ID the owner gave them.">
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="login">Email or staff ID</FieldLabel>
            <Input id="login" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus placeholder="you@business.com or IKEJA-4827" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })} />
          </Field>
          <Field>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="secret">Password or PIN</FieldLabel>
              <Link href="/forgot-password" className="text-sm text-muted-foreground underline underline-offset-4">Forgot password?</Link>
            </div>
            <PasswordInput id="secret" autoComplete="current-password" value={f.secret} onChange={(e) => setF({ ...f, secret: e.target.value })} />
            <FieldDescription>Staff who forget their PIN can ask the owner to reset it.</FieldDescription>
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
              <Button key={d.id} type="button" size="sm" variant="outline" data-demo={d.id} onClick={() => setF({ id: d.login, secret: d.secret })}>
                {d.label}
              </Button>
            ))}
          </span>
        </AlertDescription>
      </Alert>
    </AuthLayout>
  )
}
