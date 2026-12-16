# hishavo frontend design

`/home` is the authenticated landing page for everyday finance tasks. The page puts the account balance and **Add expense** first, followed by quick expense categories, the active budget, financial shortcuts, and recent transactions. Its typography, controls, and spacing guide the rest of the frontend.

## Brand and theme

The logo provides the color anchors for the hishavo theme. The light wordmark uses approximately `#02775D` teal and `#0F1211` ink on near-white. The dark wordmark uses approximately `#047A64` teal and `#F7F7F7` ink on `#0D0D0D`. The frontend applies the logo-derived palette through shared CSS tokens. [Light wordmark](frontend/public/Hishavo_light.png) · [Dark wordmark](frontend/public/Hishavo_dark.png) · [Current theme](frontend/src/index.css)

- `ThemeProvider` applies the light, dark, or system preference to the document. The logo, canvas, controls, overlays, and charts follow the resolved mode. Settings shows the active browser preference and uses the saved account preference if the browser has no choice yet. Saving a theme in Settings applies it to the browser and account. [Theme provider](frontend/src/context/ThemeProvider.jsx) · [Theme settings](frontend/src/pages/SettingsPage.jsx)
- Use the landscape wordmark in the signed-in header, authentication header, and startup splash. The square mark identifies the navigation menu. The favicon follows the system appearance and the Apple touch icon uses the light square mark. Give the opaque PNG artwork enough space to read on its own background. [Logo component](frontend/src/components/AppLogo.jsx) · [Browser icons](frontend/index.html)
- The splash shows the wordmark and **Checking your session…** while the startup check runs. A valid session opens Home or the protected deep link. A signed-out session opens **Sign in**. The status stays readable with reduced motion. [Splash screen](frontend/src/components/SplashScreen.jsx) · [App routes](frontend/src/App.jsx)

### Palette and semantic tokens

Define the palette in `:root` and its dark values in `.dark`. Keep the `@theme inline` mapping so Tailwind utilities such as `bg-card`, `text-muted-foreground`, and `ring-ring` use the same values. [Theme tokens](frontend/src/index.css)

- **Brand and actions.** Set `--brand-accent` to the sampled teal for each mode. Use `#02775D` with white text for `--primary` and `--primary-foreground` in light mode. Use the brighter mint `#61D7B1` with `#0D1B16` text in dark mode. Use these pairs for the default action, **Add expense**, and the mobile **Add** button.
- **Canvas and raised surfaces.** Use a lightly tinted `#F5F9F7` canvas, `#0F1211` text, and white cards and popovers in light mode. In dark mode use `#0D0D0D` for the canvas, `#F7F7F7` for text, `#141B18` for cards, and `#19231F` for popovers. Use the foreground color for readable text on each raised surface.
- **Muted and secondary roles.** Use `#E8F2ED` with `#4E635A` muted text in light mode, and `#21312A` with `#A0B5AB` in dark mode. Share these tones across quiet controls, avatars, loading placeholders, captions, and inactive navigation.
- **Borders and focus.** Use `#D4E3DC` and `#31473D` as light and dark surface edges. Use `#758D81` and `#627D70` for input boundaries. Use the mode’s primary color for `--ring` and give it space around the component so it remains visible on glossy surfaces.
- **Selection.** Use `#12614C` text, `#46836F` borders, and `#E3F5EE` fill in light mode. Use `#A5E9D3` text, `#428E75` borders, and `#173D33` fill in dark mode. Apply `--selection`, `--selection-border`, and `--selection-surface` to checked chips and active selections. Keep the transaction category badge’s own color inside the selected chip.
- **Navigation and overlays.** Derive the sidebar roles from the same surface, accent, and selection values. Share a `--scrim` across the All pages menu, drawers, and dialogs. Start with `rgb(9 20 16 / 48%)` in light mode and `rgb(0 0 0 / 64%)` in dark mode.
- **Financial states and charts.** Use `--destructive` and explicit text for errors and over-budget amounts. Map `--chart-actual` to `--primary`, `--chart-planned` to `--muted-foreground`, and `--chart-track` to `--muted`. Pair the colors with text labels and use a dashed line for planned activity in line charts.

### Gloss on shared surfaces

- Give the page canvas a faint brand tint. On raised cards, use `color-mix(in oklab, ...)` to blend a small amount of `--brand-accent` into `--card`. Apply a soft top highlight through `--surface-sheen`, a visible edge through `--border`, and a restrained `--surface-shadow` across balance cards, summaries, and authentication cards.
- Give primary buttons a short tonal gradient from `#147C63` to `#02775D` in light mode and `#61D7B1` to `#4DBD9A` in dark mode. The label colors clear 4.5:1 on both endpoints. Keep hover, pressed, disabled, and keyboard-focus states distinct.
- Use a solid themed fill under any translucent header or bottom bar. Apply blur only when content can scroll behind the surface and the labels retain contrast. Use strong surface separation for drawers, dialogs, the All pages menu, and toasts.
- Keep form fields, transaction rows, and chart plotting areas quiet inside their parent surfaces. Reserve the stronger sheen for actions and category badges so small labels and financial values stay easy to scan.

### Dynamic category colors

Use the saved emoji or supported Lucide icon and the category’s exact saved color. `CategoryMark` passes that color into `--category-color`. Mix it with the current theme surface to derive the highlight and edge, and display the unmodified color in the swatch. Missing colors use the muted badge. Use the same badge in Quick expense, category pickers, transaction forms and history, the category list, and budget views. [Category badge](frontend/src/components/CategoryMark.jsx) · [Category gloss](frontend/src/index.css)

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

