"use client"
import { CopyIcon, MessageCircleIcon, PrinterIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"
import { Modal, approve, ask, openModal } from "@/components/shared/dialogs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { METHODS } from "@/lib/constants"
import { doRefund, pendingRefund, requestRefund } from "@/lib/approvals"
import { N, fmtT, isFramed, recNo, sum, waPhone } from "@/lib/format"
import { copyText, printReceipt, receiptText } from "@/lib/io"
import { confirmTransfer, isWaiting } from "@/lib/transfers"
import { can, commit, customer, db, syncTabs, uname } from "@/lib/store"
import type { Sale } from "@/lib/types"

export function ReceiptBox({ text }: { text: string }) {
  return (
    <pre className="mx-auto w-fit max-w-full overflow-x-auto rounded-md border border-dashed bg-white p-3.5 font-mono text-xs leading-relaxed whitespace-pre text-neutral-900" id="rcpt">
      {text}
    </pre>
  )
}

function ReceiptDialog({ s: opened, fresh, close }: { s: Sale; fresh: boolean; close: () => void }) {
  // records may have been reloaded from another tab since this opened
  const s = db.S.sales.find((x) => x.id === opened.id) ?? opened
  const unseen = isWaiting(s)
  const t = receiptText(s)
  const cu = customer(s.customerId)
  const phone = cu && cu.phone ? waPhone(cu.phone) : ""
  const waiting = pendingRefund(s.id)
  const canRefund = !waiting && s.status === "completed" && (can("approve") || can("sales"))
  return (
    <Modal
      title={fresh ? "Sale complete" : "Receipt " + recNo(s.no)}
      close={close}
      footer={
        <>
          {!fresh && canRefund && (
            <Button
              variant="destructive"
              className="sm:mr-auto"
              data-ref
              onClick={() => {
                close()
                refundSale(s)
              }}
            >
              <Undo2Icon data-icon="inline-start" />
              Refund
            </Button>
          )}
          <Button variant="outline" onClick={() => copyText(t)}>
            <CopyIcon data-icon="inline-start" />
            Copy
          </Button>
          <Button variant="outline" asChild>
            <a target="_blank" rel="noopener" href={`https://wa.me/${phone}?text=${encodeURIComponent(t)}`}>
              <MessageCircleIcon data-icon="inline-start" />
              WhatsApp
            </a>
          </Button>
          <Button onClick={() => printReceipt(s)} data-print>
            <PrinterIcon data-icon="inline-start" />
            Print
          </Button>
        </>
      }
    >
      {unseen && (
        <Alert variant="warning">
          <AlertDescription className="flex flex-col items-start gap-2">
            This transfer is not confirmed. Check the bank account, not the customer's alert.
            <Button size="sm" onClick={() => toast(confirmTransfer(s.id) ? "Transfer confirmed" : "Already confirmed")} data-arrived>
              The money has arrived
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {s.transfer?.status === "confirmed" && !fresh && s.transfer.at && (
        <p className="text-center text-xs text-muted-foreground">Transfer confirmed by {uname(s.transfer.by)}, {fmtT(s.transfer.at)}</p>
      )}
      {fresh && !unseen && (
        <Alert variant="success">
          <AlertDescription>
            {s.method === "cash" ? (
              <span>
                Give change: <b>{N(s.change)}</b>
              </span>
            ) : (
              "Recorded as " + METHODS[s.method]
            )}
          </AlertDescription>
        </Alert>
      )}
      {s.status === "refunded" && s.refund && (
        <Alert variant="destructive">
          <AlertDescription>
            Refunded {fmtT(s.refund.at)} by {uname(s.refund.by)}. Reason: {s.refund.reason}
          </AlertDescription>
        </Alert>
      )}
      {waiting && (
        <Alert variant="warning">
          <AlertDescription>
            {uname(waiting.by)} asked for a refund. It is waiting for approval, so do not give the money back yet.
          </AlertDescription>
        </Alert>
      )}
      <ReceiptBox text={t} />
      {isFramed() ? (
        <p className="text-center text-xs text-muted-foreground">
          In this preview, Print saves a ready-to-print receipt file. On the app's own website it prints directly.
        </p>
      ) : s.prints ? (
        <p className="text-center text-xs text-muted-foreground">
          Printed {s.prints} time{s.prints === 1 ? "" : "s"}. The next copy is marked REPRINT.
        </p>
      ) : null}
    </Modal>
  )
}

export function showReceipt(s: Sale | undefined, fresh = false) {
  if (!s) return
  openModal((close) => <ReceiptDialog s={s} fresh={fresh} close={close} />)
  if (fresh && db.S.settings.printer.auto && !isFramed()) setTimeout(() => printReceipt(s), 150)
}

export async function refundSale(s: Sale) {
  const r = await ask({
    title: `Refund receipt ${recNo(s.no)}?`,
    text: `${N(s.total)} will be refunded and ${sum(s.items, "qty")} item(s) returned to stock.`,
    label: "Reason for refund",
    required: true,
    ok: "Refund " + N(s.total),
    danger: true,
  })
  if (r == null) return
  let ap = db.me
  if (db.S.settings.approve.refund && !can("approve")) {
    ap = await approve(`A refund of ${N(s.total)}`, () => {
      if (!requestRefund(s, r)) return toast.error("A refund was already requested for this receipt")
      toast("Request sent. Do not give the money back until it is approved.")
    })
    if (!ap) return
  }
  syncTabs()
  const sale = db.S.sales.find((x) => x.id === s.id)
  if (!db.me || !sale) return
  if (sale.status !== "completed") return toast.error("This sale is already refunded")
  doRefund(sale, r, db.me.id, ap!.id)
  commit()
  toast("Refund recorded")
}
