# Home page design

`/home` is the authenticated landing page for everyday finance tasks. The page puts the account balance and **Add expense** first, followed by quick expense categories, the active budget, financial shortcuts, and recent transactions. The design uses the app’s existing Shadcn theme and switches with the app’s light, dark, or system preference.

## Color and surfaces

Use the semantic CSS variables in the application theme. The Home canvas, bottom navigation, and transaction panel use `--background`. The balance and budget cards, shortcut tiles, and transaction list use `--card`. The avatar, transaction icon containers, and loading placeholders use `--muted`.

- **Canvas and text.** `--background` is `oklch(1 0 0)` in light mode and `oklch(0.145 0 0)` in dark mode. `--foreground` is `oklch(0.145 0 0)` in light mode and `oklch(0.985 0 0)` in dark mode.
- **Cards.** `--card` is `oklch(1 0 0)` in light mode and `oklch(0.205 0 0)` in dark mode. `--card-foreground` follows the foreground values. The balance and budget cards use a thin border for definition.
- **Muted surfaces and text.** `--muted` is `oklch(0.97 0 0)` in light mode and `oklch(0.269 0 0)` in dark mode. `--muted-foreground` is `oklch(0.556 0 0)` in light mode and `oklch(0.708 0 0)` in dark mode. Use muted text for captions, inactive navigation, dates, and secondary links.
- **Primary actions.** `--primary` is `oklch(0.205 0 0)` in light mode and `oklch(0.922 0 0)` in dark mode. `--primary-foreground` is `oklch(0.985 0 0)` in light mode and `oklch(0.205 0 0)` in dark mode. In dark mode, **Add expense** and the central **Add** control use the brighter `--foreground` for their fill. The budget bar uses `--primary` over a 15% foreground track.
- **Borders and focus.** `--border` and `--input` are both `oklch(0.922 0 0)` in light mode. In dark mode, they are `oklch(1 0 0 / 10%)` and `oklch(1 0 0 / 15%)`, respectively. `--ring` is `oklch(0.708 0 0)` in light mode and `oklch(0.556 0 0)` in dark mode.
- **Errors and overspending.** `--destructive` is `oklch(0.577 0.245 27.325)` in light mode and `oklch(0.704 0.191 22.216)` in dark mode. The accompanying text identifies the error or over-budget amount.
- **Form selections.** The transaction type selector uses a muted track and a background-colored selected segment. Selected category and account chips use `--selection` for text, `--selection-border` for the outline, and `--selection-surface` for the fill. The light values are `oklch(0.43 0.17 252)`, `oklch(0.55 0.2 252)`, and `oklch(0.96 0.025 252)`. The corresponding dark values are `oklch(0.79 0.12 250)`, `oklch(0.65 0.19 252)`, and `oklch(0.25 0.04 252)`. The drawer and dialog use a 50% black backdrop.

The exact theme definitions live in [index.css](frontend/src/index.css).

## Typography

Use **Geist Variable** for headings and body text with `sans-serif` as the fallback. Headings and major balances use tight tracking. Financial values use tabular numerals where the interface displays comparable balances, amounts, or percentages.

- **30–36 px, 700 weight.** Total account balance. The size scales with viewport width within this range.
- **36 px, 600 weight.** Amount entry in the transaction drawer and dialog, with a separate ₹ prefix. The amount input uses a decimal keyboard.
- **24 px, 700 weight.** Remaining budget. The transaction details amount uses the same size at 600 weight.
- **18 px, 600 weight.** Greeting, section headings, and drawer or dialog title.
- **16 px, 500 weight.** Primary **Add expense** button label.
- **14 px.** Standard controls, cycle dates, transaction titles and amounts, and budget summary values. Transaction titles, amounts, and budget summary values use 600 weight.
- **13 px.** Secondary greeting.
- **12 px.** Category and shortcut tile labels, budget metric captions, and transaction metadata.
- **11 px, 500 weight.** Bottom navigation labels.

Format currency as INR with Indian digit grouping. Home summaries and compact rows omit trailing decimal zeros while retaining meaningful paise. Transaction details display two decimal places. The cycle date range uses short day and month labels, such as `11 Dec – 11 Jan`.

## Spacing, corners, and responsive layout

