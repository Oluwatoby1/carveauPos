# CarveauPOS: read this first

The owner of this project should not have to explain it again. Read this file and [README.md](README.md) ("How it works" and "Plan for the backend") before answering or changing anything. When a decision below changes, update both files in the same piece of work.

## What we are building

CarveauPOS is a point of sale and store management app for local walk-in shops, mostly in Nigeria. This repository is the Next.js frontend. **There is no backend yet**: we are settling the UI flow first, and data lives in `localStorage`.

## Decisions already made

- **Owners** sign up with email and password, create stores, and switch between them. They see one store at a time. There is deliberately no overview across stores.
- **Staff** sign in with a **staff ID and 4-digit PIN**, never an email. An ID belongs to one person, one role and one store. Someone working in two stores has two IDs, and signs out to change store.
- **Only owners add staff.** Managers cannot. The app generates the ID (store name plus digits, such as `IKEJA-4827`) and a temporary PIN, shown once. Staff choose their own PIN at first sign-in. Owners can reset a PIN, but never see the one staff chose.
- **Staff profiles are read only.** Staff can change only their PIN, in a pop-up that then signs them out. Names, roles, IDs, deactivation and reactivation belong to the owner, to prevent fraud. Deactivating needs a reason, which is logged. Only active staff count towards the plan limit.
- **Logs:** managers see Activity for their store. The Audit log and System log are for the owner only.
- **Passwords and PINs have an eye button**, except the approval PIN typed on a staff member's screen, where the cashier could read it.
- **Five wrong tries** lock an ID for 15 minutes.
- **Refunds, discounts and stock counts** by cashiers and stock officers need approval by a manager of that store or the owner: a PIN typed by that person on the staff member's screen, or a request answered from their own screen. The first answer wins.
- **Transfers** can be recorded before the money arrives. The cashier who sold it, a manager or the owner confirms it, and their name is kept.
- **Closing a store** keeps its records but stops it selling and stops its staff signing in. Only the owner can close, view or reopen it.
- **Forgotten owner password:** screens only until the backend can send email. They must not change a password before then.
- **Customers and their debts** are separate for each store.

Rejected, so do not suggest again without a new reason: email accounts or email invitations for staff (walk-in shop staff may not use email, and one email could not work for two businesses), staff switching store without signing out, and one shared PIN per store. Auto-lock after a few idle minutes was postponed by the owner, not rejected. Shifts with a cash count, and suppliers with what is owed to them, were built and then removed at the owner's request: do not add them back unless asked.

## Where we are

1. Done: moved from React and Vite to Next.js.
2. Done: staff ID sign-in, temporary PINs, PIN reset, and the approval flow.
3. Done: CI with GitHub Actions on every pull request (lint, type check, build). The owner chose to add automated tests later, once the API is connected.
4. Done: transfer confirmation, closing a store, staff actions and details, forgotten password screens.
5. Next: deployment. Vercel was suggested, not decided.
6. Later: remove or change screens in the UI, then build the backend and connect it. Its technology and hosting are not chosen yet.

## Working in this code

- `src/app` holds URLs only; screens are in `src/components/pos`, sign-in pages in `src/components/auth`, logic in `src/lib`.
- Every screen must call `useStore()`, or it will not update when data changes.
- `src/lib/auth.ts` and `src/lib/approvals.ts` stand in for the API. Keep account and approval rules there, not in components.
- Never save passwords or PINs in `db.S`: it goes into backups. They belong in the accounts storage in `auth.ts`, hashed.
- Before saying something is done, run `npm run lint`, `npm run typecheck` and `npm run build`. If the build fails on `.next/dev/types`, stop the dev server, delete `.next/dev` and build again.

## Working with the owner of this project

- Use simple, plain English and concrete examples with shop staff.
- When they say "no code yet", only discuss and plan.
- Commit or push only when they ask. Work on a branch, not on `main`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
