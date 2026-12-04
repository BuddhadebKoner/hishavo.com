# Personal Finance Management App — Feature Specification & Database Design

**Stack:** Go + GORM + PostgreSQL  
**Purpose:** A multi-user personal finance application built around customizable salary cycles, monthly budgets, income, expenses, savings, and financial goals.

---

## 1. Product concept

The application should organize a user's finances around a **customizable salary cycle**, rather than assuming every financial month begins on the first calendar day.

Example:

- Salary received: 20 December 2026
- Cycle start: 20 December 2026
- Cycle end: 19 January 2027
- Next cycle starts: 20 January 2027

Each user can have only one active salary cycle at a time. The application uses the current date in the user's configured timezone to determine the active cycle, elapsed days, and remaining days.

The user can plan how salary will be distributed, update allocations at any time, add side income, record actual transactions, and close the cycle to preserve a historical financial snapshot.

## 2. Feature inventory

### 2.1 Authentication and user management

- User registration, login, and logout
- JWT access and refresh tokens
- Secure password hashing
- Forgot/reset password and email verification
- Multiple users with isolated financial data
- User profile management
- Account deactivation
- Session/device management

### 2.2 Salary cycle management

- Create a salary cycle and set salary receiving date
- Customize cycle start and end dates
- Set the expected salary amount
- Support different salary amounts across cycles
- Enforce one active cycle per user
- Automatically identify the current cycle using today's date
- Calculate elapsed and remaining days dynamically
- View previous and future cycles
- Manually close a cycle
- Carry forward positive or negative balances
- Start the next cycle
- Reopen a closed cycle with audit history

Suggested cycle statuses:

- `draft`
- `active`
- `closed`

### 2.3 Monthly budget distribution

When salary arrives, users can distribute it across categories.

Example allocation for a ₹25,000 salary:

| Category | Planned amount |
|---|---:|
| Room rent | ₹4,000 |
| Food | ₹4,000 |
| Shopping | ₹2,000 |
| Recharge | ₹600 |
| Savings | ₹5,000 |
| Emergency fund | ₹2,000 |
| Transport | ₹1,500 |
| Other expenses | ₹2,000 |
| Unallocated | ₹3,900 |
| **Total** | **₹25,000** |

Features:

- Create custom budget categories and subcategories
- Allocate salary to categories
- Edit allocations at any time
- Increase or decrease allocations
- Move planned money between categories
- Compare planned versus actual expenses
- Calculate available balance per category
- Optionally prevent over-allocation
- Keep unallocated money
- Add extra funds to categories
- Track category spending percentages

### 2.4 Income management

- Primary salary
- Freelance and part-time income
- Business income
- Cashback, interest, gifts, and other income
- Recurring and one-time income
- Add income during an active cycle
- Assign extra income to one or multiple categories

Example: A user receives ₹25,000 salary and later ₹5,000 freelance income. The user can allocate the additional income as ₹2,000 to savings, ₹2,000 to emergency funds, and ₹1,000 to shopping.

### 2.5 Expense management

- Add, edit, and delete expenses
- Categories and subcategories
- Payment methods (UPI, cash, card, bank)
- Transaction notes, date, and time
- Recurring expenses
- Split transactions
- Receipt attachments
- Category-wise expenses
- Search and filters
- Expense history and analytics
- Refund tracking

### 2.6 Savings management

- Planned and actual savings
- Monthly savings allocation
- Emergency fund
- Savings accounts, fixed deposits, and recurring deposits
- Savings carry-forward
- Savings withdrawals and contribution history
- Savings percentage calculations

### 2.7 Financial goals

- Create goals with target amounts and dates
- Set planned contributions
- Track progress
- Add contributions and withdrawals
- Track completion status

Example goals: MacBook ₹2,00,000, bike ₹1,20,000, emergency fund ₹50,000.

### 2.8 Account management

- Cash wallets
- Bank accounts
- UPI accounts
- Savings accounts
- Credit cards
- Account opening balances
- Account balance tracking
- Transfers between accounts
- Account-wise transaction history

### 2.9 Dashboard and analytics