Use the existing 4 px spacing scale. Home uses 16 px horizontal page padding and 20 px between major sections on mobile, with 16 px padding inside the balance and budget cards. The typical internal gap is 12 px. Use 8 px between the two secondary buttons and between four-column tiles. At `sm` (640 px), page padding increases to 24 px. At `md` (768 px), Home becomes a two-column layout with a 24 px gap, the main content stays within 1024 px, and the greeting and recent transactions span both columns. Corner sizes derive from the theme’s `--radius` of `0.625rem`.

- **8 px (`rounded-md`).** Compact text-link focus boundary.
- **10 px (`rounded-lg`).** Base controls, the category search field, selected transaction type segments, and loading placeholders.
- **14 px (`rounded-xl`).** Home action buttons, category and shortcut tiles, the recent transaction container, and transaction icon backgrounds.
- **18 px (`rounded-2xl`).** Balance and budget cards, desktop dialog corners, and mobile drawer top corners.
- **Full rounding (`rounded-full`).** Circular avatar and central Add button, category and account chips, budget fill and track, and drawer handle.

Use 390 × 844 px as the reference viewport and account for widths from 320 to 430 px. The balance card and transaction controls lead the scroll. Long names and large amounts can wrap, and the cycle name and date range can move to separate lines. The shell includes top and bottom safe-area insets, and mobile page content reserves space for the fixed navigation.

## Components and iconography

Use Lucide line icons with the surrounding text color. Labeled icons are decorative for screen readers. Icon-only controls have accessible names.

### Greeting and balance card

- The **44 × 44 px** avatar uses a **20 px** `UserRound` fallback. The mobile greeting places the theme toggle beside **Settings**. The theme toggle uses `Sun` or `Moon` and a **44 × 44 px** target. **Settings** uses a **20 px** `Settings` icon inside a **44 × 44 px** target.
- The balance toggle uses **20 px** `Eye` and `EyeOff` icons inside a **44 × 44 px** target. Hiding the balance displays `₹••••••` with an accessible “Balance hidden” label.
- The salary cycle row uses a **16 px** `CalendarDays` icon and displays the cycle name and date range.
- **Add expense** is full width and **52 px** tall with a **20 px** `Plus` icon. **Add income** and **Transfer** are equal-width outline buttons, each **44 px** tall, with **16 px** `ArrowUp` and `ArrowLeftRight` icons. Transfer opens `/accounts#transfer`.

### Quick expense, budget, and shortcuts

- **Quick expense** uses a four-column grid of tiles at least **80 px** tall with **24 px** icons. It prioritizes up to three distinct categories from recent expenses, then fills open slots from category order. **More** uses `Grid2X2` and opens a filterable category picker with a **16 px** `Search` icon and **20 px** result icons.
- Category icons come from saved category data. Common mappings include `House`, `ShoppingBag`, and `Utensils`. Unknown category icons fall back to `Tag`.
- **Active budget** uses a **16 px** `ChevronRight` for **View budget**, an **8 px** progress bar, and three summary columns for **Spent so far**, **Allocated**, and **Unallocated**. Spending is the active cycle’s recorded expenses and savings through today. Remaining budget is allocation minus spending. When spending exceeds allocation, the text shows the actual utilization percentage and over-budget amount while the fill stops at 100%.
- **Financial shortcuts** use four tiles at least **64 px** tall with **24 px** icons. **Accounts** uses `Landmark` and opens `/accounts`. **Budget** uses `ChartPie` and opens `/cycles#active-budget`. **Savings** uses `PiggyBank` and opens `/transactions/history?type=saving`. **Cycles** uses `CalendarDays` and opens `/cycles`.
- On mobile, **All** sits above the four shortcut tiles on Home and in the top toolbar on the other signed-in pages. It uses `Grid2X2` and opens a centered **All pages** dialog with a scrollable route list, close control, and sign-out action. The top toolbar also contains the theme toggle. Sign-in and registration place the theme toggle at the top of the screen.

### Recent transactions and mobile navigation

