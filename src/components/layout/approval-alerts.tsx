"use client"
import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { KIND, toDecide } from "@/lib/approvals"
import { N } from "@/lib/format"
import { commit, db, storeById, uname, useStore } from "@/lib/store"

/** pops up new requests for people who can approve, and the answer for the person who asked */
export function ApprovalAlerts() {
  useStore()
  const router = useRouter()
  const told = React.useRef(new Set<string>())
  const me = db.me
  const waiting = toDecide()
  const waitingIds = waiting.map((a) => a.id).join()
  const answered = db.S.approvals.filter((a) => a.by === me?.id && !a.seen && (a.status === "approved" || a.status === "rejected"))
  const answeredIds = answered.map((a) => a.id).join()

  React.useEffect(() => {
    const fresh = toDecide().filter((a) => !told.current.has(a.id))
    if (!fresh.length) return
    fresh.forEach((a) => told.current.add(a.id))
    const a = fresh[fresh.length - 1]
    const where = db.S.stores.length > 1 && db.me?.role === "owner" ? ` in ${storeById(a.storeId)?.name}` : ""
    toast(fresh.length > 1 ? `${fresh.length} requests need your approval` : `${uname(a.by)} asks for a ${KIND[a.kind].toLowerCase()}${a.amount ? " of " + N(a.amount) : ""}${where}`, {
      duration: 15_000,
      action: { label: "Review", onClick: () => router.push("/approvals") },
    })
  }, [waitingIds, router])

  React.useEffect(() => {
    const mine = db.S.approvals.filter((a) => answeredIds.split(",").includes(a.id))
    if (!mine.length) return
    for (const a of mine) {
      a.seen = true
      const text = `${KIND[a.kind]} ${a.status} by ${uname(a.decidedBy)}${a.note ? ": " + a.note : ""}`
      const show = a.status === "approved" ? toast.success : toast.error
      show(text, {
        duration: 15_000,
        action: { label: "View", onClick: () => router.push(a.kind === "discount" ? "/sell" : "/approvals") },
      })
    }
    commit()
  }, [answeredIds, router])

  return null
}