- Total income and expenses
- Remaining budget
- Total savings
- Net worth
- Salary cycle progress
- Daily and weekly spending
- Cycle-wise spending
- Category-wise spending
- Income versus expense charts
- Budget versus actual charts
- Previous cycle comparisons
- Highest spending category
- Average daily expense
- Projected end-of-cycle balance

### 2.10 Cycle closing and carry-forward

At cycle close:

- Calculate total income and expenses
- Calculate remaining category budgets
- Calculate savings and account balances
- Calculate overspending
- Save a financial snapshot
- Carry positive or negative balance into the next cycle
- Generate a cycle summary

Example:

| Calculation | Amount |
|---|---:|
| Opening balance | ₹0 |
| Salary | ₹25,000 |
| Side income | ₹5,000 |
| Expenses | ₹22,000 |
| Closing balance | ₹8,000 |

A negative balance must also carry forward. For example, a closing balance of -₹2,000 becomes a -₹2,000 adjustment in the next cycle.

**Important:** A budget allocation is not itself an expense. Allocating ₹5,000 to savings does not mean ₹5,000 has been spent. A transfer between accounts also should not count as income or expense.

### 2.11 User settings and application metadata

- Currency (default INR)
- Timezone (default Asia/Kolkata)
- Date format
- Default salary date and cycle preferences
- Default categories and payment methods
- Budget and spending alerts
- Notification preferences
- Theme preferences
- Dashboard customization
- Automatic carry-forward preference
- Financial calculation preferences

---

## 3. Recommended database architecture

### Core tables

| Table | Purpose |
|---|---|
| `users` | User authentication and profile |
| `refresh_tokens` | Secure session management |
| `salary_cycles` | Custom salary periods |
| `accounts` | Cash, bank, UPI, and other accounts |
| `categories` | Income, expense, and savings categories |
| `transactions` | Actual financial transactions |
| `budget_allocations` | Cycle-wise planned category amounts |
| `financial_goals` | Savings goals |
| `goal_contributions` | Goal deposit/withdrawal history |
| `user_settings` | User preferences and metadata |
| `cycle_summaries` | Closed-cycle snapshots |

### Optional future tables

- `recurring_transactions`
- `notifications`
- `attachments`
- `budget_transfers`
- `audit_logs`
- `investments`
- `loans`
- `payment_methods`

### Main relationships

- A user has many salary cycles.
- A user has many accounts.
- A user has many categories.
- A user has many transactions.
- A salary cycle has many budget allocations.
- A category can have many budget allocations.
- A salary cycle has many transactions.
- A user has one settings record.
- A user has many financial goals.
- A goal has many contributions.
- A closed salary cycle has one summary.

---

## 4. Go GORM models

Suggested project structure:

```text
internal/
  models/
    user.go
    salary_cycle.go
    account.go
    category.go
    transaction.go
    budget.go
    goal.go
    settings.go
    cycle_summary.go
  database/
    postgres.go
```

### Money representation

Use integer minor units rather than `float64`. For INR, ₹100.50 is stored as `10050` paise. This avoids floating-point rounding errors. Use `int64` consistently for all monetary fields and document the currency/precision convention.

### 4.1 User

```go
package models

import "gorm.io/gorm"

type User struct {
    gorm.Model
    Name     string `gorm:"size:100;not null"`
    Email    string `gorm:"size:255;uniqueIndex;not null"`
    Password string `gorm:"not null"`

    SalaryCycles []SalaryCycle
    Accounts     []Account
    Settings     UserSetting
}
```

Store only a secure password hash in `Password`, never the original password.

### 4.2 Salary cycle

```go
package models

import (
    "time"
    "gorm.io/gorm"
)

type SalaryCycle struct {
    gorm.Model
    UserID       uint      `gorm:"not null;uniqueIndex:idx_user_cycle_name"`
    Name         string    `gorm:"size:100"`
    StartDate    time.Time `gorm:"type:date;not null"`
    EndDate      time.Time `gorm:"type:date;not null"`
    SalaryAmount int64     `gorm:"not null"`
    CarryForward int64     `gorm:"default:0"`
    Status       string    `gorm:"size:20;default:active;not null;index"`
    ClosedAt     *time.Time
}
```

