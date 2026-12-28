import { AuthGate } from "@/components/auth/auth-gate"
import { Signup } from "@/components/auth/signup"

export default function Page() {
  return (
    <AuthGate title="Create a business account">
      <Signup />
    </AuthGate>
  )
}
