"use client"
import * as React from "react"
import Link from "next/link"
import { AuthLayout } from "@/components/auth/auth-layout"
import { PasswordInput } from "@/components/shared/password-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AuthError, MIN_PASSWORD, requestPasswordReset, resetForgottenPassword } from "@/lib/auth"

const BackToSignIn = () => (
  <Button size="lg" variant="secondary" asChild>
    <Link href="/">Back to sign in</Link>
  </Button>
)
/** runs a form's action, showing what went wrong */
function useSubmit(action: () => Promise<void>) {
  const [error, setError] = React.useState("")
  const [done, setDone] = React.useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    try {
      await action()
      setDone(true)
    } catch (x) {
      if (!(x instanceof AuthError)) console.error(x)
      setError(x instanceof AuthError ? x.message : "Something went wrong. Try again.")
    }
  }
  return { error, done, submit }
}
const ErrorNote = ({ text }: { text: string }) =>
  text ? (
    <Alert variant="destructive">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  ) : null

export function ForgotPassword() {
  const [email, setEmail] = React.useState("")
  const { error, done, submit } = useSubmit(() => requestPasswordReset(email))
  if (done)
    return (
      <AuthLayout title="Check your email" description={`If ${email.trim()} has an account, it will get a link to choose a new password.`}>
        <Alert variant="warning">
          <AlertDescription>
            Preview: no email is sent yet, because the backend is not built.{" "}
            <Link href="/reset-password" className="underline underline-offset-4">See the next screen</Link>
          </AlertDescription>
        </Alert>
        <BackToSignIn />
      </AuthLayout>
    )
  return (
    <AuthLayout title="Forgot your password?" description="Enter the email you signed up with, and we will send you a link.">
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          <ErrorNote text={error} />
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
            <FieldDescription>This is for business owners. Staff who forget their PIN should ask the owner to reset it.</FieldDescription>
          </Field>
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg">Send link</Button>
            <BackToSignIn />
          </div>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}

/** the page the emailed link will open */
export function ResetPassword() {
  const [f, setF] = React.useState({ password: "", again: "" })
  const { error, done, submit } = useSubmit(() => resetForgottenPassword(f.password, f.again))
  if (done)
    return (
      <AuthLayout title="Password changed" description="Sign in with your new password.">
        <Alert variant="warning">
          <AlertDescription>Preview: your password was not really changed. This will work once the backend is built.</AlertDescription>
        </Alert>
        <BackToSignIn />
      </AuthLayout>
    )
  return (
    <AuthLayout title="Choose a new password" description="You will sign in with it from now on.">
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          <ErrorNote text={error} />
          <Field>
            <FieldLabel htmlFor="password">New password</FieldLabel>
            <PasswordInput id="password" autoComplete="new-password" autoFocus value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            <FieldDescription>At least {MIN_PASSWORD} characters.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="again">Type it again</FieldLabel>
            <PasswordInput id="again" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} />
          </Field>
          <Button type="submit" size="lg">Save password</Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