Suggested status values: `draft`, `active`, `closed`.

Enforce one active cycle per user with a PostgreSQL partial unique index:

```sql
CREATE UNIQUE INDEX idx_one_active_cycle_per_user
ON salary_cycles(user_id)
WHERE status = 'active' AND deleted_at IS NULL;
```

Also validate that `end_date >= start_date` and prevent overlapping financial periods. The example struct's composite index name is not a substitute for the partial unique index.

### 4.3 Account

```go
package models

import "gorm.io/gorm"

type Account struct {
    gorm.Model
    UserID   uint   `gorm:"not null;index"`
    Name     string `gorm:"size:100;not null"`
    Type     string `gorm:"size:30;not null"`
    Balance  int64  `gorm:"not null;default:0"`
    Currency string `gorm:"size:3;default:INR"`
}
```

Account types can include `cash`, `bank`, `upi`, `savings`, and `credit_card`.

### 4.4 Category

```go
package models

import "gorm.io/gorm"

type Category struct {
    gorm.Model
    UserID    uint   `gorm:"not null;index"`
    Name      string `gorm:"size:100;not null"`
    Type      string `gorm:"size:20;not null;index"`
    ParentID  *uint
    Icon      string
    Color     string
    IsDefault bool `gorm:"default:false"`
}
```

Category types: `income`, `expense`, `saving`.

Examples: Salary, Freelance, Rent, Food, Shopping, Emergency Fund.

If the application supports system-wide default categories, consider making `UserID` nullable for system categories and define ownership rules explicitly.

### 4.5 Transaction

```go
package models

import (
    "time"
    "gorm.io/gorm"
)

type Transaction struct {
    gorm.Model
    UserID     uint      `gorm:"not null;index"`
    CycleID    uint      `gorm:"not null;index"`
    AccountID  uint      `gorm:"not null;index"`
    CategoryID *uint
    Type       string    `gorm:"size:20;not null;index"`
    Amount     int64     `gorm:"not null"`
    Note       string    `gorm:"size:500"`
    Date       time.Time `gorm:"not null;index"`
    TransferID *string   `gorm:"size:36;index"`
}
```

Transaction types:

- `income`
- `expense`
- `transfer`
- `refund`

Examples:

| Transaction | Type |
|---|---|
| Monthly salary ₹25,000 | income |
| Freelance ₹5,000 | income |
| Room rent ₹4,000 | expense |
| Food ₹300 | expense |
| Bank to cash ₹1,000 | transfer |
| Shopping refund ₹500 | refund |

A transfer should create two linked ledger entries: a debit from the source account and a credit to the destination account. It must not count as income or expense. For a production ledger, consider a dedicated transfer table or a transaction-group identifier with strict validation.

### 4.6 Budget allocation

```go
package models

import "gorm.io/gorm"

type BudgetAllocation struct {
    gorm.Model
    UserID     uint  `gorm:"not null;index"`
    CycleID    uint  `gorm:"not null;uniqueIndex:idx_cycle_category"`
    CategoryID uint  `gorm:"not null;uniqueIndex:idx_cycle_category"`
    Allocated  int64 `gorm:"not null;default:0"`
}
```

This stores planned amounts per category and cycle. Actual spending should be calculated from transactions, not stored as a second independent balance.

### 4.7 Financial goals and contributions

```go
package models

import (
    "time"
    "gorm.io/gorm"
)

type FinancialGoal struct {
    gorm.Model
    UserID        uint       `gorm:"not null;index"`
    Name          string     `gorm:"size:150;not null"`
    Target        int64      `gorm:"not null"`
    TargetDate    *time.Time
    CurrentAmount int64      `gorm:"default:0"`
    Status        string     `gorm:"size:20;default:active"`
}

type GoalContribution struct {
    gorm.Model
    GoalID uint   `gorm:"not null;index"`
    UserID uint   `gorm:"not null;index"`
    Amount int64  `gorm:"not null"`
    Type   string `gorm:"size:20;not null"` // deposit, withdrawal
    Note   string `gorm:"size:255"`
}
```

