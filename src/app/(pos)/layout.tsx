import { PosGuard } from "@/components/layout/pos-guard"

/** every screen that needs a signed-in user */
export default function PosLayout({ children }: { children: React.ReactNode }) {
  return <PosGuard>{children}</PosGuard>
}
