# CarveauPOS

Point of sale and store management for walk-in shops. A business owner creates an account, adds stores, and gives staff access to each one.

This repository is the **frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com). The backend does not exist yet, so for now all data stays in the browser. The aim of this stage is to settle the UI flow before building the API.

## How it works

### Who can do what

| | Owner | Staff (manager, cashier, stock officer) |
| --- | --- | --- |
| Signs in with | Email and password | Staff ID and 4-digit PIN |
| Account made by | Themselves, at `/signup` | The owner, in **Staff** |
| Stores | Every store they created, one at a time | The one store their ID belongs to |
| Changing store | Store picker in the header | Sign out, then sign in with their ID for the other store |

- There is **no overview of all stores together**. Every screen shows only the open store.
- Someone who works in two stores has **two staff IDs**, each with its own role and PIN. The IDs are not linked.
- Only the owner can add staff, reset PINs or deactivate someone.
- Managers see **Activity** for their store. **Audit log** and **System log** are for the owner only.

### Staff IDs and PINs

1. The owner adds a person's name and role. The app creates a staff ID from the store name and random digits, such as `IKEJA-4827`, and a temporary PIN.
2. Both are shown **once**, to copy, print or send on WhatsApp.
3. At first sign-in a pop-up makes the person choose their own PIN. It cannot be closed. After that nobody else knows it, so what is done with an ID can be trusted to be theirs.
4. If they forget it, the owner resets it and the same steps repeat.

Staff can open their profile from the bottom of the sidebar. It is **read only**, except for changing their PIN, which signs them out. Only the owner can change a name, phone or role, or deactivate someone, so nobody can hide what they did.

IDs are unique across every business, never change and are never given to someone else. Five wrong tries lock an ID for 15 minutes; a PIN reset unlocks it at once.

The owner manages staff from the **⋮** menu in **Staff**: view their work, edit details, reset PIN, deactivate or reactivate. Deactivating asks for a reason and signs the person out. Only active staff of open stores count towards the plan limit.

### Transfers

At checkout the cashier ticks **The money is in our account**, or leaves it empty if the transfer has not arrived. The sale then stays marked until the cashier, a manager or the owner confirms it, and the receipt says "Unconfirmed Transfer". If the money never comes, refund the sale to put the items back in stock.

### Closing a store

The owner can close a store in **Stores**. Its staff can no longer sign in, it cannot sell, and it stops counting towards the plan limit. Its records are kept: the owner can still open it to look, and can reopen it at any time.

### Forgotten password

`/forgot-password` and `/reset-password` are **screens only**. No email is sent and no password is changed until the backend exists.

### Approvals

Refunds, discounts and stock counts by a cashier or stock officer need a manager of that store, or the owner. Each of the three can be turned off in **Settings → Approvals**.

- **Someone is nearby:** they pick their name and type their own PIN on the staff member's screen. Managers use their sign-in PIN. The owner has a separate approval PIN.
- **Nobody is nearby:** the staff member sends a request. Managers and the owner get a pop-up and see it in **Approvals**, where they tap Approve or Reject. No PIN is needed, as they are signed in as themselves.

| While a request waits | What happens |
| --- | --- |
| Refund | The sale stays completed, and no money is given back |
| Discount | The sale is held, so the cashier can serve the next customer |
| Stock count | Quantities do not change. Approving adds the *difference* found, so sales made since the count are kept |

The first answer wins. Anyone who answers later is told, for example, "Already approved by Ngozi Okafor". A receipt can have only one refund request waiting.

Cashiers see only their own held sales and requests. Managers and the owner see everyone's in that store.

## Requirements

- **Node.js 20.19+ or 22.12+**
- npm

