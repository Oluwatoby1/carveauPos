import { AuthGate } from "@/components/auth/auth-gate"
import { ResetPassword } from "@/components/auth/forgot-password"

export default function Page() {
  return (
    <AuthGate title="Choose a new password">
      <ResetPassword />
    </AuthGate>
  )
}