For stronger consistency, treat contributions as the source of truth and calculate `CurrentAmount` from the contribution ledger, or update the cached amount transactionally.

### 4.8 User settings

```go
package models

import "gorm.io/gorm"

type UserSetting struct {
    gorm.Model
    UserID   uint   `gorm:"uniqueIndex;not null"`
    Currency string `gorm:"size:3;default:INR"`
    Timezone string `gorm:"size:50;default:Asia/Kolkata"`
    Settings []byte `gorm:"type:jsonb"`
}
```

Example JSONB settings:

```json
{
  "salary_day": 20,
  "cycle_duration": 30,
  "notifications": true,
  "budget_alerts": true,
  "theme": "dark",
  "date_format": "DD-MM-YYYY",
  "auto_carry_forward": true
}
```

Use JSONB for flexible preferences, but keep important fields used for filtering, constraints, or financial calculations as typed database columns.

### 4.9 Cycle summary

```go
package models

import "gorm.io/gorm"

type CycleSummary struct {
    gorm.Model
    UserID         uint  `gorm:"not null;index"`
    CycleID        uint  `gorm:"uniqueIndex;not null"`
    TotalIncome    int64 `gorm:"not null"`
    TotalExpense   int64 `gorm:"not null"`
    TotalSavings   int64 `gorm:"not null"`
    ClosingBalance int64 `gorm:"not null"`
    CarryForward   int64 `gorm:"not null"`
}
```

A summary is a historical snapshot. Define precisely whether `TotalSavings` means a savings allocation, net savings contribution, or savings-account balance; these are different measures.

---

## 5. Important business logic

### 5.1 Salary cycle calculation

Do not assume a salary cycle starts on the first calendar day.

Example:

```text
Salary date: 20 December 2026
Cycle start: 20 December 2026
Cycle end:   19 January 2027
Next cycle:  20 January 2027
```

Use the user's timezone to determine the current date. Store cycle boundaries as date-only values and timestamps in UTC; convert timestamps for display using the user's timezone.

Example active-cycle query:

```go
db.Where(
    "user_id = ? AND status = ? AND start_date <= ? AND end_date >= ?",
    userID, "active", today, today,
).First(&cycle)
```

This query assumes the application has already computed `today` in the user's timezone. Handle the case where no active cycle exists, and validate that a cycle is active before adding transactions to it.

### 5.2 Budget calculations

For a category:

```text
Available = Allocated + Added - Spent
```

For a cycle:

```text
Remaining = OpeningBalance + Income - Expenses
```

Transfers between accounts should not change total net worth and should not count as income or expenses.

If money is moved between budget categories, record a budget reallocation/transfer or an auditable allocation adjustment rather than silently overwriting history.

### 5.3 Closing a salary cycle

When the user closes a cycle:

1. Validate that the cycle is active.
2. Calculate all income and expenses.
3. Calculate category-wise remaining budgets.
4. Calculate savings and account balances.
5. Generate a cycle summary.
6. Mark the cycle as closed.
7. Create the next cycle when requested.
8. Apply the previous closing balance as carry-forward.

Run these operations in a database transaction (`db.Transaction`) so partial updates cannot leave financial records inconsistent.

A negative closing balance must also carry forward. Example: a previous cycle ending at -₹2,000 creates a -₹2,000 adjustment in the next cycle.

### 5.4 Additional income

Example:

```text
Original salary:  ₹25,000
Freelance income:  ₹5,000
Total income:     ₹30,000
```

Create an income transaction for freelance income. Let the user allocate the additional ₹5,000 into categories. Do not silently rewrite the original salary allocation.

### 5.5 Current date and cycle progress

Calculate cycle progress dynamically from the current date in the user's timezone. Do not store a changing `remaining_days` value in the database. Derive it when reading the dashboard.

Define inclusive date boundaries consistently: for a cycle from 20 December through 19 January, both dates belong to that cycle.

---

## 6. Database migration setup

Example GORM connection and development migration:

