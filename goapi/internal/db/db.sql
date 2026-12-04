-- ================================================================
-- PERSONAL FINANCE APP — MOCK DATA TEST SUITE
-- Based on: GORM AutoMigrate (10 tables only)
-- !! Tables must already exist via GORM AutoMigrate !!
-- Money : paise (int64) | ₹1 = 100 paise
-- User  : Buddhadeb Koner | user_id = 1
--
-- ⚠️  MISSING TABLES (not in GORM AutoMigrate — queries skipped):
--       refresh_tokens, password_resets
-- ⚠️  MISSING COLUMN: users.email_verified (not in GORM User model)
-- ⚠️  categories.user_id is uint (non-nullable in GORM).
--       All categories use user_id=1; is_default=true marks system ones.
-- ⚠️  budget_allocations unique(cycle_id, category_id) is NOT created
--       by GORM AutoMigrate. Run this once manually before upsert queries:
--       CREATE UNIQUE INDEX IF NOT EXISTS idx_ba_cycle_cat
--         ON budget_allocations(cycle_id, category_id)
--         WHERE deleted_at IS NULL;
-- ================================================================


-- ================================================================
-- SECTION A : SEED DATA
-- Run this entire block first to set up the test database.
-- ================================================================

TRUNCATE TABLE
  goal_contributions,
  financial_goals,
  transactions,
  budget_allocations,
  cycle_summaries,
  salary_cycles,
  accounts,
  categories,
  user_settings,
  users
RESTART IDENTITY CASCADE;

-- ── USERS ───────────────────────────────────────────────────────
INSERT INTO users (id, name, email, password, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 'Buddhadeb Koner', 'buddhadeb@example.com',
 '$2a$12$KIXlkDo7sCwJw7YfZTqFe6DzBcryptHashXXXXXXXXXXXXXXXXXX',
 NOW(), NOW());
SELECT setval('users_id_seq', 1);

-- ── USER SETTINGS ───────────────────────────────────────────────
INSERT INTO user_settings (id, user_id, currency, timezone, settings, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 'INR', 'Asia/Kolkata',
 '{"salary_day":1,"cycle_duration":30,"notifications":true,
   "budget_alerts":true,"theme":"dark",
   "date_format":"DD-MM-YYYY","auto_carry_forward":true}'::jsonb,
 NOW(), NOW());
SELECT setval('user_settings_id_seq', 1);

-- ── CATEGORIES ──────────────────────────────────────────────────
-- is_default = true  → system category
-- is_default = false → user-created category
INSERT INTO categories
  (id, user_id, name, type, parent_id, icon, color, is_default, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 'Salary',    'income',  NULL, '💼', '#10B981', true,  NOW(), NOW()),
(2, 1, 'Food',      'expense', NULL, '🍔', '#F97316', true,  NOW(), NOW()),
(3, 1, 'Transport', 'expense', NULL, '🚌', '#3B82F6', true,  NOW(), NOW()),
(4, 1, 'Shopping',  'expense', NULL, '🛍️', '#8B5CF6', true,  NOW(), NOW()),
(5, 1, 'Recharge',  'expense', NULL, '📱', '#6366F1', false, NOW(), NOW()),
(6, 1, 'Groceries', 'expense', 2,   '🥦', '#22C55E', true,  NOW(), NOW());
SELECT setval('categories_id_seq', 6);

-- ── ACCOUNTS ────────────────────────────────────────────────────
INSERT INTO accounts (id, user_id, name, type, balance, currency, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 'SBI Savings', 'bank', 1500000, 'INR', NOW(), NOW()),  -- ₹15,000
(2, 1, 'Cash Wallet', 'cash',  200000, 'INR', NOW(), NOW());  -- ₹2,000
SELECT setval('accounts_id_seq', 2);

-- ── SALARY CYCLES ───────────────────────────────────────────────
INSERT INTO salary_cycles
  (id, user_id, name, start_date, end_date, salary_amount, carry_forward, status, closed_at, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 'December 2026', '2026-12-01', '2026-12-31', 2500000, 80000, 'active', NULL,                       NOW(), NOW()),
(2, 1, 'November 2026', '2026-11-01', '2026-11-30', 2500000, 0,     'closed', NOW() - INTERVAL '5 days',  NOW(), NOW());
SELECT setval('salary_cycles_id_seq', 2);

