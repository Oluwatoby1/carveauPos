import { AuthGate } from "@/components/auth/auth-gate"
import { Login } from "@/components/auth/login"

export default function Page() {
  return (
    <AuthGate title="Sign in">
      <Login />
    </AuthGate>
  )
}