- The **44 × 44 px** avatar uses a **20 px** `UserRound` fallback. The theme toggle sits beside the wordmark in the shared header. It uses `Sun` or `Moon` and a **44 × 44 px** target. The greeting’s **Settings** control uses a **20 px** `Settings` icon inside a **44 × 44 px** target.
- The balance toggle uses **20 px** `Eye` and `EyeOff` icons inside a **44 × 44 px** target. Hiding the balance displays `₹••••••` with an accessible “Balance hidden” label.
- The salary cycle row uses a **16 px** `CalendarDays` icon and displays the cycle name and date range.
- **Add expense** is full width and **52 px** tall with a **20 px** `Plus` icon. **Add income** and **Transfer** are equal-width outline buttons, each **44 px** tall, with **16 px** `ArrowUp` and `ArrowLeftRight` icons. Transfer opens `/accounts#transfer`.

### Quick expense, budget, and shortcuts

- **Quick expense** uses a four-column grid of tiles at least **80 px** tall with **36 × 36 px** category badges. It prioritizes up to three distinct categories from recent expenses, then fills open slots from category order. **More** uses `Grid2X2` and opens a filterable category picker with a **16 px** `Search` icon and **32 × 32 px** category badges.
- Category badges display the saved emoji or named icon. Common named icons include `House`, `ShoppingBag`, and `Utensils`. Unknown category icons fall back to `Tag`.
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

## Shared design across pages

- Authenticated pages use a compact **18 px** heading, a **44 px** circular icon background, and matching page insets. Shared cards use **18 px** corners and a thin border. Form selects and primary actions follow the same touch-target and focus styles as Home.
- Accounts, Categories, Salary Cycles, and Settings use the shared surfaces for balance summaries, lists, forms, and grouped preferences. Larger values and longer labels wrap within their columns.
- Dashboard and Analysis use the actual, planned, and over-budget chart colors with text labels. Keep comparison chart overflow within its scrollable region on narrow screens.
- Salary-cycle creation, details, editing, closing, and budget allocation use the shared bottom drawer on mobile and a centered dialog at 768 px and above. The password dialog aligns with the bottom on mobile and centers on desktop. Sign-in and registration use the same card and action styles.

## Account actions and ledgers

- The Accounts balance card provides **Add account** and **Transfer**. Both open a bottom drawer on mobile or a centered dialog at 768 px and above. Home’s `/accounts#transfer` shortcut opens the transfer form directly.
- Each account’s **View ledger** opens `/accounts/:accountId/ledger`. The ledger displays the current account balance and a paginated activity list. Transfer rows show the direction and the other account, when available. Rows open transaction details.

## Theme implementation

1. The shared cards, buttons, inputs, and native selects take their palette and surface styling from the CSS theme. [Theme CSS](frontend/src/index.css) · [Card](frontend/src/components/ui/card.jsx) · [Button](frontend/src/components/ui/button.jsx) · [Input](frontend/src/components/ui/input.jsx)
2. **Add expense** and the mobile **Add** button share the primary gradient. Transaction chips use the selection tokens while category badges retain their saved colors. [Home](frontend/src/pages/HomePage.jsx) · [App shell](frontend/src/_root/RootLayout.jsx) · [Transaction choices](frontend/src/components/TransactionChoices.jsx)
3. The All pages menu, responsive drawer, and password dialog use a shared overlay surface and scrim. The toaster uses the current popover, text, and border tokens. [App shell](frontend/src/_root/RootLayout.jsx) · [Responsive dialog](frontend/src/components/ResponsiveDialog.jsx) · [Password dialog](frontend/src/pages/DashboardPage.jsx) · [Themed toaster](frontend/src/components/ui/sonner.jsx)
4. Budget bars and the canvas chart use semantic actual, planned, and track colors. The canvas redraws when the resolved theme changes. [Budget chart](frontend/src/components/CategoryBudgetChart.jsx) · [Canvas chart](frontend/src/lib/cycleActivityChart.js)

### Visual acceptance

- Review light, dark, and system modes at **320**, **390**, and **768 px**, plus desktop. Check the first render, header toggle, Settings preference, and dialogs opened after switching themes.
- Check contrast where labels cross gradients and translucent surfaces. Aim for at least **4.5:1** on normal text and **3:1** for control boundaries and focus indicators. Check black, white, and saturated saved category colors, and verify that changing one category updates its badge across views.
- Verify keyboard focus, reduced motion, safe-area padding, the mobile keyboard, and long labels and amounts. Review loading, empty, disabled, and error states alongside the populated screens.

## Implementation references

- [Home layout and components](frontend/src/pages/HomePage.jsx)
- [Shared page heading](frontend/src/components/PageHeader.jsx)
- [App shell and mobile navigation](frontend/src/_root/RootLayout.jsx)
- [Drawer, dialog, and category picker](frontend/src/components/FinanceActionDialog.jsx)
- [Shared responsive drawer and dialog](frontend/src/components/ResponsiveDialog.jsx)
- [Accounts](frontend/src/pages/AccountsPage.jsx) and [account ledger](frontend/src/pages/AccountLedgerPage.jsx)
- [Transaction form](frontend/src/components/TransactionForm.jsx) and [selection controls](frontend/src/components/TransactionChoices.jsx)
- [Recent transactions and details](frontend/src/components/TransactionList.jsx)
- [Category icons and colors](frontend/src/components/CategoryMark.jsx) and [currency and date formatting](frontend/src/lib/cycleBudget.js)
