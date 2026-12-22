import type { PeriodKind } from "./constants"

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5)
export const num = (v: unknown) => {
  const n = parseFloat(String(v).replace(/,/g, ""))
  return isFinite(n) ? n : 0
}
export const round2 = (n: number) => Math.round(n * 100) / 100
export const N = (n: number | undefined | null) =>
  "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })
export const now = () => new Date().toISOString()
const pad = (n: number) => String(n).padStart(2, "0")
export const dayKey = (d: Date | number | string) => {
  const x = new Date(d)
  return x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate())
}
export const todayKey = () => dayKey(new Date())
export const fmtT = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
export const fmtD = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
/** a stored YYYY-MM-DD date shown as a readable date */
export const fmtDay = (key: string) => fmtD(key + "T12:00:00")

export function sum<T>(a: T[], f: keyof T | ((x: T) => number)): number {
  return a.reduce(
    (t, x) => t + (typeof f === "function" ? f(x) : Number(x[f] ?? 0)),
    0
  )
}

export const DAY = 864e5
export const sod = (d: Date | number | string) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
export type Range = [Date, Date]
export function range(kind: PeriodKind | string, from?: string, to?: string): Range {
  const t = sod(new Date())
  if (kind === "yesterday") return [new Date(+t - DAY), t]
  if (kind === "week") return [new Date(+t - 6 * DAY), new Date(+t + DAY)]
  if (kind === "month") return [new Date(t.getFullYear(), t.getMonth(), 1), new Date(t.getFullYear(), t.getMonth() + 1, 1)]
  if (kind === "lastmonth") return [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 1)]
  if (kind === "all") return [new Date(0), new Date(8.64e15)]
  if (kind === "custom" && from && to) return [sod(from), new Date(+sod(to) + DAY)]
  return [t, new Date(+t + DAY)]
}
export const inR = (iso: string, r: Range) => {
  const x = new Date(iso)
  return x >= r[0] && x < r[1]
}

export const recNo = (n: number) => "R" + String(n).padStart(5, "0")
export const phoneOK = (p?: string) =>
  /^(0[789]\d{9}|234[789]\d{9})$/.test(String(p || "").replace(/\D/g, ""))
export const waPhone = (p?: string) => (p || "").replace(/\D/g, "").replace(/^0/, "234")
export const initials = (n: string) =>
  String(n || "?")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

/* ---------- CSV ---------- */
const csvCell = (v: unknown) => {
  const s = String(v ?? "")
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}
export const toCSV = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\n")
export function parseCSV(t: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let f = ""
  let q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          f += '"'
          i++
        } else q = false
      } else f += c
    } else if (c === '"') q = true
    else if (c === ",") {
      row.push(f)
      f = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++
      row.push(f)
      rows.push(row)
      row = []
      f = ""
    } else f += c
  }
  if (f !== "" || row.length) {
    row.push(f)
    rows.push(row)
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ""))
}

/* ---------- images ---------- */
export function readImg(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => {
      const im = new Image()
      im.onload = () => {
        const k = Math.min(1, 720 / Math.max(im.width, im.height))
        const c = document.createElement("canvas")
        c.width = Math.round(im.width * k)
        c.height = Math.round(im.height * k)
        c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height)
        res(c.toDataURL("image/jpeg", 0.6))
      }
      im.onerror = rej
      im.src = r.result as string
    }
    r.onerror = rej
    r.readAsDataURL(file)
  })
}
export const safeImg = (u: unknown) =>
  typeof u === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : ""

export const isFramed = () => {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}
