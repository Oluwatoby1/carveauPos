import type { Metadata } from "next"
import "./globals.css"
import { AppProviders } from "@/components/layout/app-providers"

// The tab title is set in pos-guard.tsx and login-screen.tsx, because it includes the business name.
export const metadata: Metadata = {
  description: "Point of sale and store management",
  icons: { icon: `${process.env.BASE_PATH?.replace(/\/+$/, "") ?? ""}/favicon.svg` },
}

/* Sets the saved theme before the first paint, so dark mode does not flash white.
   Uses the same storage key as theme-provider.tsx. */
const themeScript = `(function(){var t=null;try{t=localStorage.getItem("carveau-theme")}catch(e){}
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
var r=document.documentElement;r.classList.add(t);r.style.colorScheme=t})()`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <div id="root">
          <AppProviders>{children}</AppProviders>
        </div>
        {/* receipts are written here by lib/io.ts and shown only while printing */}
        <div id="printArea" aria-hidden="true" suppressHydrationWarning />
      </body>
    </html>
  )
}