- **Recent transactions** shows up to five entries in a single divided list. Rows are at least **64 px** tall with a **40 × 40 px** icon container and **20 px** icon. The row shows the category or transaction type, account, date, and signed amount. Transfers use `ArrowLeftRight` and their recorded direction. The row opens transaction details. **View all** opens `/transactions/history`.
- **Transaction history** uses the same full-width list and row component as Home. Text can wrap to two lines and the signed amount has its own right-aligned column. Transaction notes are available in the detail panel, and the search field filters by note.
- **Mobile navigation** has five equal columns and a **72 px** bar above the bottom safe-area inset. **Home** uses `House` and opens `/home`. **Activity** uses `ArrowLeftRight` and opens `/transactions`. **Budget** uses `ChartNoAxesColumnIncreasing` and opens `/cycles#active-budget`. **Analytics** uses `TrendingUp` and opens `/dashboard`.
- The central **Add** action uses a **24 px** `Plus` inside a **48 px** circular control and opens the transaction drawer. The regular navigation icons are **20 px**. The active item uses foreground text and icons. Other items use muted foreground. At 768 px and above, the app header and navigation menu provide navigation.

## Transaction entry and feedback

On mobile, transaction entry uses a bottom drawer with an upper drag handle. At 768 px and above, it uses a centered dialog up to **512 px** wide. Both use the shared transaction form. The form starts with a segmented **Expense**, **Income**, and **Savings** control, then shows amount, category, account, optional note, and a **48 px** **Record transaction** button. Category and account chips have **44 px** minimum height. The account selector remembers the last successfully used account when it is still available.

- **Add expense** and the bottom navigation’s **Add** start on Expense. **Add income** starts on Income. Quick expense buttons and the More picker prefill the expense category and focus the amount input when it becomes available.
- While saving, the form displays a spinner, prevents repeat submission, and keeps the panel open. Validation and service errors appear inside the panel while preserving the entered fields. A successful save closes the panel, shows a success toast, and refreshes the affected financial queries.
- The panel traps focus, provides a labeled **Close** button with a **20 px** `X` icon, and returns focus to the initiating control when available. The drawer accounts for the mobile keyboard and scrolls its content inside the panel. Panel transitions and budget bar updates use **200 ms** transitions with reduced-motion support.
- Loading sections display placeholders or status text. Empty states give the user an applicable setup action, such as creating an account, starting a salary cycle, or managing categories. Sections report load errors inline so other parts of Home can remain usable.

## Applying the Home design across pages

- Authenticated pages use a compact **18 px** heading, a **44 px** circular icon background, and matching page insets. Shared cards use **18 px** corners and a thin border. Form selects and primary actions follow the same touch-target and focus styles as Home.
- Accounts, Categories, Salary Cycles, and Settings use the shared surfaces for balance summaries, lists, forms, and grouped preferences. Larger values and longer labels wrap within their columns.
- Dashboard and Analysis use neutral chart series with text labels and retain destructive color for over-budget states. Keep comparison chart overflow within its scrollable region on narrow screens.
- Salary-cycle creation, details, editing, closing, and budget allocation use the shared bottom drawer on mobile and a centered dialog at 768 px and above. The password dialog aligns with the bottom on mobile and centers on desktop. Sign-in and registration use the same card and action styles.

## Account actions and ledgers

- The Accounts balance card provides **Add account** and **Transfer**. Both open a bottom drawer on mobile or a centered dialog at 768 px and above. Home’s `/accounts#transfer` shortcut opens the transfer form directly.
- Each account’s **View ledger** opens `/accounts/:accountId/ledger`. The ledger displays the current account balance and a paginated activity list. Transfer rows show the direction and the other account, when available. Rows open transaction details.

## Implementation references

- [Home layout and components](frontend/src/pages/HomePage.jsx)
- [Shared page heading](frontend/src/components/PageHeader.jsx)
- [App shell and mobile navigation](frontend/src/_root/RootLayout.jsx)
- [Drawer, dialog, and category picker](frontend/src/components/FinanceActionDialog.jsx)
- [Shared responsive drawer and dialog](frontend/src/components/ResponsiveDialog.jsx)
- [Accounts](frontend/src/pages/AccountsPage.jsx) and [account ledger](frontend/src/pages/AccountLedgerPage.jsx)
- [Transaction form](frontend/src/components/TransactionForm.jsx) and [selection controls](frontend/src/components/TransactionChoices.jsx)
- [Recent transactions and details](frontend/src/components/TransactionList.jsx)
- [Category icon mappings](frontend/src/constants/transactionOptions.js) and [currency and date formatting](frontend/src/lib/cycleBudget.js)
