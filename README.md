# CarveauPOS

Point of sale for businesses with one or more stores. It covers accounts, checkout, sales, products, stock, expenses, customer credit, reports, staff, stores, audit and system logs, and settings.

This is the Next.js version of the original single-file app in `../src`. Every screen and feature has been carried over. It is built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com) (Radix base, lucide icons).

## Requirements

- **Node.js 20.19+ or 22.12+**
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
| `npm run dev` | Start the dev server at http://localhost:3000 |
| `npm run build` | Type-check and build for production |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check only |

## Accounts and signing in

- A business signs up at `/signup` with an email and password. That person is the **owner**.
- `/onboarding` then asks for the first store and, optionally, staff. More can be added under **Stores** and **Staff**.
- The owner gives each staff member an email, password, role and store. Everyone signs in at `/`.
- Owners and managers also have a 4-digit **approval PIN**, typed at the till to approve discounts, refunds and stock counts. It is not used to sign in.

**This is a stand-in until the backend exists.** Accounts and records are kept in one browser, so an account made on one device does not work on another. No emails are sent, so there is no email verification, staff invitation or password reset. All account code is in `src/lib/auth.ts`, the file to connect to the API.

Signing in needs `https` or `localhost`, because browsers only allow password hashing there. To test from a phone, use `npx next dev --experimental-https`.

### Demo store

The sign-in page has buttons for these accounts. The password for all of them is `demo1234`.

| Role | Email | Approval PIN |
| --- | --- | --- |
| Owner | owner@bammy.test | 1234 |
| Manager | manager@bammy.test | 2222 |
| Cashier | cashier@bammy.test | none |
| Stock officer | stock@bammy.test | none |

## Where things live

```
src/
  app/                  URLs only: each page.tsx is a few lines that load a component
    layout.tsx          page skeleton, theme script, print area
    globals.css         theme tokens (brand teal, warning, success), print styles
    not-found.tsx       sends unknown addresses home
    (auth)/             sign-in (/), /signup, /onboarding
    (pos)/              signed-in screens, one folder per URL (/sell, /products …)
      layout.tsx        sign-in and permission checks, sidebar and header
      error.tsx         shown when a screen crashes
  components/
    auth/               sign-in, sign-up and onboarding
    pos/                one file per POS screen, plus the receipt, customer and product dialogs
    layout/             providers, sidebar and header, permission guard, theme, logo
    shared/             used by many screens: page header, filter bars, ask() and approve()
    ui/                 shadcn components (added with the shadcn CLI)
  hooks/
    use-mobile.ts       true on phone-sized screens
  lib/                  no UI in here, except the icons in screens.ts
    auth.ts             accounts: sign-up, sign-in, passwords (replace with API calls)
    store.ts            the data store: commit/save/sync, session, lookups, metrics
    screens.ts          every screen's title, permission and menu icon
    types.ts            data types (Product, Sale, Customer …)
    constants.ts        app name, roles, permissions, units, payment methods, limits
    audit.ts            tamper-evident audit chain (hash-linked change log)
    seed.ts             sample data
    io.ts               receipts, printing, downloads, copy to clipboard
    format.ts           money, dates, CSV, phone helpers
    ui-state.ts         screen state kept across navigation (cart, filters, tabs)
```

### How data flows

- All records are kept in one object, `db.S`.
- Each change edits it and then calls `commit()`. Commit records the change in the audit chain, saves to `localStorage` under a separate key for each business, syncs online when that is available, and re-renders. Components subscribe through `useStore()`. Every screen must call it, or it will not update after a `commit()`.
- Dialogs are opened from code: `ask()` and `approve()` return promises, just as the original app's helpers did.

## URLs and hosting

Each screen has its own address: `/sell`, `/products`, `/settings` and so on. Old `/#sell` bookmarks still work for signed-in users.

Host it anywhere that runs Next.js: Vercel, or any Node server with `npm run build` and `npm start`.

If the app lives in a sub-folder, such as `example.com/pos/`, set `BASE_PATH=/pos` when you build and when you start it.

Screens render only in the browser, because records and the session are kept there. Code that uses `window` or `localStorage` must run inside a component, an event handler or `boot()`, not when a file is first loaded.

### Removing a screen

Delete its folder in `app/(pos)/`, its file in `components/pos/`, its entries in `lib/screens.ts` and its key in `NAVGROUPS` in `components/layout/app-shell.tsx`. Then run `npm run typecheck`, and search for links to its URL.

## Notes

- **Saved data.** Records stay in the browser on this device. Download a backup regularly from **Settings → Backup & data**. Backups use the same format as the original app, so a backup from the original restores here. Records belong to one web address, so changing the domain or port starts empty: download a backup first, then restore it at the new address. Backups never contain passwords.
- **Printing.** Receipts print through the browser, sized to the paper width set in **Settings → Receipt printer**. When the app runs inside a frame that blocks printing, it downloads a print-ready file instead.
- **Theme.** Light, dark or system, set from the header button or **Settings → Appearance**.
- **What changed from the original:**
  - Built from shadcn components.
  - Screens have their own paths (`/sell`) instead of `#sell`.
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