-- ── CYCLE SUMMARY (closed cycle 2 only) ─────────────────────────
INSERT INTO cycle_summaries
  (id, user_id, cycle_id, total_income, total_expense, total_savings, closing_balance, carry_forward, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 2, 2500000, 2100000, 400000, 400000, 400000, NOW(), NOW());
SELECT setval('cycle_summaries_id_seq', 1);

-- ── BUDGET ALLOCATIONS (cycle 1 — active December 2026) ─────────
INSERT INTO budget_allocations (id, user_id, cycle_id, category_id, allocated, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 1, 2, 400000, NOW(), NOW()),   -- Food       ₹4,000
(2, 1, 1, 3, 200000, NOW(), NOW()),   -- Transport  ₹2,000
(3, 1, 1, 4, 300000, NOW(), NOW()),   -- Shopping   ₹3,000
(4, 1, 1, 5, 100000, NOW(), NOW());   -- Recharge   ₹1,000
SELECT setval('budget_allocations_id_seq', 4);

-- ── TRANSACTIONS — cycle 1 (December 2026, active) ──────────────
INSERT INTO transactions
  (id, user_id, cycle_id, account_id, category_id, type, amount, note, date, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1,  1, 1, 1, 1, 'income',  2500000, 'December salary',   '2026-12-01 10:00:00+05:30', NOW(), NOW()),
(2,  1, 1, 2, 2, 'expense',  150000, 'Lunch at canteen',  '2026-12-02 13:00:00+05:30', NOW(), NOW()),
(3,  1, 1, 2, 3, 'expense',   50000, 'Uber ride',         '2026-12-03 09:00:00+05:30', NOW(), NOW()),
(4,  1, 1, 1, 4, 'expense',  200000, 'Shirt from Myntra', '2026-12-04 15:00:00+05:30', NOW(), NOW()),
(5,  1, 1, 2, 2, 'expense',   30000, 'Evening snacks',    '2026-12-05 19:00:00+05:30', NOW(), NOW()),
(6,  1, 1, 2, 5, 'expense',   49900, 'Jio recharge',      '2026-12-05 11:00:00+05:30', NOW(), NOW()),
(7,  1, 1, 1, 2, 'expense',  120000, 'Grocery shopping',  '2026-12-04 17:00:00+05:30', NOW(), NOW());

-- ── TRANSACTIONS — cycle 2 (November 2026, closed) ──────────────
INSERT INTO transactions
  (id, user_id, cycle_id, account_id, category_id, type, amount, note, date, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(8,  1, 2, 1, 1, 'income',  2500000, 'November salary', '2026-11-01 10:00:00+05:30', NOW(), NOW()),
(9,  1, 2, 2, 2, 'expense',  800000, 'Food November',   '2026-11-15 13:00:00+05:30', NOW(), NOW()),
(10, 1, 2, 1, 4, 'expense', 1300000, 'Shopping Nov',    '2026-11-20 15:00:00+05:30', NOW(), NOW());
SELECT setval('transactions_id_seq', 10);

-- ── FINANCIAL GOALS ─────────────────────────────────────────────
INSERT INTO financial_goals
  (id, user_id, name, target, current_amount, target_date, status, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 'MacBook Pro', 20000000, 5000000, '2027-06-30', 'active', NOW(), NOW());
SELECT setval('financial_goals_id_seq', 1);

-- ── GOAL CONTRIBUTIONS ──────────────────────────────────────────
INSERT INTO goal_contributions
  (id, goal_id, user_id, amount, type, note, created_at, updated_at)
OVERRIDING SYSTEM VALUE VALUES
(1, 1, 1, 2500000, 'deposit', 'First installment',  NOW() - INTERVAL '30 days', NOW()),
(2, 1, 1, 2500000, 'deposit', 'Second installment', NOW(), NOW());
SELECT setval('goal_contributions_id_seq', 2);


-- ================================================================
-- SECTION B : QUERIES  (run individually in pgAdmin)
-- ================================================================


-- ----------------------------------------------------------------
-- 3.1  AUTH QUERIES
-- ----------------------------------------------------------------

-- Register — Insert user
-- (Inserts user 2; will get next sequence id = 2)
INSERT INTO users (name, email, password, created_at, updated_at)
VALUES (
  'Rahul Sharma',
  'rahul@example.com',
  '$2a$12$RahulBcryptHashXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
  NOW(), NOW()
)
RETURNING id, name, email, created_at;

-- Register — Insert default settings  (for user_id = 2 created above)
INSERT INTO user_settings (user_id, currency, timezone, settings, created_at, updated_at)
VALUES (
  2, 'INR', 'Asia/Kolkata',
  '{"salary_day":1,"cycle_duration":30,"notifications":true,
    "budget_alerts":true,"theme":"light",
    "date_format":"DD-MM-YYYY","auto_carry_forward":true}'::jsonb,
  NOW(), NOW()
);