The project includes an `.nvmrc` that sets the Node version, which CI also uses. If you use [nvm](https://github.com/nvm-sh/nvm), run `nvm use` in this folder before the commands below (or `nvm install` the first time).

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

## CI

GitHub Actions runs one check, called **Checks**, on every pull request and again when `main` changes: lint, type check and production build. The steps are in `.github/workflows/ci.yml`.

There are no automated tests yet. They will be added once the API is connected, as the app still uses sample data. Nothing is deployed yet.

## Trying it out

Each browser tab has its own sign-in, and tabs share records. To see approvals live, sign in as the cashier in one tab and the manager in another.

Signing in needs `https` or `localhost`, because browsers only allow PIN and password hashing there. To test from a phone, use `npx next dev --experimental-https`.

### Demo store

The sign-in page has buttons for the first four accounts.

| Role | Store | Sign in with | Password or PIN |
| --- | --- | --- | --- |
| Owner | all | owner@bammy.test | demo1234 (approval PIN 1234) |
| Manager | Ikeja | IKEJA-1001 | 2222 |
| Cashier | Ikeja | IKEJA-1002 | 3333 |
| Stock officer | Ikeja | IKEJA-1003 | 4444 |
| Manager (the same person as the cashier) | Yaba | YABA-2001 | 5555 |

## Where things live

```
src/
  app/                  URLs only: each page.tsx is a few lines that load a component
    layout.tsx          page skeleton, theme script, print area
    globals.css         theme tokens (brand teal, warning, success), print styles
    not-found.tsx       sends unknown addresses home
    (auth)/             sign-in (/), /signup, /onboarding, forgotten password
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
    auth.ts             accounts, staff IDs, PINs and the 5-try lock (replace with API calls)
    transfers.ts        confirming bank transfers
    approvals.ts        refund, discount and stock count requests (replace with API calls)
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

- **Saved data.** Records stay in the browser on this device. Download a backup regularly from **Settings → Backup & data**. Backups use the same format as the original app, so a backup from the original restores here. Records belong to one web address, so changing the domain or port starts empty: download a backup first, then restore it at the new address. Backups never contain passwords or PINs, so staff restored into another business need a PIN reset.
- **Printing.** Receipts print through the browser, sized to the paper width set in **Settings → Receipt printer**. When the app runs inside a frame that blocks printing, it downloads a print-ready file instead.
- **Theme.** Light, dark or system, set from the header button or **Settings → Appearance**.
- **What changed from the original:**
  - Built from shadcn components.
  - Screens have their own paths (`/sell`) instead of `#sell`.
  - Wide tables scroll sideways on phones instead of stacking.
  - The "d" keyboard shortcut for the theme was removed.
  - Version 2.0.0.

## Adding shadcn components

```bash
npx shadcn@latest add <component>
```

## Plan for the backend

Nothing here is built yet. In the browser version, anyone with developer tools can change the data, so **do not use it with real customers**.

### Tables

| Table | Main columns |
| --- | --- |
| `users` (owners) | id, name, email (unique), password_hash, approval_pin_hash |
| `businesses` | id, owner_id, name, plan |
| `stores` | id, business_id, name, address, phone, closed_at |
| `staff` | id, store_id, staff_code (unique), name, phone, role, pin_hash, must_change_pin, failed_attempts, locked_until, status |
| `approval_requests` | id, store_id, type, record_id, details, reason, requested_by, status, decided_by, decided_at |
| `password_resets` | id, user_id, token_hash, expires_at, used_at |
| `products`, `sales`, `expenses`, `customers` … | each has a `store_id`; each sale also records who made it, and for transfers: status, confirmed_by, confirmed_at |

Customers and their debts belong to one store.

### Rules the server must enforce

- Check the person's role and store on **every request**. Never trust a role or store sent by the frontend.
- Lock an ID after 5 wrong tries, and also limit wrong tries from one device across many IDs. A 4-digit PIN has only 10,000 combinations.
- End a person's other sessions when their PIN changes, is reset, or they are deactivated.
- Decide a request with an update that applies **only while its status is still pending**, in the same transaction as the refund or stock change. Two managers can then never refund twice.
- Refuse sign-in and every request from staff of a closed store or a deactivated ID.
- Password reset links: store only a hash of the token, let it work once, end it after about 30 minutes, and give the same answer whether or not the email has an account.
- Allow one waiting refund request per receipt.
- Give out receipt numbers and check stock inside the sale's transaction, so two cashiers cannot sell the last item twice.
- Write the audit log on the server, where nobody can change it.

### Later

- Deployment
- Automated tests, once the API is connected
- Live updates and phone notifications for approvals
- Email verification for owners, and sending the password reset email
- Auto-lock after a few idle minutes
- Offline use, with sync once the internet comes back
