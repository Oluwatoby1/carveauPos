/* Clipboard, file downloads, receipt text and printing. */
import { toast } from "sonner"
import { METHODS } from "./constants"
import { fmtD, fmtT, fmtTime, isFramed, now, num, recNo } from "./format"
import { claudeRuntime, commit, customer, db, log, storeById, syslog, uname } from "./store"
import type { Sale } from "./types"

export async function copyText(t: string) {
  try {
    await navigator.clipboard.writeText(t)
    toast("Copied")
    return
  } catch {
    /* fall back below */
  }
  const ta = document.createElement("textarea")
  ta.value = t
  ta.style.position = "fixed"
  ta.style.opacity = "0"
  document.body.appendChild(ta)
  ta.select()
  try {
    document.execCommand("copy")
    toast("Copied")
  } catch {
    toast.error("Copy failed: select the text and copy it")
  }
  ta.remove()
}

export async function download(name: string, text: string, type = "text/csv") {
  try {
    const rt = claudeRuntime()
    const dl = rt && typeof rt.use === "function" ? ((await rt.use("downloads")) as { save(o: { filename: string; data: Blob }): Promise<void> } | null) : null
    if (dl) {
      await dl.save({ filename: name, data: new Blob([text], { type }) })
      syslog("info", "File saved", name, true)
      return
    }
  } catch (e) {
    const err = e as { code?: string; message?: string }
    if (err && /declin|cancel|abort/i.test(String(err.code || err.message))) {
      syslog("info", "File save declined", name, true)
      return
    }
    syslog("warn", "File save failed", `${name}: ${(err && (err.code || err.message)) || ""}`)
  }
  try {
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([text], { type }))
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    syslog("info", "File downloaded", name, true)
    toast("Download started. If nothing appears, use Copy.")
  } catch {
    toast.error("Downloads are blocked here: use Copy instead")
  }
}

/* ---------- receipts ---------- */
export const paperW = () => (db.S.settings.printer.paper === "58" ? 30 : 40)

export function receiptText(s: Sale, reprint = false) {
  const S = db.S
  const W = paperW()
  const st = storeById(s.storeId) || { name: "", address: "", phone: "" }
  const ctr = (t: string) => " ".repeat(Math.max(0, Math.floor((W - t.length) / 2))) + t
  const lr = (a: string, b: string) =>
    a.length + b.length + 1 > W ? a + "\n" + " ".repeat(Math.max(0, W - b.length)) + b : a + " ".repeat(W - a.length - b.length) + b
  const m = (n: number | undefined) => Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const hr = "-".repeat(W)
  const cu = customer(s.customerId)
  const L = [
    ctr(S.business.name.toUpperCase()),
    ctr(st.name || ""),
    ...(st.address ? [ctr(st.address)] : []),
    ...(st.phone || S.business.phone ? [ctr("Tel: " + (st.phone || S.business.phone))] : []),
    hr,
    ...(reprint ? [ctr("** REPRINT " + fmtT(now()) + " **")] : []),
    lr("Receipt " + recNo(s.no), fmtD(s.at)),
    lr("Cashier: " + uname(s.userId), fmtTime(s.at)),
    ...(cu ? ["Customer: " + cu.name] : []),
    ...(cu && s.method === "credit" && cu.phone ? ["Phone: " + cu.phone] : []),
    hr,
  ]
  for (const i of s.items) {
    L.push(i.name)
    L.push(lr(`  ${i.qty} x ${m(i.price)}`, m(i.qty * i.price)))
  }
  L.push(hr, lr("Subtotal", m(s.subtotal)))
  if (s.discount) L.push(lr("Discount", "-" + m(s.discount)))
  L.push(lr("TOTAL (NGN)", m(s.total)))
  if (s.method === "cash") L.push(lr("Cash received", m(s.received)), lr("Change", m(s.change)))
  else if (s.method === "credit") {
    if (s.deposit) L.push(lr("Paid now (cash)", m(s.deposit)))
    L.push(lr("On credit", m(s.owed)), lr("Due date", fmtD(s.due + "T12:00:00")))
  } else L.push(lr((s.transfer?.status === "waiting" ? "Unconfirmed " : "Paid by ") + METHODS[s.method], m(s.total)))
  if (s.ref) L.push("Ref: " + s.ref)
  if (s.status === "refunded" && s.refund) L.push(hr, ctr("*** REFUNDED " + fmtD(s.refund.at) + " ***"))
  L.push(hr, ctr(S.business.footer || "Thank you!"), ctr("Powered by CarveauPOS"))
  return L.join("\n")
}