-- Login — Fetch user by email
SELECT id, name, email, password, deleted_at
FROM users
WHERE email = 'buddhadeb@example.com'
  AND deleted_at IS NULL;

-- Login — Store refresh token
-- ⚠️  refresh_tokens table NOT in GORM AutoMigrate — SKIPPED

-- Logout — Invalidate refresh token
-- ⚠️  refresh_tokens table NOT in GORM AutoMigrate — SKIPPED

-- Token Refresh — Validate and get user
-- ⚠️  refresh_tokens table NOT in GORM AutoMigrate — SKIPPED

-- Forgot Password — Store reset token
-- ⚠️  password_resets table NOT in GORM AutoMigrate — SKIPPED

-- Reset Password — Step 2: update password  (steps 1 & 3 need password_resets)
UPDATE users
SET password   = '$2a$12$NewBcryptHashXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
    updated_at = NOW()
WHERE id = 1;


-- ----------------------------------------------------------------
-- 3.2  SALARY CYCLE QUERIES
-- ----------------------------------------------------------------

-- List all cycles for user  (page 1, 20 per page, newest first)
SELECT id, name, start_date, end_date, salary_amount, carry_forward, status, closed_at, created_at
FROM salary_cycles
WHERE user_id    = 1
  AND deleted_at IS NULL
ORDER BY start_date DESC
LIMIT 20 OFFSET 0;

