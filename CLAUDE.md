# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Vue 3 + Vuetify frontend for a household budgeting dashboard. Consumes a Flask backend API to visualize transactions, cash flow, category spending, and CSV import workflows.

**Tech Stack**: Vue 3, TypeScript, Vuetify 3, Pinia, Axios, Vite, unplugin-vue-router (file-based routing)

## Development Commands

```bash
npm install       # Install dependencies
npm run dev       # Dev server on port 5173
npm run type-check  # TypeScript check (pre-existing errors exist in main.ts / tsconfig, ignore them)
npm run build     # Production build
npm run lint      # Lint and auto-fix
```

### Local dev service (launchd agent)

On this machine `npm run dev` runs as a launchd user agent instead of being started manually: `~/Library/LaunchAgents/com.graham.budget-fe.plist` runs `npm run dev` in this repo directory (Vite dev server, port 5173, starts at login, auto-restart on crash). It sources `~/.nvm/nvm.sh` first, so it uses nvm's default Node (24 LTS). Vite's HMR usually picks up edits live, but restart it to confirm a clean start after config changes:

```bash
launchctl kickstart -k gui/$(id -u)/com.graham.budget-fe                       # restart
launchctl print gui/$(id -u)/com.graham.budget-fe | grep -E 'state|last exit'  # status
tail -f ~/Library/Logs/budget/budget-fe.log                                    # logs
```

The backend (`budget` repo) has an equivalent `com.graham.budget-api` agent plus the scheduled import/backup jobs, see that repo's `CLAUDE.md`.

## Architecture

### Time Window Navigation

The dashboard has a **sliding month window** controlled by `transactionStore.monthsAgo`. This is the central piece of state that all data components react to. The focus month is `monthsAgo + 1` months back from today, and the store **defaults to `-1`, so the focus month is the current calendar month**.

- `monthsAgo = -1` → focus month is this month (the default)
- `monthsAgo = 0` → focus month is last month
- The month pager in `dashboard.vue` steps it, clamped to `-1` at the near end and `maxMonthsAgo` at the far end (normally `2`, so three months back)

**When `monthsAgo` changes**, `dashboard.vue` watches it and calls `transactionsStore.fetchTransactions()`, which computes a `from_date` of `max(monthsAgo + 12, 12)` months ago. 12 months of history feed the cash-flow sparkline and recurring-charge detection, while display components filter to their own windows.

**The demo household pins its focus month** (`src/utils/demoFocus.ts`). Its transactions are a one-off static seed covering a single month, and nothing re-seeds them, so once the calendar moved past that month every figure read 0, on the demo dashboard and on the landing-page previews that share these stores. `pinDemoFocusMonth()` is called after the household loads and before transactions are fetched, in both `dashboard.vue` and `index.vue`. The offset is recomputed from a fixed target month on each load, so it keeps resolving to the same calendar month instead of drifting, and `maxMonthsAgo` widens for the demo so the pager can still reach it. This is a stopgap: the real fix is a backend seed script that writes transactions relative to today (`scripts/seed_demo_data.sql`, currently missing), after which `demoFocus.ts` can go.

### Transaction Store (`src/stores/transaction.ts`)

The store holds all fetched transactions and exposes:

- **Classification helpers**: `isIncome` / `isExpense` / `isTransfer` (exported from the store module) are the single definition of income vs expense. Transfer is `category === "Transfer"`. Otherwise the backend's `income` flag decides, **not the amount's sign**: a refund is an expense with a positive amount, so it nets down its category in every signed sum. Any new component that splits income from spending must use these helpers, not `amount >= 0`. Keep `amount >= 0` only for colouring (money in is still green).
- **Filtered getters**: `incomeTransactions`, `expenseNeedTransactions`, `expenseWantTransactions`, `transferTransactions`, built on the helpers above
- **`net_incomes` getter**: Array where `net_incomes[n]` = `{ income, expensesNeed, expensesWant }` aggregated for the month that is `n` months ago from today (`[0]` = current partial month). The focus month is `net_incomes[monthsAgo + 1]`. Used by `NetIncome`, `NetTrend`, and `SavingsRate`.
- **`monthsAgo`**: The active window offset, all display components derive their date ranges from this

### API Layer (`src/api.ts`)