```go
package database

import (
    "log"

    "gorm.io/driver/postgres"
    "gorm.io/gorm"

    "your-project/internal/models"
)

func ConnectDB(dsn string) *gorm.DB {
    db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
    if err != nil {
        log.Fatal("Database connection failed:", err)
    }

    err = db.AutoMigrate(
        &models.User{},
        &models.SalaryCycle{},
        &models.Account{},
        &models.Category{},
        &models.Transaction{},
        &models.BudgetAllocation{},
        &models.FinancialGoal{},
        &models.GoalContribution{},
        &models.UserSetting{},
        &models.CycleSummary{},
    )
    if err != nil {
        log.Fatal("Migration failed:", err)
    }

    return db
}
```

Apply the partial unique index in a separate SQL migration after the table exists:

```sql
CREATE UNIQUE INDEX idx_one_active_cycle_per_user
ON salary_cycles(user_id)
WHERE status = 'active' AND deleted_at IS NULL;
```

Use `AutoMigrate` during initial development if useful. For production, prefer versioned SQL migrations with `golang-migrate` so schema changes are reviewable and reproducible.

---

## 7. Production database safeguards

| Improvement | Reason |
|---|---|
| Foreign keys | Maintain relational integrity |
| Composite indexes | Improve user-specific queries |
| Partial unique index | Enforce one active cycle per user |
| Database transactions | Keep financial operations atomic |
| Audit logs | Track changes to financial records |
| Soft deletion | Recover accidentally deleted records |
| Integer minor units | Avoid floating-point money errors |
| Ownership validation | Prevent cross-user data access |
| Check constraints | Reject invalid amounts and dates |
| Idempotency keys | Prevent duplicate financial operations on retries |

Additional implementation notes:

- Never store plain-text passwords. Use bcrypt or Argon2id.
- Store hashed refresh tokens, not raw refresh tokens.
- Derive the authenticated user's ID from the validated session/JWT, not from an untrusted frontend field.
- Scope every account, transaction, category, goal, and budget query by the authenticated user.
- Validate that referenced records belong to the same user.
- Use database transactions when changing balances and writing ledger entries.
- Consider immutable ledger entries and reversal transactions instead of editing or deleting posted financial records.
- Add explicit currency handling if multiple currencies are supported.
- Add indexes based on real query patterns, such as `(user_id, date)` and `(user_id, cycle_id)`.

---

## 8. Development roadmap

### Phase 1 — Foundation

- User authentication
- PostgreSQL connection
- GORM models and migrations
- User settings
- Accounts
- Categories

### Phase 2 — Salary management

- Create salary cycle
- Set salary amount and dates
- Distribute budget
- Update allocations
- Manage additional income

### Phase 3 — Transactions

- Add income and expenses
- Transfers and refunds
- Transaction history
- Category-wise calculations

### Phase 4 — Financial engine

- Remaining budget
- Daily calculations
- Carry-forward
- Cycle closing
- Historical summaries

### Phase 5 — Savings and goals

- Savings tracking
- Financial goals
- Contributions and withdrawals

### Phase 6 — Dashboard

- Analytics and charts
- Calendar
- Financial reports
- Notifications

---

## 9. Final architectural recommendations

Keep these three concepts separate:

| Concept | Meaning |
|---|---|
| Salary cycle | The user's financial month |
| Budget allocation | Where the user plans to use money |
| Transaction | What actually happened to the money |

Example: Allocating ₹5,000 to savings is a budget decision, not necessarily a transfer to a savings account. Record the actual transfer separately if money moves between accounts.

Build the financial engine around `salary_cycles`, `transactions`, and `budget_allocations`. Add goals, investments, loans, reports, and notifications around that foundation.

### Important design decisions to settle before implementation

1. **Cycle creation:** Does the next cycle start automatically when the previous one ends, or only after the user confirms it?
2. **Cycle duration:** Is the end date calculated from the next salary date (for example, 20th to 19th), or can users choose an arbitrary end date?
3. **Carry-forward:** Does the full closing balance carry forward, or should savings and account balances be handled separately?
4. **Savings:** Is a savings category only a planned allocation, or should it also represent money moved into a dedicated account?
5. **Closed cycles:** Can a user edit historical transactions after closing, or must they reopen the cycle with an audit record?

These decisions affect the final constraints, ledger behavior, and cycle-closing service.