-- Get active cycle with live computed stats
SELECT
  sc.id,
  sc.name,
  sc.start_date,
  sc.end_date,
  sc.salary_amount,
  sc.carry_forward,
  sc.status,
  COALESCE(SUM(CASE WHEN t.type = 'income'  THEN t.amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense,
  COALESCE(
    (SELECT SUM(allocated) FROM budget_allocations WHERE cycle_id = sc.id AND deleted_at IS NULL),
    0
  ) AS total_allocated
FROM salary_cycles sc
LEFT JOIN transactions t ON t.cycle_id = sc.id AND t.deleted_at IS NULL
WHERE sc.user_id    = 1
  AND sc.status     = 'active'
  AND sc.deleted_at IS NULL
GROUP BY sc.id;

-- Check for active cycle before creating
SELECT id FROM salary_cycles
WHERE user_id    = 1
  AND status     = 'active'
  AND deleted_at IS NULL
LIMIT 1;

-- Create new cycle  (id = 3, next in sequence)
-- Note: GORM AutoMigrate does NOT enforce one-active-per-user constraint.
INSERT INTO salary_cycles
  (user_id, name, start_date, end_date, salary_amount, carry_forward, status, created_at, updated_at)
VALUES
  (1, 'January 2027', '2027-01-01', '2027-01-31', 2600000, 0, 'active', NOW(), NOW())
RETURNING *;

-- Close a cycle  (closing cycle id=3 created above — run all 4 steps together)
-- Step 1: Compute totals (cycle 3 has no transactions, so all zeros)
SELECT
  COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expense
FROM transactions
WHERE cycle_id = 3 AND deleted_at IS NULL;

-- Step 2: Insert cycle summary  (use totals from step 1; here 0,0,0,0)
INSERT INTO cycle_summaries
  (user_id, cycle_id, total_income, total_expense, total_savings, closing_balance, carry_forward, created_at, updated_at)
VALUES
  (1, 3, 0, 0, 0, 0, 0, NOW(), NOW());

-- Step 3: Mark cycle closed
UPDATE salary_cycles
SET status     = 'closed',
    closed_at  = NOW(),
    updated_at = NOW()
WHERE id = 3 AND user_id = 1;

-- Step 4: Auto-start next cycle with carry_forward (optional — run only if needed)
-- INSERT INTO salary_cycles
--   (user_id, name, start_date, end_date, salary_amount, carry_forward, status, created_at, updated_at)
-- VALUES
--   (1, 'February 2027', '2027-02-01', '2027-02-28', 2600000, 0, 'active', NOW(), NOW());

-- Reopen a closed cycle  (reopen cycle 2 — November 2026)
UPDATE salary_cycles
SET status     = 'active',
    closed_at  = NULL,
    updated_at = NOW()
WHERE id         = 2
  AND user_id    = 1
  AND status     = 'closed'
  AND deleted_at IS NULL;

-- Get cycle by id  (ownership check)
SELECT * FROM salary_cycles
WHERE id = 1 AND user_id = 1 AND deleted_at IS NULL;


-- ----------------------------------------------------------------
-- 3.3  BUDGET ALLOCATION QUERIES
-- ----------------------------------------------------------------

-- Get all allocations for a cycle with actual spending
SELECT
  ba.id,
  ba.category_id,
  c.name                                                                   AS category_name,
  c.icon,
  c.color,
  ba.allocated,
  COALESCE(SUM(t.amount), 0)                                              AS actual_spent,
  ba.allocated - COALESCE(SUM(t.amount), 0)                              AS available,
  ROUND(COALESCE(SUM(t.amount), 0) * 100.0 / NULLIF(ba.allocated, 0), 2) AS percent_used
FROM budget_allocations ba
JOIN categories c ON c.id = ba.category_id
LEFT JOIN transactions t
  ON  t.category_id = ba.category_id
  AND t.cycle_id    = ba.cycle_id
  AND t.type        = 'expense'
  AND t.deleted_at  IS NULL
WHERE ba.cycle_id   = 1
  AND ba.user_id    = 1
  AND ba.deleted_at IS NULL
GROUP BY ba.id, c.name, c.icon, c.color
ORDER BY ba.allocated DESC;

-- Upsert a single allocation  (Food category, cycle 1 → ₹4,500)
-- ⚠️  Requires unique index: CREATE UNIQUE INDEX IF NOT EXISTS idx_ba_cycle_cat
--     ON budget_allocations(cycle_id, category_id) WHERE deleted_at IS NULL;
INSERT INTO budget_allocations (user_id, cycle_id, category_id, allocated, created_at, updated_at)
VALUES (1, 1, 2, 450000, NOW(), NOW())
ON CONFLICT (cycle_id, category_id) DO UPDATE
  SET allocated  = EXCLUDED.allocated,
      updated_at = NOW();

-- Bulk upsert allocations  (all 4 categories at once for cycle 1)
INSERT INTO budget_allocations (user_id, cycle_id, category_id, allocated, created_at, updated_at)
SELECT
  1,
  1,
  unnest(ARRAY[2, 3, 4, 5]::int[]),
  unnest(ARRAY[400000, 200000, 300000, 100000]::bigint[]),
  NOW(), NOW()
ON CONFLICT (cycle_id, category_id) DO UPDATE
  SET allocated  = EXCLUDED.allocated,
      updated_at = NOW();

-- Transfer budget between categories
-- Move ₹1,000 from Food (cat 2) → Shopping (cat 4) in cycle 1
BEGIN;
  UPDATE budget_allocations
  SET allocated  = allocated - 100000, updated_at = NOW()
  WHERE cycle_id = 1 AND category_id = 2 AND user_id = 1;

  UPDATE budget_allocations
  SET allocated  = allocated + 100000, updated_at = NOW()
  WHERE cycle_id = 1 AND category_id = 4 AND user_id = 1;
COMMIT;

-- Cycle allocation summary
SELECT
  SUM(ba.allocated)                                          AS total_allocated,
  sc.salary_amount + sc.carry_forward                        AS total_income,
  sc.salary_amount + sc.carry_forward - SUM(ba.allocated)   AS unallocated
FROM budget_allocations ba
JOIN salary_cycles sc ON sc.id = ba.cycle_id
WHERE ba.cycle_id   = 1
  AND ba.user_id    = 1
  AND ba.deleted_at IS NULL
GROUP BY sc.salary_amount, sc.carry_forward;


-- ----------------------------------------------------------------
-- 3.4  CATEGORY QUERIES
-- ----------------------------------------------------------------

-- List categories  (user's own + system defaults)
-- Note: GORM uint UserID is non-nullable; is_default=true identifies system categories
SELECT id, name, type, parent_id, icon, color, is_default
FROM categories
WHERE (user_id = 1 OR is_default = true)
  AND deleted_at IS NULL
  AND parent_id  IS NULL
ORDER BY is_default DESC, name ASC;

-- List with subcategories  (self-join)
SELECT
  p.id, p.name, p.type, p.icon, p.color, p.is_default,
  json_agg(
    json_build_object('id', c.id, 'name', c.name, 'type', c.type)
  ) FILTER (WHERE c.id IS NOT NULL) AS subcategories
FROM categories p
LEFT JOIN categories c ON c.parent_id = p.id AND c.deleted_at IS NULL
WHERE (p.user_id = 1 OR p.is_default = true)
  AND p.deleted_at IS NULL
  AND p.parent_id  IS NULL
GROUP BY p.id
ORDER BY p.is_default DESC, p.name;

-- Create category  (id = 7 — next in sequence)
INSERT INTO categories (user_id, name, type, parent_id, icon, color, is_default, created_at, updated_at)
VALUES (1, 'Medical', 'expense', NULL, '🏥', '#EF4444', false, NOW(), NOW())
RETURNING *;

-- Delete: check for existing transactions first  (category id=5 Recharge)
SELECT COUNT(*) AS tx_count
FROM transactions
WHERE category_id = 5
  AND user_id     = 1
  AND deleted_at  IS NULL;

-- Soft-delete category  (category id=7 'Medical' created above)
UPDATE categories
SET deleted_at = NOW()
WHERE id          = 7
  AND user_id     = 1
  AND is_default  = false
  AND deleted_at  IS NULL;


-- ----------------------------------------------------------------
-- 3.5  ACCOUNT QUERIES
-- ----------------------------------------------------------------

-- List accounts with total balance
SELECT id, name, type, balance, currency, created_at
FROM accounts
WHERE user_id    = 1
  AND deleted_at IS NULL
ORDER BY type, name;

-- Get total balance across all accounts
SELECT SUM(balance) AS net_balance
FROM accounts
WHERE user_id    = 1
  AND deleted_at IS NULL;

-- Create account with opening balance  (id = 3 — next in sequence)
INSERT INTO accounts (user_id, name, type, balance, currency, created_at, updated_at)
VALUES (1, 'HDFC Credit Card', 'credit_card', -50000, 'INR', NOW(), NOW())
RETURNING *;

-- Transfer between accounts  (₹1,000 from SBI Savings → Cash Wallet)
-- Uses a fixed transfer_id UUID for mock purposes
BEGIN;
  UPDATE accounts
  SET balance    = balance - 100000, updated_at = NOW()
  WHERE id = 1 AND user_id = 1 AND deleted_at IS NULL;

  UPDATE accounts
  SET balance    = balance + 100000, updated_at = NOW()
  WHERE id = 2 AND user_id = 1 AND deleted_at IS NULL;

  INSERT INTO transactions
    (user_id, cycle_id, account_id, category_id, type, amount, note, date, transfer_id, created_at, updated_at)
  VALUES
    (1, 1, 1, NULL, 'transfer', 100000, 'ATM withdrawal', '2026-12-05 12:00:00+05:30',
     '550e8400-e29b-41d4-a716-446655440001', NOW(), NOW());

  INSERT INTO transactions
    (user_id, cycle_id, account_id, category_id, type, amount, note, date, transfer_id, created_at, updated_at)
  VALUES
    (1, 1, 2, NULL, 'transfer', 100000, 'ATM withdrawal', '2026-12-05 12:00:00+05:30',
     '550e8400-e29b-41d4-a716-446655440001', NOW(), NOW());
COMMIT;

-- Account transaction history  (account 2 Cash Wallet, all dates, page 1)
SELECT
  t.id, t.type, t.amount, t.note, t.date,
  c.name AS category_name,
  c.icon AS category_icon
FROM transactions t
LEFT JOIN categories c ON c.id = t.category_id
WHERE t.account_id = 2
  AND t.user_id    = 1
  AND t.deleted_at IS NULL
ORDER BY t.date DESC
LIMIT 20 OFFSET 0;


-- ----------------------------------------------------------------
-- 3.6  TRANSACTION QUERIES
-- ----------------------------------------------------------------

-- List transactions with filters
-- (cycle 1, expense type, all categories, page 1)
SELECT
  t.id, t.type, t.amount, t.note, t.date, t.transfer_id,
  c.id   AS category_id,  c.name AS category_name, c.icon,
  a.id   AS account_id,   a.name AS account_name
FROM transactions t
LEFT JOIN categories c ON c.id = t.category_id
LEFT JOIN accounts   a ON a.id = t.account_id
WHERE t.user_id     = 1
  AND t.deleted_at  IS NULL
  AND t.cycle_id    = 1
  AND t.type        = 'expense'
ORDER BY t.date DESC
LIMIT 20 OFFSET 0;

-- Create income/expense transaction + update account balance
-- Record ₹500 food expense from Cash Wallet on cycle 1
BEGIN;
  INSERT INTO transactions
    (user_id, cycle_id, account_id, category_id, type, amount, note, date, created_at, updated_at)
  VALUES
    (1, 1, 2, 2, 'expense', 50000, 'Tea and snacks', '2026-12-05 16:00:00+05:30', NOW(), NOW())
  RETURNING id;

  UPDATE accounts
  SET balance    = balance - 50000,
      updated_at = NOW()
  WHERE id = 2 AND user_id = 1;
COMMIT;

-- Update transaction and re-reconcile balance delta
-- tx id=2: ₹1,500 food (expense) → ₹2,000 food, same account (acc 2)
-- Uses CTE to handle app-level old_amount / old_type variables in pure SQL
BEGIN;
  WITH old_tx AS (
    SELECT amount AS old_amount, type AS old_type
    FROM transactions
    WHERE id = 2 AND user_id = 1
  )
  UPDATE accounts
  SET balance = balance
    + (SELECT CASE WHEN old_type = 'income' THEN -old_amount ELSE old_amount END FROM old_tx)
    + CASE WHEN 'expense' = 'income' THEN 200000 ELSE -200000 END,
    updated_at = NOW()
  WHERE id = 2 AND user_id = 1;

  UPDATE transactions
  SET amount      = 200000,
      category_id = 2,
      note        = 'Dinner at restaurant',
      date        = '2026-12-02 20:00:00+05:30',
      updated_at  = NOW()
  WHERE id = 2 AND user_id = 1;
COMMIT;

-- Soft-delete transaction and reverse balance
-- Soft-delete tx id=5 (₹300 food expense from Cash Wallet)
BEGIN;
  WITH tx AS (
    SELECT amount, type, account_id
    FROM transactions
    WHERE id = 5 AND user_id = 1 AND deleted_at IS NULL
  )
  UPDATE accounts
  SET balance    = balance + (SELECT CASE WHEN type = 'income' THEN -amount ELSE amount END FROM tx),
      updated_at = NOW()
  WHERE id = (SELECT account_id FROM tx) AND user_id = 1;

  UPDATE transactions
  SET deleted_at = NOW()
  WHERE id = 5 AND user_id = 1;
COMMIT;

-- Category-wise spending for a cycle
SELECT
  c.id, c.name, c.icon, c.color,
  SUM(t.amount) AS total_spent,
  ROUND(
    SUM(t.amount) * 100.0 / NULLIF(SUM(SUM(t.amount)) OVER (), 0), 2
  ) AS percent_of_total
FROM transactions t
JOIN categories c ON c.id = t.category_id
WHERE t.cycle_id   = 1
  AND t.user_id    = 1
  AND t.type       = 'expense'
  AND t.deleted_at IS NULL
GROUP BY c.id, c.name, c.icon, c.color
ORDER BY total_spent DESC;


-- ----------------------------------------------------------------
-- 3.7  FINANCIAL GOAL QUERIES
-- ----------------------------------------------------------------

-- List goals with progress  (all statuses)
SELECT
  g.id, g.name, g.target, g.current_amount, g.target_date, g.status,
  ROUND(g.current_amount * 100.0 / NULLIF(g.target, 0), 2) AS progress_percent,
  CASE
    WHEN g.target_date IS NOT NULL THEN
      GREATEST(0, CEIL(
        (g.target - g.current_amount)::float
        / NULLIF(EXTRACT(MONTH FROM AGE(g.target_date, CURRENT_DATE)), 0)
      ))::bigint
    ELSE NULL
  END AS monthly_needed
FROM financial_goals g
WHERE g.user_id    = 1
  AND g.deleted_at IS NULL
ORDER BY g.target_date ASC NULLS LAST;

-- Create goal  (id = 2 — next in sequence)
INSERT INTO financial_goals (user_id, name, target, target_date, current_amount, status, created_at, updated_at)
VALUES (1, 'Goa Trip Fund', 5000000, '2027-03-31', 0, 'active', NOW(), NOW())
RETURNING *;

-- Add contribution and update goal balance
-- Deposit ₹5,000 into goal id=1 (MacBook Pro)
BEGIN;
  INSERT INTO goal_contributions (goal_id, user_id, amount, type, note, created_at, updated_at)
  VALUES (1, 1, 500000, 'deposit', 'December savings', NOW(), NOW())
  RETURNING id;

  UPDATE financial_goals
  SET current_amount = current_amount + CASE WHEN 'deposit' = 'deposit' THEN 500000 ELSE -500000 END,
      status = CASE
        WHEN current_amount + CASE WHEN 'deposit' = 'deposit' THEN 500000 ELSE -500000 END >= target
        THEN 'completed'
        ELSE status
      END,
      updated_at = NOW()
  WHERE id = 1 AND user_id = 1;
COMMIT;

-- Goal contribution history  (goal 1, page 1)
SELECT id, amount, type, note, created_at
FROM goal_contributions
WHERE goal_id  = 1
  AND user_id  = 1
ORDER BY created_at DESC
LIMIT 20 OFFSET 0;

-- Reverse a contribution  (reverse contribution id=2, ₹25,000 deposit)
BEGIN;
  INSERT INTO goal_contributions (goal_id, user_id, amount, type, note, created_at, updated_at)
  SELECT
    goal_id,
    user_id,
    amount,
    CASE WHEN type = 'deposit' THEN 'withdrawal' ELSE 'deposit' END,
    'Reversal of contribution #' || 2::text,
    NOW(), NOW()
  FROM goal_contributions
  WHERE id = 2 AND user_id = 1;

  UPDATE financial_goals
  SET current_amount = current_amount + (
        SELECT CASE WHEN type = 'deposit' THEN -amount ELSE amount END
        FROM goal_contributions WHERE id = 2
      ),
      updated_at = NOW()
  WHERE id      = (SELECT goal_id FROM goal_contributions WHERE id = 2)
    AND user_id = 1;
COMMIT;


-- ----------------------------------------------------------------
-- 3.8  DASHBOARD & ANALYTICS QUERIES
-- ----------------------------------------------------------------

-- Main dashboard stats for active cycle
SELECT
  sc.id               AS cycle_id,
  sc.name,
  sc.start_date,
  sc.end_date,
  sc.salary_amount,
  sc.carry_forward,
  COALESCE(SUM(CASE WHEN t.type = 'income'  THEN t.amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense,
  sc.salary_amount + sc.carry_forward
    - COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS remaining_budget
FROM salary_cycles sc
LEFT JOIN transactions t ON t.cycle_id = sc.id AND t.deleted_at IS NULL
WHERE sc.user_id    = 1
  AND sc.status     = 'active'
  AND sc.deleted_at IS NULL
GROUP BY sc.id;

-- Average daily expense for active cycle
SELECT
  ROUND(SUM(t.amount)::numeric / NULLIF(CURRENT_DATE - sc.start_date, 0), 0) AS avg_daily_expense
FROM transactions t
JOIN salary_cycles sc ON sc.id = t.cycle_id
WHERE t.user_id    = 1
  AND sc.status    = 'active'
  AND t.type       = 'expense'
  AND t.deleted_at IS NULL
GROUP BY sc.start_date;

-- Projected end-of-cycle balance
SELECT
  sc.salary_amount + sc.carry_forward
    - COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0)  AS remaining_budget,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0)
    / NULLIF(CURRENT_DATE - sc.start_date, 0)                                   AS avg_daily_expense,
  sc.end_date - CURRENT_DATE                                                     AS remaining_days
FROM salary_cycles sc
LEFT JOIN transactions t ON t.cycle_id = sc.id AND t.deleted_at IS NULL
WHERE sc.user_id    = 1
  AND sc.status     = 'active'
GROUP BY sc.id;

-- Daily spending trend  (cycle 1)
SELECT
  t.date::date  AS day,
  SUM(t.amount) AS daily_total
FROM transactions t
WHERE t.cycle_id   = 1
  AND t.user_id    = 1
  AND t.type       = 'expense'
  AND t.deleted_at IS NULL
GROUP BY t.date::date
ORDER BY day ASC;

-- Weekly spending trend  (cycle 1)
SELECT
  DATE_TRUNC('week', t.date) AS week_start,
  SUM(t.amount)              AS weekly_total
FROM transactions t
WHERE t.cycle_id   = 1
  AND t.user_id    = 1
  AND t.type       = 'expense'
  AND t.deleted_at IS NULL
GROUP BY week_start
ORDER BY week_start ASC;

-- Income vs expense across last N cycles  (last 6)
SELECT
  sc.id,
  sc.name,
  COALESCE(SUM(CASE WHEN t.type = 'income'  THEN t.amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense,
  COALESCE(SUM(CASE WHEN t.type = 'income'  THEN t.amount ELSE 0 END), 0)
  - COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS net_savings
FROM salary_cycles sc
LEFT JOIN transactions t ON t.cycle_id = sc.id AND t.deleted_at IS NULL
WHERE sc.user_id    = 1
  AND sc.status     IN ('active', 'closed')
  AND sc.deleted_at IS NULL
GROUP BY sc.id, sc.start_date
ORDER BY sc.start_date DESC
LIMIT 6;

-- Category breakdown with budget vs actual  (cycle 1)
SELECT
  c.id,
  c.name,
  c.icon,
  c.color,
  COALESCE(ba.allocated, 0)                                                    AS allocated,
  COALESCE(SUM(t.amount), 0)                                                   AS actual_spent,
  COALESCE(ba.allocated, 0) - COALESCE(SUM(t.amount), 0)                      AS variance,
  COALESCE(SUM(t.amount), 0) > COALESCE(ba.allocated, 0)                      AS over_budget,
  ROUND(COALESCE(SUM(t.amount), 0) * 100.0 / NULLIF(total.grand_total, 0), 2) AS percent_of_expense
FROM categories c
LEFT JOIN budget_allocations ba
  ON ba.category_id = c.id AND ba.cycle_id = 1 AND ba.deleted_at IS NULL
LEFT JOIN transactions t
  ON t.category_id = c.id AND t.cycle_id = 1 AND t.type = 'expense' AND t.deleted_at IS NULL
CROSS JOIN (
  SELECT COALESCE(SUM(amount), 0) AS grand_total
  FROM transactions
  WHERE cycle_id = 1 AND type = 'expense' AND deleted_at IS NULL
) total
WHERE (c.user_id = 1 OR c.is_default = true)
  AND c.deleted_at IS NULL
  AND c.type = 'expense'
GROUP BY c.id, c.name, c.icon, c.color, ba.allocated, total.grand_total
ORDER BY actual_spent DESC;

-- Net worth  (all accounts)
SELECT
  SUM(balance)                                                           AS net_worth,
  SUM(CASE WHEN type IN ('bank','savings') THEN balance ELSE 0 END)    AS bank_balance,
  SUM(CASE WHEN type = 'cash'             THEN balance ELSE 0 END)     AS cash_balance,
  SUM(CASE WHEN type = 'credit_card'      THEN balance ELSE 0 END)     AS credit_balance
FROM accounts
WHERE user_id    = 1
  AND deleted_at IS NULL;

-- Highest spending category in a cycle  (cycle 1)
SELECT c.name, SUM(t.amount) AS total
FROM transactions t
JOIN categories c ON c.id = t.category_id
WHERE t.cycle_id   = 1
  AND t.user_id    = 1
  AND t.type       = 'expense'
  AND t.deleted_at IS NULL
GROUP BY c.name
ORDER BY total DESC
LIMIT 1;