Axios instance pointed at `VITE_API_BASE_URL` (default `http://localhost:5000/api`). Key note: `getTransactions` accepts an optional `from_date` string (`YYYY-MM-DD`) which the store passes based on `monthsAgo`. Many calls still hardcode `user_id: 1` / `household_id: 1`.

### Component Data Flow

1. **`src/pages/dashboard.vue`**: Orchestrates the dashboard. Fetches the household first (other fetches derive IDs from it), then the rest in parallel. Watches `monthsAgo` to re-fetch transactions. Contains navigation buttons that mutate `monthsAgo`. Content is split into `v-tabs`/`v-window` tabs, **Overview**, **Insights**, **Net Worth**, and **Transactions** (the tab shows a warning badge with the uncategorized count). The window has `:touch="false"` so horizontal table scrolling doesn't switch tabs.

   Every tab body is a `.board` (a vertical flex stack on a 16px rhythm) holding full-width cards and `.band` two-column grids. **Overview** reads top to bottom: `KpiStrip` → `NetWorthSummaryBar` → full-width `CashFlow` → a band of `SpendingMix` + `FiftyThirtyTwenty` → the full-width **Budget Analysis** card (AI prose via `src/markdown.ts`, running the card's full width) → a band of `BudgetTargets` + `RecurringCosts`. **Insights** is a single full-width card holding the `Categories` drill-down. `CashFlow.vue` merges the old NetIncome/NetTrend cards: focus-month net with deltas vs. prior month and 3-month average, plus the mode-toggle sparkline. `SavingsRate.vue`, `NetIncome.vue`, and `NetTrend.vue` still exist but are no longer placed.

   Targets appear once on Overview, as `BudgetTargets` (the editable bars card). A read-only `TargetsTable` variant existed briefly and was removed as a duplicate, `BudgetAnalysisCard`'s `hide-targets-section` still suppresses the AI's prose version of the same section so it isn't stated twice.

   **A fresh analysis rewrites the household's budget targets** (backend advisor feature). `BudgetAnalysisDialog` lists the response's `target_changes` (old → new, or new/removed) above the prose and calls `budgetTargetStore.fetchTargets()` so `BudgetTargets` doesn't show stale limits; a cached response has no changes. The AI now titles its section "Updated targets", which `hide-targets-section` (matching "Spending vs. targets") doesn't hide, so the Overview card shows the change list too. The dialog also has a collapsible **"Context for your advisor"** panel (`HouseholdNotes.vue` → `householdStore.updateNotes()` → `PUT /household/<id>/notes`): free-text facts the analysis trusts over its own guesses. Notes only apply to the next analysis, so saving offers "Regenerate now". `CategoryRuleForm` has an optional exact **amount** (signed; blank = any amount) for payees whose descriptions all look alike, shown as the Amount column in `CategoryRulesManager`, and an optional **bank** (combobox of the household's `Account.bank` values; blank = any bank), shown as the Bank column. A rule created from a transaction is prefilled with that transaction's amount and its account's bank; clear either to widen the rule.
2. **`CategoryTable.vue`**: A hand-rolled three-level drill-down grid, category → sub-category → transaction, where all three levels share one `26px | 1fr | minmax(72,104)px ×3 | share` grid so nothing shifts as rows open. Columns are the two prior months plus the focus month (highlighted via `.col-head--focus`) and a Share percentage (relative to the grand total at level 1, to the parent category at level 2). The number columns give ground before the name column does, so the table survives a narrow container. **Level 3 lists every transaction in the 3-month window**, each one's amount rendered in its own month's column (the other two cells stay blank), newest first, so a sub-category's three monthly totals decompose diagonally down the columns. Sorting is on the parsed date, not the string: the API's date strings are not lexicographically ordered. One category and one sub-category are open at a time; opening a category clears the open sub-category, and paging `monthsAgo` closes both. Transaction rows carry the category/sub-category editors and the need toggle on a second line under the merchant, since the month cells now hold data. Derives `month1/month2/month3` as `computed` refs from `monthsAgo` (year-aware comparison); headers and row data both react to navigation. Below 700px the whole table restacks (name + meta left, amount right, `.drill__narrow-only` swaps in the transaction's own figure since the month columns are gone) rather than scrolling horizontally.
3. **`TransactionsTable.vue`**: `filteredItems` is a `computed` that filters to the active 3-month window using `windowStart`/`windowEnd` derived from `monthsAgo`.

   **No virtual scrolling.** Every row is rendered in a plain `overflow: auto` box (desktop: max `70vh`, sticky column header; mobile: page scroll). It used `v-virtual-scroll` until 2026-10-27, which jumped constantly. The rows vary in height, Vuetify sizes unmeasured rows at the *smallest* height it has seen, and it throws away all measured heights whenever `items` changes, which was on every edit and every keystroke in a category box. Rendering ~600 rows stays fast only because rows are cheap, so keep them that way:
   - Each desktop row is **`TransactionTableRow.vue`**, a component so that a change re-renders that row only. The category/sub-category comboboxes are mounted **only on the row being edited** (`editingId`; click the category cell). They edit a local draft that is emitted as `save` when focus leaves the cell. Binding a combobox straight to the transaction made every keystroke rebuild the whole list (~100-200 ms per key in dev mode).
   - Checkboxes are native `<input>`s, and the type and row-action menus are **one shared `v-menu` each**, anchored with `:target` to the clicked button, not a `v-menu` per row.
   - `isReview` / `kindColor` / `kindLabel` live in `stores/transaction.ts` next to `isIncome`, shared by the row and the mobile cards. (`TransactionRow.vue` is an older, unused component, not the table's row.)
   - Mounting all rows takes ~350 ms in dev mode (switching to the "All" tab); a save costs one ~100 ms re-render, mostly the rest of the dashboard recomputing from the store.
4. **`CashFlow.vue`**: Reads `net_incomes[monthsAgo + 1]` for the focus-month headline/deltas and `net_incomes[monthsAgo + 1..12]` for the sparkline (up to 12 points ending at the focus month).

### Global Utilities

`formatDate(date)` and `formatCurrency(amount)` are registered on `app.config.globalProperties` in `src/main.ts` and are available in **templates only**. They are not importable. Using them in `<script setup lang="ts">` will cause TypeScript errors, keep logic that needs them in the template.

### Component Organization

- **`src/pages/`**: Route pages, `index.vue` is the only page
- **`src/components/common/`**: Reusable primitives: `SurfaceCard`, `Dialog` (fullscreen on xs screens), `SectionHeader`, `CategoryTable` (`HeroBanner` exists but is no longer used, replaced by the page header in `index.vue`)
- **`src/stores/`**: Pinia stores: `auth`, `household`, `user`, `account`, `transaction`, `import`, `categoryRule`, `budgetTarget`

### Dashboard Cards

All focus-month cards read `transactionStore.focusMonthTransactions` (a getter for the month `monthsAgo + 1` back) so they react to window navigation:

- **`BudgetTargets.vue`**: per-category monthly limits vs. focus-month actuals with progress bars; upserts via the `budgetTarget` store. The single home for targets on Overview
- **`SpendingMix.vue`**: hand-rolled SVG donut of focus-month expense categories (top 6 + Other)
- **`FiftyThirtyTwenty.vue`**: needs/wants/savings share of income vs. the 50/30/20 rule, from `net_incomes`
- **`RecurringCosts.vue`**: client-side recurring-charge detection (same description normalization as the backend: digit tokens stripped; 3+ months, amounts within ±30%), with price-increase flags. Sits on **Overview** beside `BudgetTargets`, below the AI summary
- **`CategoryTable.vue`**: focus-month cells flag overspend (25%+ and ≥$25 above the prior two months' average). `Categories.vue` stacks three of them (Must-Haves / Nice-to-Haves / Income) inside a single full-width card on the Insights tab, no card-per-group nesting
- **`Transactions.vue`**: debounced search, CSV export of the active window, and a "Review (N)" queue that opens `TransactionReviewDialog` with a snapshot of `unknownTransactions`
- **`ImportReviewStack.vue`**: post-upload card stack shown by `ImportForm`, imported transactions first (editable category/sub-category/need, plus an Income checkbox on positive rows to mark a refund; Enter or "Save & Next" persists and advances), duplicates at the back with warning styling and Force Import / Skip actions. A force-imported duplicate flips in place into an editable card.

### Category Rules

User-defined categorization rules ("description contains X → category/sub-category/need/income") that the backend applies during import before falling back to AI. Managed two ways:

- **`CategoryRulesManager.vue`**: list/add/delete rules, opened from the "Rules" button in the page header
- **`TransactionsTable.vue`**: each row's ⋮ menu has "Create rule", which opens a `CategoryRuleForm` pre-filled from that transaction (so does the bulk bar with one row selected)

**Income vs refund editing** lives in `TransactionsTable.vue`. The desktop kind chip is a menu offering Income / Refund · Need / Refund · Want on positive rows (Need / Want on debits). The mobile detail sheet has an Income/Refund toggle. The bulk bar gets "Mark as refund" / "Mark as income" when the selection includes positive rows. The rule form's "Income source" checkbox sets the rule's `income`; leave it off for merchants so their refunds import as expenses.

`CategoryRuleForm.vue` owns the create call via `useCategoryRuleStore`; the store resolves `household_id` from the household store. Rules are not retroactively applied to existing transactions.

### Vuetify & Design System

Configured in `src/plugins/vuetify.ts` with MDI icons, light/dark themes, and SCSS settings at `src/styles/settings.scss`. Components are auto-imported via `vite.config.mts`.

The visual language (redesigned 2026-11-10 from a reference the owner liked) is a **dark forest-green, frosted-glass dashboard**: a deep green canvas (`#09100c`) with faint mint radial glows painted by `App.vue`'s `.app-frame`, translucent cards (`--glass` + `--glass-blur` backdrop blur + a `--glass-edge` 1px border, 18px radii), and one mint accent (`primary` `#6ee7a0`; filled buttons use `on-primary` dark ink, not white). Light mode is the same family on a pale sage canvas with a deeper green primary. Fonts: **Figtree** for body and figures (global `tabular-nums`), **Outfit** at light/regular weights for headings and big numbers; `--font-mono` now aliases the sans (no monospace face any more). Section eyebrows (`SectionHeader`'s label) are small uppercase mint; the global `.pill` is a quiet sentence-case label above a figure. Table headers (`.col-head`, `.v-table thead th`) are 11px uppercase at 45% opacity; header/total/nested rows use `--row-tint`/`--row-tint-strong`, open/hover rows `--row-open`. Menus and dialogs are frosted too (`global.css`, `.v-overlay__content > .v-card`), except fullscreen phone dialogs, which stay opaque. Use the tokens rather than solid `surface` backgrounds for new cards, or they will look like holes in the glass. Tokens live in `src/styles/tokens.css`; global overrides in `src/styles/global.css`. The category palette (`--cat-1`…`--cat-7`) is tuned for the green canvas, mint first; `SpendingMix.vue` keeps a literal copy for its SVG fills.

### Writing style

**Never use an em dash (`—`) in anything a user reads, or in code comments.** The owner does not use them, so every one in this repo was written by an AI and reads as such. Rewrite instead of substituting punctuation: usually the clause after the dash becomes its own sentence, or a comma works. Run `grep -rn ', ' src/ public/` before committing copy.

The only permitted use is the em dash as an empty-value glyph in a data cell (`AccountsManager.vue`, `KpiStrip.vue`), which is typography rather than writing.

Two related habits to avoid, both of which read as AI-authored:

- **Label stacking.** A small uppercase label above a heading that already says the same thing is noise. The page has two label systems on purpose: `.eyebrow` marks a section, `.card-label` states that a card holds live demo data. A third (`.feat-tag`) was removed for saying nothing the `<h3>` beneath it didn't.
- **Sentences that sound right but say nothing** ("Four screens. One clear picture."). Every claim should be one a competitor could not copy verbatim. Name the actual behaviour: three months side by side, one number for what the household costs to run.

The desktop shell is capped at `--page-max` (1312px) with `24px 32px 44px` padding.

App shell: `App.vue` is a two-column grid. On desktop a 248px frosted **sidebar** holds the brand + household name, the nav (Overview, Net worth, Insights, Transactions with an uncategorized-count badge, then Accounts / Household / Billing dialogs, then Help → `/contact`), a "Kept in <month>" card (focus-month income minus spending from `net_incomes`), and the user row (menu: Profile, Log out). A **mint pill slides between nav items**: `placePill()` measures the active button and animates the pill's `top`/`bottom` with different durations so the leading edge moves first and the trailing edge catches up (respects `prefers-reduced-motion`; the first placement snaps). The main column has a 64px translucent top bar (notifications / theme / settings / avatar). Below 960px the sidebar is hidden, the brand moves into the top bar and Log out moves into the settings menu. **The dashboard tab lives in the URL** (`/dashboard?tab=net-worth|insights|transactions`, bare `/dashboard` = Overview): `dashboard.vue`'s `activeTab` is a computed over `route.query.tab`, which is how the sidebar switches it. `dashboard.vue` opens with `.page-head`: today's date, a large light title (a time-of-day greeting on Overview, the section name elsewhere), one line of context, and on the right the segmented month pager (`‹ 📅 Month ›`) plus Import / Generate analysis / Rules.

On phones (`smAndDown`) the same tabs render as a `<v-tabs>` fixed bottom bar (`.nav-tabs--bottom`, frosted) with `stacked` icons over labels, `hide-slider` and `env(safe-area-inset-bottom)` folded into its padding; on desktop the `<v-tabs>` isn't rendered at all. `#home .v-container`'s bottom padding is what stops the last card hiding under the bar. The Overview tab leads with `KpiStrip.vue`: four stat tiles (Income, Spending, Net, Savings rate) for the focus month with dollar deltas vs. the prior month.

## Staying fresh (PWA)

`manifest.json` is `display: standalone` and there is **no service worker**, so nothing caches assets, but there is also no browser reload button once it's installed, and the SPA otherwise fetches once on mount and never again. Two things cover that, both in `dashboard.vue`:

- **Pull to refresh** (`common/PullToRefresh.vue`), enabled only under `smAndDown`. It claims the gesture only when `window.scrollY <= 0` and the drag is downward, applies a 0.45 rubber-band with a cap, and arms at 70px. Its `touchmove` listener must stay **non-passive** or `preventDefault()` can't suppress the native overscroll. `@refresh` hands over a `done` callback, the spinner stays up until the parent resolves it.
- **Refetch on foreground**: a `visibilitychange` handler refetches when the app becomes visible again and `lastLoadedAt` is older than `STALE_AFTER_MS` (5 min). This is the one that actually fixes "I came back to it tomorrow and the numbers were yesterday's".

Both route through `refreshAll()` → `fetchHouseholdData()`, which is the same parallel fetch the initial load uses. A refresh re-fetches data; it never reloads the page.

**The phone must not use the dev server.** Vite's HMR client (`@vite/client`) calls `location.reload()` once its websocket reconnects after a drop, and iOS kills that socket every time the home-screen app goes to the background, so every reopen was a full page reload (reported 2026-11-24). The dev server also cold-loads ~200 unbundled modules (~2 MB), against 10 hashed files for the build. `npm run serve` builds, then runs `vite build --watch` alongside `vite preview` (port `PREVIEW_PORT`, default 4173, same `/api` proxy). Edits still reach the phone after a ~3s rebuild, with no HMR client. The `preview-cache-headers` plugin in `vite.config.mts` marks `/assets/*` (content-hashed) `immutable` and everything else `no-cache`. **No service worker is possible**: `http://192.168.1.3` isn't a secure context, so the HTTP cache is the only asset cache. Since 2026-11-24 the launchd agent `com.graham.budget-fe-serve` runs it on **port 5174** (`http://192.168.1.3:5174`, LAN and Tailscale), which is the URL for the Home Screen. `com.graham.budget-fe` still runs the dev server on 5173. Details are in the backend repo's CLAUDE.md (Local dev service).

**Cold starts paint from a snapshot.** iOS still evicts a backgrounded PWA, and the next open is a cold start at `start_url` (`/`). `src/utils/snapshot.ts` keeps the last household/accounts/users/transactions/net-worth/budget-target data in localStorage (`dashboard-snapshot:v1`, ~40 KB for the demo, tagged with the user id, ignored after 30 days). `dashboard.vue` restores it before fetching, so the dashboard renders at once and the fetches refresh it in place. It's saved after every `fetchHouseholdData()`, never during a landing-page preview, skipped on a Stripe Checkout return, and `resetHouseholdStores()` clears it on login and logout. Related to that:
- The last dashboard tab is kept in localStorage (`dashboard-last-tab`) and reopened only when `/dashboard` was reached by the router's redirect from `/`, which is how a cold start arrives. A plain `/dashboard` still means Overview.
- `getTransactions()` (`api.ts`) now **throws** on failure. It used to return `[]`, which blanked every panel whenever a fetch failed (phone briefly off the tailnet) and would have saved that empty list into the snapshot. The store's `fetchTransactions` catches it and keeps what it has.

## Net worth balances

The backend doesn't save a balance entry that equals the previous one (to the cent; see the backend CLAUDE.md, `BalanceEntry`). `POST .../balances/` then returns `skipped: true` with the **existing** entry. `addBalanceEntry()` returns `{entry, skipped, message}`, and `netWorthStore.addBalance()` replaces that entry by id rather than adding it again, or the history would show it twice. `BalanceHistoryDialog` shows an info alert on a skip. The 45/90-day staleness badge in `NetWorthItems.vue` goes by the later of `current_balance_checked` (last recorded *or* re-confirmed) and `current_balance_date` (the demo seed has `modified` older than its effective dates), since a steady account's newest entry can be months old while SimpleFin re-confirms it daily. The "as of" date still shows when the balance last changed.

## Configuration

```
VITE_API_BASE_URL=http://localhost:5000/api   # in .env or .env.local
```

## Auth

**Google Sign-In only**, no passwords, no email/password forms. The backend verifies the Google ID token and returns its own session JWT, which is what every subsequent request carries.

- `authStore.loginWithGoogle(credential)` → `POST /auth/google/` → `{user, token}`; both persisted to localStorage. `authStore.restore()` reloads them, called from `main.ts` *before* the router's first navigation so the guard sees the right state.
- `api.ts` attaches `Authorization: Bearer <token>` from **the auth store, not localStorage**, a preview session (below) deliberately never touches localStorage but still needs authenticated calls. A 401 clears the session and reloads, except while previewing.
- **Routing, not conditional rendering, gates the app**: `router/index.ts`'s `beforeEach` bounces logged-out visitors to the landing page (`/`) and logged-in users off it to `/dashboard`. Pages behind the guard can assume a user exists.
- **Demo account**: `authStore.loginAsDemo()` → `POST /auth/demo/` mints a token for the seeded read-only demo household, a real, persisted session.
- **Preview session**: `authStore.startPreview()` authenticates as that same demo account *without* persisting, so the landing page can feed real dashboard components live data while staying on `/`. `previewing` keeps the app shell hidden. `authGeneration` guards `startPreview` itself against a slow preview fetch clobbering a real login that happened while it was in flight, don't remove it.
- **The preview shares the dashboard's stores**, which makes stale demo data a live hazard on first login. `resetHouseholdStores()` (`src/utils/session.ts`) wipes every household-scoped store; it's called on **login as well as logout** (`index.vue`'s login handlers, `App.vue`'s `logout()`), without it, signing in from the landing page carries the demo household straight into the new user's dashboard, and it only looks right after a refresh (by which point the router guard skips the landing page entirely, so no preview runs). Keep the store list in `resetHouseholdStores()` complete, a missed store is a data-leak-shaped bug between two accounts on the same browser.
  - A stricter version of this fix was tried once (`api.ts` stamping every request with `authGeneration` and rejecting stale in-flight responses via `axios.Cancel`) and broke login outright, so it was reverted, don't reintroduce response-level request cancellation here. `resetHouseholdStores()` on login covers the reported bug; the narrower race it doesn't cover (a preview fetch still in flight landing *after* the reset) is a much smaller risk than that outage was.
- Users invited to a household before ever logging in are placeholders with empty `first_name`; `App.vue` watches `authStore.user` and auto-opens the Profile dialog so they can fill it in.
- IDs resolve dynamically: `household`/`account`/`transaction` stores read `user.id` from the auth store; `user`/`transaction`/`categoryRule` stores read `household.id` from the household store. `dashboard.vue` fetches the household first, then the rest in parallel.
- Logout clears the auth store and calls `resetHouseholdStores()`.
- JWTs are stateless with a 30-day expiry and no revocation list, clearing the client copy on logout doesn't invalidate a leaked token.

## Billing

Stripe-hosted; the frontend never touches card details, it only redirects to a URL the backend returns.

- `SubscribeGate.vue` is the paywall `dashboard.vue` shows when `subscription_status` isn't `active`/`trialing`. Its `lapsed` prop splits the copy: unset = never subscribed (trial pitch), set = subscribed before and now canceled/past_due (resubscribe pitch, no trial).
- `BillingSettings.vue` is the settings-dialog panel, "Manage billing" (portal) once the household actually has a subscription, "Start free trial"/"Subscribe" otherwise. Key that off `subscription_status`, **not** `stripe_customer_id_set`: the backend creates the Stripe Customer when a Checkout session is *created*, not completed, so an abandoned checkout leaves a customer with nothing to manage.
- **Returning from Checkout**: Stripe redirects back to `/dashboard?checkout=success` immediately, but `subscription_status` is only written when the webhook lands, which can be a second or two later. `dashboard.vue` re-polls the household a few times (`CHECKOUT_POLL_*`) before falling through to the gate, so a just-paid user isn't shown the paywall. The redirect itself is never treated as proof of payment, only the webhook is.
- **Trial copy lives in `src/utils/billing.ts`** (`TRIAL_DAYS`, `isTrialEligible`). `TRIAL_DAYS` is copy only, the trial actually granted comes from `STRIPE_TRIAL_DAYS` in the backend's `routes/billing.py`, so change both together or the marketing will lie. `isTrialEligible` mirrors the backend's `is_first_subscription` check: the trial is granted once per household, so never advertise it to one that has subscribed before.
- The landing page (`pages/index.vue`) and `public/llms.txt` also quote the trial and price, grep for `TRIAL_DAYS` and `4.99` when either changes.

## Settings Dialogs

A `mdi-cog-outline` menu in the `App.vue` top bar opens `common/Dialog.vue`-hosted dialogs:

- **Profile** (`ProfileForm.vue`): edit own name/email via `authStore.updateProfile` (refreshes the member list after save)
- **Household** (`HouseholdForm.vue`): rename via `householdStore.updateName`; member list (blank-name placeholders show an "Invited" pill) and add-member-by-email via `userStore.addMember`
- **Accounts** (`AccountsManager.vue` + `AccountForm.vue`): list/add/edit accounts via the account store; bank is a fixed select of the importer keys, owner defaults to the logged-in user. SimpleFin-linked rows also get a per-account "Refresh Transactions" button.
- **Billing** (`BillingSettings.vue`): plan, status chip, and either the Stripe portal or a subscribe/trial button, see [Billing](#billing) above
- **SimpleFin wizard** (`SimplefinWizard.vue`) and **Import errors** (`ImportErrorsManager.vue`) are hosted the same way, opened from the household/integrations flow rather than the cog menu

## Known Constraints

- Pre-existing TypeScript errors in `main.ts` and `tsconfig.json` (node22 lib incompatibility), do not attempt to fix unless specifically asked
- No frontend test suite

## Landing page (`src/pages/index.vue`)

The marketing page embeds the **real** dashboard components as live previews (`KpiStrip`, `FiftyThirtyTwenty`, `BudgetTargets`, `Categories`, `RecurringCosts`, `NetWorthKpis`, `Transactions`, `BudgetAnalysisCard`), fed by the read-only demo account via `authStore.startPreview()`. **Any change to those components lands here too, check `/` after touching one.**

`index.vue` and `contact.vue` share a `.landing-root` block whose local names (`--card`, `--rule`, `--display`, …) are **thin aliases onto `tokens.css` and the Vuetify theme**, not a parallel system, so a token change reaches them. Rules when editing either page:

- **Never re-import the Google Fonts** or redefine the font stacks; `tokens.css` owns both. (Both pages used to, with a stale weight list that omitted Inter Tight 700.)
- Stay inside the app's visual language: frosted cards from the `--glass*` tokens, the mint primary, radii from `--radius`/`--radius-sm`/`--radius-xs`, hairlines from `--hairline`/`--hairline-soft`/`--glass-edge`. (The landing page still paints opaque `--card` surfaces; it was not restyled in the 2026-11-10 redesign beyond inheriting the new palette and fonts.)
- Micro-labels come in exactly two flavours, matching the app: a section eyebrow and a column/data label. Don't add a third.
- `--land-wrap` is deliberately 1200px, narrower than the app shell's `--page-max`, this page is prose-led and the wider measure breaks the hero headline's line breaks.
- `contact.vue` hides its own marketing nav when `authStore.user` is set, since `App.vue`'s top bar is already above it.

Two things it depends on:

- `BudgetAnalysisCard`'s `max-height` prop. The hero card is height-matched against the headline with `align-items: center`, so an unclamped analysis pushes the entire headline below the fold. The landing page passes `420px`; the Overview card runs unclamped.
- The KPI strips reflow on their **own** width (`container-type: inline-size` on a wrapper), not the viewport's, the landing preview card is ~500px wide inside a full-width viewport, which no media query can catch.
