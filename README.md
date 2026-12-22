# Carveau POS (React)

Point of sale for Bammy Stores. It covers checkout, sales, products, stock, expenses, customer credit, reports, staff, stores, audit and system logs, and settings.

This is the React version of the original single-file app in `../src`. Every screen and feature has been carried over. It is built with Vite, React 19, TypeScript, Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com) (Radix base, lucide icons).

## Requirements

- **Node.js 20.19+ or 22.12+.** Vite 8 needs this. Older Node versions show a warning and can fail to load Vite's native bundler.
- npm

The project includes an `.nvmrc` that points to the current Node LTS release. If you use [nvm](https://github.com/nvm-sh/nvm), run `nvm use` in this folder before the commands below (or `nvm install` the first time).

## Commands

```bash
npm install
```

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Type-check, then build to `dist/` (an `index.html` plus assets) |
| `npm run build:single` | Build one self-contained `dist-single/index.html` that you can open from disk or host anywhere, like the original app (it uses `#sell`-style URLs) |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check only |

## Sample sign-in PINs

The app starts with sample data loaded. Clear it in **Settings → Backup & data** before real use.

| Person | Role | PIN |
| --- | --- | --- |
| Bamidele Ade | Owner | 1234 |
| Ngozi Okafor | Manager (Ikeja) | 2222 |
| Tunde Bakare | Cashier (Ikeja) | 3333 |
| Aisha Bello | Stock officer (Ikeja) | 4444 |

## Where things live

```
src/
  main.tsx              loads saved data, then renders the app inside the theme provider
  App.tsx               picks the screen from the URL (/sell, /products …), permission checks, toasts, dialog host
  index.css             theme tokens (brand teal, warning, success), print styles
  lib/
    types.ts            data types (Product, Sale, Customer …)
    constants.ts        roles, permissions, units, payment methods, limits
    store.ts            the data store: commit/save/sync, sign-in, lookups, metrics
    audit.ts            tamper-evident audit chain (hash-linked change log)
    seed.ts             sample data
    io.ts               receipts, printing, downloads, copy to clipboard
    format.ts           money, dates, CSV, phone helpers
    ui-state.ts         screen state kept across navigation (cart, filters, tabs)
    router.ts           URL routing: useView(), go(), href()
  components/
    ui/                 shadcn components (added with the shadcn CLI)
    app-shell.tsx       sidebar, header, store picker, theme toggle
    dialogs.tsx         dialog stack: openModal(), ask(), approve() (manager PIN)
    common.tsx          page header, stat cards, stock badges, filter bars, selects
    *-dialog(s).tsx     receipt, customer and product dialogs
  views/                one file per screen
```

### How data flows

- All records are kept in one object, `db.S`.
- Each change edits it and then calls `commit()`. Commit records the change in the audit chain, saves to `localStorage` under the key `carveau-pos-v1`, syncs online when that is available, and re-renders. Components subscribe through `useStore()`.
- Dialogs are opened from code: `ask()` and `approve()` return promises, just as the original app's helpers did.

## URLs and hosting

Each screen has its own address: `/sell`, `/products`, `/settings` and so on. Links, the back button and bookmarks all work. Old `/#sell` bookmarks redirect to `/sell`.

The server must answer **every path** with `index.html`, or refreshing on `/sell` gives "404 Not Found". The dev and preview servers (`npm run dev`, `npm run preview`) already do this. When you deploy `dist/`, add a fallback rule:

| Host | Rule |
| --- | --- |
| Netlify | a `public/_redirects` file with the line `/*  /index.html  200` |
| Vercel | `vercel.json`: `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }` |
| nginx | `location / { try_files $uri /index.html; }` |
| Apache | `FallbackResource /index.html` in `.htaccess` |

If the app lives in a sub-folder, such as `example.com/pos/`, build with `BASE_PATH=/pos/ npm run build`.

If you can't add a fallback rule (a plain file host, or opening the file from a USB stick), use `npm run build:single` instead. That version keeps `#sell`-style URLs, which need no server setup.

## Notes

- **Saved data.** Records stay in the browser on this device. Download a backup regularly from **Settings → Backup & data**. Backups use the same format as the original app, so a backup from the original restores here.
- **Printing.** Receipts print through the browser, sized to the paper width set in **Settings → Receipt printer**. When the app runs inside a frame that blocks printing, it downloads a print-ready file instead.
- **Theme.** Light, dark or system, set from the header button or **Settings → Appearance**.
- **What changed from the original:**
  - Built from shadcn components.
  - Screens have their own paths (`/sell`) instead of `#sell`, except in the single-file build.
  - Wide tables scroll sideways on phones instead of stacking.
  - The "d" keyboard shortcut for the theme was removed.
  - Version 2.0.0.
- **Tests.** The Playwright tests in `../tests` are written for the original build in `../dist` and have not been ported yet.

## Adding shadcn components

```bash
npx shadcn@latest add <component>
```

## Before going live

This version is a working pilot. A production system with several tills also needs:

- a server and database, so every till shares the same records live
- PIN checks and approvals done on the server, not in the browser
- the audit log written on the server, where nobody can change it
- offline use, with sync once the internet comes back
