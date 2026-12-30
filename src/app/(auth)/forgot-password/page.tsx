import { AuthGate } from "@/components/auth/auth-gate"
import { ForgotPassword } from "@/components/auth/forgot-password"

export default function Page() {
  return (
    <AuthGate title="Forgot your password?">
      <ForgotPassword />
    </AuthGate>
  )
}