const esc = (v: string) =>
  v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

/** prints through #printArea; inside an iframe it saves a print-ready file instead */
export function printText(text: string, label: string) {
  const pr = db.S.settings.printer
  const copies = Math.max(1, Math.min(3, Math.floor(num(pr.copies)) || 1))
  const mm = pr.paper === "58" ? "58mm" : "80mm"
  const fs = pr.paper === "58" ? "10px" : "11px"
  if (!isFramed()) {
    let ps = document.getElementById("pageStyle")
    if (!ps) {
      ps = document.createElement("style")
      ps.id = "pageStyle"
      document.head.appendChild(ps)
    }
    ps.textContent = `@media print{@page{size:${mm} auto;margin:2mm}.rprint{font-size:${fs}}}`
    const pa = document.getElementById("printArea")!
    pa.innerHTML = Array.from({ length: copies }, () => `<pre class="rprint">${esc(text)}</pre>`).join('<div class="pbreak"></div>')
    document.body.classList.add("printing")
    const done = () => {
      document.body.classList.remove("printing")
      pa.innerHTML = ""
      window.removeEventListener("afterprint", done)
    }
    window.addEventListener("afterprint", done)
    try {
      window.print()
      syslog("info", "Receipt sent to printer", `${label} · ${mm} · ${copies} cop${copies === 1 ? "y" : "ies"}`)
    } catch (e) {
      done()
      syslog("error", "Printing failed", (e as Error).message)
      toast.error("Printing failed: " + (e as Error).message)
      return false
    }
    return true
  }
  const body = Array.from({ length: copies }, () => `<pre>${esc(text)}</pre>`).join('<div class="pb"></div>')
  const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(label)}</title><style>@page{size:${mm} auto;margin:2mm}body{margin:0}pre{margin:0;white-space:pre;font:${fs}/1.35 ui-monospace,Menlo,Consolas,monospace}.pb{page-break-after:always}</style></head><body>${body}<script>window.onload=function(){window.print()}<${"/"}script></body></html>`
  download(label.replace(/[^\w-]+/g, "-") + ".html", doc, "text/html")
  syslog("warn", "Direct printing unavailable in this view", "Saved a print-ready receipt file instead: " + label)
  toast("Saved a print-ready receipt. Open it and it prints straight away.")
  return true
}

export function printReceipt(s: Sale) {
  const reprint = (s.prints || 0) > 0
  const ok = printText(receiptText(s, reprint), `Receipt ${recNo(s.no)}${reprint ? " reprint" : ""}`)
  if (!ok) return
  s.prints = (s.prints || 0) + 1
  log(reprint ? "Receipt reprinted" : "Receipt printed", `Receipt ${recNo(s.no)}${reprint ? " · copy " + s.prints : ""}`, { storeId: s.storeId })
  commit()
}

export function testPrint() {
  const S = db.S
  const st = storeById(db.curStore)
  const W = paperW()
  const line = "-".repeat(W)
  const t = [
    S.business.name.toUpperCase(), st?.name || "", line, "PRINTER TEST", new Date().toLocaleString("en-NG"),
    `Paper: ${S.settings.printer.paper} mm (${W} characters)`, line, "1234567890".repeat(Math.ceil(W / 10)).slice(0, W),
    "The number line above should", "fit on one row.", line, "Powered by CarveauPOS",
  ].join("\n")
  printText(t, "Printer test")
}
