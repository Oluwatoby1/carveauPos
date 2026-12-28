import { ask } from "@/components/shared/dialogs"
import { switchStore } from "@/lib/store"
import { cartState } from "@/lib/ui-state"

/** switch the owner to another store, after a warning if a sale is open; false when they stay */
export async function openStore(id: string) {
  if (cartState.get().lines.length) {
    const r = await ask({ title: "Leave this sale?", text: "The current sale has items in it. Switching store clears them. Hold the sale first to keep it.", ok: "Clear and switch", danger: true })
    if (r == null) return false
  }
  switchStore(id)
  return true
}
