# Personal Finance App — Target API & SQL Reference

> **Stack:** Go · GORM · PostgreSQL  
> **Money format:** Proposed integer minor units (paise). The current `int64` model fields do not enforce a scale.  
> **Auth:** JWT (Access token 15 min · Refresh session 7 days)  
> **Base URL:** `https://api.yourapp.com/v1`

> **Implementation status:** This is a target design, not a description of every current API implementation. The source defines eleven GORM models, including `user_sessions` for refresh-session persistence. It does not define `password_resets`, email-verification tokens, `email_verified`, audit-log, or budget-reallocation tables. `Transaction.TransferID` does not identify an original transaction as a foreign-key relationship. Endpoints and SQL requiring those objects need additional models/migrations before implementation. Allocation upserts and the one-active-cycle rule also depend on unique indexes that are recommendations below, not constraints in the current models.
>
> **SQL type labels:** `[READ]` is a read-only query; `[WRITE]` inserts, updates, or deletes data; `[READ + WRITE]` combines reads and data changes; `[DDL WRITE]` changes the schema. `SELECT` inside `INSERT ... SELECT` is a write. Snippets marked `[SQL FRAGMENT]` are not standalone queries.

---

## Table of Contents

1. [Base Setup & Conventions](#1-base-setup--conventions)
2. [API Endpoints](#2-api-endpoints)
   - [2.1 Authentication](#21-authentication)
   - [2.2 User Profile](#22-user-profile)
   - [2.3 Salary Cycles](#23-salary-cycles)
   - [2.4 Budget Allocations](#24-budget-allocations)
   - [2.5 Categories](#25-categories)
   - [2.6 Accounts](#26-accounts)
   - [2.7 Transactions](#27-transactions)
   - [2.8 Financial Goals](#28-financial-goals)
   - [2.9 Dashboard & Analytics](#29-dashboard--analytics)
   - [2.10 Settings](#210-settings)
3. [SQL Queries Reference](#3-sql-queries-reference)
   - [3.1 Auth Queries](#31-auth-queries)
   - [3.2 Salary Cycle Queries](#32-salary-cycle-queries)
   - [3.3 Budget Allocation Queries](#33-budget-allocation-queries)
   - [3.4 Category Queries](#34-category-queries)
   - [3.5 Account Queries](#35-account-queries)
   - [3.6 Transaction Queries](#36-transaction-queries)
   - [3.7 Financial Goal Queries](#37-financial-goal-queries)
   - [3.8 Dashboard & Analytics Queries](#38-dashboard--analytics-queries)
4. [Business Logic Notes](#4-business-logic-notes)

---

## 1. Base Setup & Conventions

### Request Headers

```http
Authorization: Bearer <access_token>
Content-Type: application/json
X-Timezone: Asia/Kolkata
```

### Standard Response Envelope

```json
{
  "success": true,
  "data": { ... },
  "message": "optional message",
  "meta": {
    "page": 1,
    "per_page": 20,
    "total": 150
  }
}
```

### Standard Error Envelope

```json
{
  "success": false,
  "error": {
    "code": "CYCLE_ALREADY_ACTIVE",
    "message": "An active salary cycle already exists.",
    "field": "status"
  }
}
```

### Common Error Codes

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHORIZED` | 401 | Missing or invalid token |
| `FORBIDDEN` | 403 | Resource belongs to another user |
| `NOT_FOUND` | 404 | Record does not exist |
| `VALIDATION_ERROR` | 422 | Invalid request body |
| `CYCLE_ALREADY_ACTIVE` | 409 | One active cycle constraint violated |
| `INSUFFICIENT_ALLOCATION` | 400 | Spending exceeds allocation |
| `CYCLE_NOT_ACTIVE` | 400 | Operation requires active cycle |

### Pagination Query Params (list endpoints)

| Param | Default | Description |
|---|---|---|
| `page` | 1 | Page number |
| `per_page` | 20 | Records per page (max 100) |
| `sort` | `created_at` | Sort field |
| `order` | `desc` | `asc` or `desc` |

---

## 2. API Endpoints

---

### 2.1 Authentication

---

#### `POST /auth/register`

**Description:** Create a new user account. Sends email verification.  
**Auth:** Public

**Request Body:**
```json
{
  "name": "Buddhadeb Koner",
  "email": "user@example.com",
  "password": "StrongPass@123"
}
```

**Response `201`:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "name": "Buddhadeb Koner",
      "email": "user@example.com",
      "created_at": "2026-12-05T10:00:00Z"
    },
    "message": "Verification email sent."
  }
}
```

**Validations:** `email` unique · `password` min 8 chars with 1 uppercase, 1 number, 1 special char

---

#### `POST /auth/login`

**Description:** Authenticate and receive access + refresh tokens.  
**Auth:** Public

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "StrongPass@123"
}
```

**Response `200`:**
```json
{
  "status": "success",
  "msg": "login successful",
  "data": {
    "access_token": "eyJhbGc...",
    "token_type": "Bearer",
    "expires_in": 900,
    "user": {
      "id": 1,
      "name": "Buddhadeb Koner",
      "email": "user@example.com"
    }
  }
}
```
The refresh token is an opaque random value sent only in an `HttpOnly` cookie scoped to `/auth`; PostgreSQL stores its SHA-256 hash in `user_sessions`.

---

#### `POST /auth/logout`

**Description:** Invalidate the current refresh token.  
**Auth:** Public (refresh token in an `HttpOnly` cookie; configured-origin check required)

**Response `200`:**
```json
{
  "status": "success",
  "msg": "logged out successfully",
  "data": {}
}
```

---

#### `POST /auth/refresh`

**Description:** Exchange a valid refresh token for a new access token.  
**Auth:** Public (refresh token in an `HttpOnly` cookie; configured-origin check required)

**Response `200`:**
```json
{
  "status": "success",
  "msg": "token refreshed",
  "data": {
    "access_token": "eyJhbGc...",
    "token_type": "Bearer",
    "expires_in": 900
  }
}
```
The refresh cookie is rotated atomically; the previous refresh token cannot be used again.

---

#### `GET /auth/me`

**Description:** Return the authenticated user's public profile.  
**Auth:** Required (`Authorization: Bearer <access_token>`)

**Response `200`:** The `data` object contains only `id`, `name`, and `email`.

---

#### `POST /auth/forgot-password`

**Description:** Send a password reset link to the user's email.  
**Auth:** Public

**Request Body:**
```json
{ "email": "user@example.com" }
```

**Response `200`:**
```json
{ "success": true, "message": "Reset link sent if email exists." }
```

> Always returns 200 to prevent email enumeration.

---

#### `POST /auth/reset-password`

**Description:** Reset password using the token from the email link.  
**Auth:** Public

**Request Body:**
```json
{
  "token": "reset_token_from_email",
  "password": "NewStrongPass@123"
}
```

**Response `200`:**
```json
{ "success": true, "message": "Password updated. Please log in." }
```

---

#### `POST /auth/verify-email`

**Description:** Verify email address using the token from the verification email.  
**Auth:** Public

**Request Body:**
```json
{ "token": "verify_token_from_email" }
```

**Response `200`:**
```json
{ "success": true, "message": "Email verified." }
```

---

### 2.2 User Profile

---

#### `GET /users/me`

**Description:** Get the authenticated user's profile.  
**Auth:** Required

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Buddhadeb Koner",
    "email": "user@example.com",
    "email_verified": true,
    "created_at": "2026-12-01T10:00:00Z",
    "updated_at": "2026-12-05T10:00:00Z"
  }
}
```

---

#### `PUT /users/me`

**Description:** Update profile name or email.  
**Auth:** Required

**Request Body:**
```json
{
  "name": "Buddhadeb Koner",
  "email": "new@example.com"
}
```

**Response `200`:** Returns updated user object.

---

#### `PUT /users/me/password`

**Description:** Change password while logged in.  
**Auth:** Required

**Request Body:**
```json
{
  "current_password": "OldPass@123",
  "new_password": "NewPass@123"
}
```

**Response `200`:**
```json
{ "success": true, "message": "Password changed." }
```

---

#### `DELETE /users/me`

**Description:** Soft-delete (deactivate) the user account. All financial data is preserved.  
**Auth:** Required

**Request Body:**
```json
{ "password": "confirm_with_password" }
```

**Response `200`:**
```json
{ "success": true, "message": "Account deactivated." }
```

---

### 2.3 Salary Cycles

---

#### `GET /cycles`

**Description:** List all salary cycles for the authenticated user.  
**Auth:** Required  
**Query Params:** `status=active|closed|draft` · `page` · `per_page`

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 5,
      "account_id": 1,
      "name": "December 2026",
      "start_date": "2026-12-20",
      "end_date": "2027-01-19",
      "salary_amount": 2500000,
      "carry_forward": 0,
      "status": "active",
      "elapsed_days": 15,
      "remaining_days": 15,
      "closed_at": null
    }
  ],
  "meta": { "total": 5, "page": 1, "per_page": 20 }
}
```

> `elapsed_days` and `remaining_days` are computed on read from the user's timezone, never stored.

---

#### `POST /cycles`

**Description:** Create a new salary cycle and deposit its salary into the selected account as a linked income transaction. Enforces one active cycle per user.
**Auth:** Required

**Request Body:**
```json
{
  "name": "December 2026",
  "start_date": "2026-12-20",
  "end_date": "2027-01-19",
  "salary_amount": 2500000,
  "account_id": 1
}
```

`salary_amount` and all balances are integer paise. The selected account is credited in the same database transaction as cycle creation; the salary transaction is marked as cycle salary and is not added a second time to cycle income totals.

**Response `201`:** Returns the created cycle, including `account_id`.
**Error:** `CYCLE_ALREADY_ACTIVE` if an active cycle exists.

---

#### `GET /cycles/active`

**Description:** Get the currently active cycle, if any, with live progress.  
**Auth:** Required

**Response `200`:**
```json
{
  "status": "success",
  "data": {
    "id": 5,
    "account_id": 1,
    "name": "December 2026",
    "start_date": "2026-12-20",
    "end_date": "2027-01-19",
    "salary_amount": 2500000,
    "carry_forward": 0,
    "status": "active",
    "total_income": 2500000,
    "total_expense": 1800000,
    "total_allocated": 2400000,
    "unallocated": 100000,
    "elapsed_days": 15,
    "remaining_days": 15,
    "progress_percent": 50
  }
}
```
If the user has no active cycle, the response is `200` with `"data": null`.
Elapsed and remaining days are inclusive calendar-day counts using `X-Timezone` (default: `Asia/Kolkata`); `progress_percent` is the elapsed-day ratio rounded down.

---

#### `GET /cycles/:id`

**Description:** Get a specific cycle by ID.  
**Auth:** Required

**Response `200`:** Cycle object with income, expense, allocation, unallocated, progress, and (if closed) summary totals. The lookup is scoped to the authenticated user.

---

#### `PUT /cycles/:id`

**Description:** Partially update a cycle (name, salary amount, dates). Only allowed on `draft` or `active` cycles.
**Auth:** Required

**Request Body:**
```json
{
  "name": "December 2026 (Updated)",
  "salary_amount": 2600000
}
```

At least one field is required. `end_date` must remain after `start_date`.

**Response `200`:** Updated cycle object.
Changing `salary_amount` also adjusts the linked salary transaction and account balance atomically. An update that would make the account balance negative is rejected.

---

#### `POST /cycles/:id/close`

**Description:** Close an active cycle. Calculates summary, records carry-forward. Runs in a DB transaction.  
**Auth:** Required

**Request Body:**
```json
{
  "auto_start_next": true,
  "carry_forward": true,
  "next_cycle_name": "January 2027",
  "next_start_date": "2027-01-20",
  "next_end_date": "2027-02-19",
  "next_salary_amount": 2500000,
  "next_account_id": 1
}
```

`carry_forward` defaults to `true`. If selected, the signed closing balance is recorded in the summary and applied to the next cycle when one is created by this request; if `false`, that next cycle starts with zero carry-forward. The next-cycle fields are required only when `auto_start_next` is `true`.
When `auto_start_next` is `true`, `next_account_id` is required. The next salary deposit and its income transaction are created atomically with the new cycle.

**Response `200`:**
```json
{
  "status": "success",
  "data": {
    "closed_cycle": {
      "id": 5,
      "status": "closed",
      "summary": {
        "total_income": 3000000,
        "total_expense": 2200000,
        "total_savings": 800000,
        "closing_balance": 800000,
        "carry_forward": 800000
      }
    },
    "next_cycle": {
      "id": 6,
      "name": "January 2027",
      "status": "active",
      "carry_forward": 800000
    }
  }
}
```

---

### 2.4 Budget Allocations

---

#### `GET /cycles/:cycleId/allocations`

**Description:** List all budget allocations for a cycle with actual spending per category.  
**Auth:** Required

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 12,
      "category_id": 3,
      "category_name": "Food",
      "category_icon": "🍔",
      "category_color": "#F97316",
      "allocated": 400000,
      "actual_spent": 180000,
      "available": 220000,
      "percent_used": 45.0
    }
  ],
  "summary": {
    "total_income": 2500000,
    "total_allocated": 2400000,
    "unallocated": 100000,
    "total_spent": 1200000,
    "total_available": 1200000
  }
}
```

---

#### `POST /cycles/:cycleId/allocations`

**Description:** Set or update an allocation for a category in a cycle.  
**Auth:** Required

**Request Body:**
```json
{
  "category_id": 3,
  "allocated": 400000
}
```

**Response `201`:** Created or updated allocation.  
**Error:** `CYCLE_NOT_ACTIVE` if cycle is closed.

---

#### `PUT /cycles/:cycleId/allocations/bulk`

**Description:** Set multiple allocations in one request (initial budget distribution).  
**Auth:** Required

**Request Body:**
```json
{
  "allocations": [
    { "category_id": 1, "allocated": 400000 },
    { "category_id": 2, "allocated": 400000 },
    { "category_id": 3, "allocated": 200000 },
    { "category_id": 4, "allocated": 500000 }
  ]
}
```

**Response `200`:** Array of upserted allocations.

---

#### `POST /cycles/:cycleId/allocations/transfer`

**Description:** Move planned money from one category to another. A reallocation audit record requires a schema addition.  
**Auth:** Required

**Request Body:**
```json
{
  "from_category_id": 3,
  "to_category_id": 7,
  "amount": 100000,
  "note": "Moving surplus food budget to shopping"
}
```

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "from": { "category_id": 3, "allocated": 300000 },
    "to": { "category_id": 7, "allocated": 300000 }
  }
}
```

> The current models can store the two updated allocations, but do not include a budget-reallocation/audit entity.

---

#### `GET /cycles/:cycleId/allocations/summary`

**Description:** Planned vs actual summary for all categories in a cycle.  
**Auth:** Required

**Response `200`:** Comparison table of allocated vs spent per category with over/under status.

---

### 2.5 Categories

---

#### `GET /categories`

**Description:** List categories owned by the user. Shared system-default categories are not supported by the current non-null `Category.UserID` model; use a nullable owner or separate defaults table before adding them.  
**Auth:** Required  
**Query Params:** `type=income|expense|saving` · `include_subcategories=true`

The current API returns only categories owned by the authenticated user. With `include_subcategories=true`, direct children are nested under each top-level category; otherwise categories are returned as a flat list.

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Salary",
      "type": "income",
      "parent_id": null,
      "icon": "💼",
      "color": "#10B981",
      "is_default": true,
      "subcategories": []
    },
    {
      "id": 5,
      "name": "Food",
      "type": "expense",
      "parent_id": null,
      "icon": "🍔",
      "color": "#F97316",
      "is_default": false,
      "subcategories": [
        { "id": 11, "name": "Groceries", "type": "expense" },
        { "id": 12, "name": "Restaurants", "type": "expense" }
      ]
    }
  ]
}
```

---

#### `POST /categories`

**Description:** Create a custom category.  
**Auth:** Required

**Request Body:**
```json
{
  "name": "Recharge",
  "type": "expense",
  "parent_id": null,
  "icon": "📱",
  "color": "#6366F1"
}
```

**Response `201`:** Created category.
The optional `parent_id` must reference a top-level category owned by the authenticated user and have the same category type.

---

#### `GET /categories/:id`

**Description:** Get a single category with its subcategories.  
**Auth:** Required

---

#### `PUT /categories/:id`

**Description:** Update a category (cannot modify system defaults).  
**Auth:** Required

---

#### `DELETE /categories/:id`

**Description:** Soft-delete a category. Fails if it has transactions.  
**Auth:** Required

**Error:** `CATEGORY_HAS_TRANSACTIONS` if used in any transaction.

---

### 2.6 Accounts

---

#### `GET /accounts`

**Description:** List all accounts with current balances.  
**Auth:** Required

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "SBI Savings",
      "type": "bank",
      "balance": 1500000,
      "currency": "INR",
      "created_at": "2026-12-01T10:00:00Z"
    },
    {
      "id": 2,
      "name": "Cash Wallet",
      "type": "cash",
      "balance": 200000,
      "currency": "INR"
    }
  ],
  "summary": {
    "total_balance": 1700000,
    "total_accounts": 2
  }
}
```

---

#### `POST /accounts`

**Description:** Create a new account with an opening balance.  
**Auth:** Required

**Request Body:**
```json
{
  "name": "SBI Savings",
  "type": "bank",
  "opening_balance": 1500000,
  "currency": "INR"
}
```

**Account types:** `cash` · `bank` · `savings` · `credit_card`
`opening_balance` is integer paise. A positive opening balance is recorded as an `opening_balance` ledger transaction.

**Response `201`:** Created account.

---

#### `GET /accounts/:id`

**Description:** Get account details. Use the account transaction endpoint below for paginated ledger history.
**Auth:** Required

---

#### `PUT /accounts/:id`

**Description:** Update account name or type.  
**Auth:** Required

---

#### `DELETE /accounts/:id`

**Description:** Soft-delete an account. Balance must be zero or user confirms write-off.  
**Auth:** Required

---

#### `POST /accounts/transfer`

**Description:** Transfer money between two accounts. Creates a linked pair of `transfer` transactions. Does not count as income or expense. Runs in a DB transaction.  
**Auth:** Required

**Request Body:**
```json
{
  "from_account_id": 1,
  "to_account_id": 2,
  "amount": 100000,
  "note": "ATM withdrawal",
  "date": "2026-12-05"
}
```

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "transfer_id": "uuid-string",
    "debit_transaction_id": 45,
    "credit_transaction_id": 46,
    "from_account": { "id": 1, "balance": 1400000 },
    "to_account": { "id": 2, "balance": 300000 }
  }
}
```

---

#### `GET /accounts/:id/transactions`

**Description:** Get paginated transaction history for a specific account, including transfer direction and counterpart account.
**Auth:** Required  
**Query Params:** `page` · `per_page` (maximum 100)

---

### 2.7 Transactions

---

#### `GET /transactions`

**Description:** List all transactions with optional filters.  
**Auth:** Required  
**Query Params:** `cycle_id` · `account_id` · `category_id` · `type` · `from_date` · `to_date` · `search` · `page`
`per_page` is also supported (default 20, maximum 100). All filters are scoped to the authenticated user.

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 23,
      "type": "expense",
      "amount": 30000,
      "note": "Lunch at canteen",
      "date": "2026-12-05",
      "category": { "id": 5, "name": "Food", "icon": "🍔" },
      "account": { "id": 2, "name": "Cash Wallet" },
      "cycle_id": 5,
      "transfer_id": null,
      "created_at": "2026-12-05T13:00:00Z"
    }
  ],
  "meta": { "total": 42, "page": 1, "per_page": 20 }
}
```

---

#### `POST /transactions`

**Description:** Record a new income or expense transaction. Updates account balance atomically.  
**Auth:** Required

**Request Body:**
```json
{
  "type": "expense",
  "amount": 30000,
  "category_id": 5,
  "account_id": 2,
  "cycle_id": 5,
  "note": "Lunch at canteen",
  "date": "2026-12-05T13:00:00+05:30"
}
```

**Response `201`:** Created transaction with updated account balance.  
**Note:** Use `POST /accounts/transfer` for transfers — do not use this endpoint for transfers.
Income and expense creation changes the selected account balance atomically with the transaction insert. The account and category must belong to the authenticated user; category type must match transaction type. An optional `cycle_id` must reference a non-closed cycle owned by the user.

---

#### `GET /transactions/:id`

**Description:** Get a single transaction.  
**Auth:** Required

---

#### `PUT /transactions/:id`

**Description:** Update a transaction (amount, note, category, date). Recalculates account balance delta.  
**Auth:** Required

**Note:** Closed cycles are read-only.

---

#### `DELETE /transactions/:id`

**Description:** Soft-delete a transaction. Reverses the account balance change.  
**Auth:** Required

**Note:** A `refund` type is preferred over deletion for returned purchases — it keeps the audit trail.

---

#### `POST /transactions/:id/refund`

**Description:** Record a refund against an existing expense transaction.  
**Auth:** Required

**Request Body:**
```json
{
  "amount": 30000,
  "note": "Returned item",
  "account_id": 2,
  "date": "2026-12-06"
}
```

**Response `201`:** Refund transaction linked to original via `transfer_id` grouping.

> In the current model, `TransferID` is only a string field and does not link a refund to its original transaction. Add an `OriginalTransactionID` relationship or dedicated refund model if that linkage must be enforced.
>
> Cycle-close and analytics SQL currently sum only `income` and `expense` transactions, so they do not account for rows with `type = 'refund'`. Define and apply refund accounting consistently before relying on those totals.

---

#### `GET /cycles/:cycleId/transactions`

**Description:** All transactions for a specific cycle, with totals.  
**Auth:** Required

---

### 2.8 Financial Goals

---

#### `GET /goals`

**Description:** List all financial goals with progress.  
**Auth:** Required  
**Query Params:** `status=active|completed|abandoned`

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "MacBook Pro",
      "target": 20000000,
      "current_amount": 5000000,
      "progress_percent": 25.0,
      "target_date": "2027-06-30",
      "status": "active",
      "monthly_needed": 1250000
    }
  ]
}
```

---

#### `POST /goals`

**Description:** Create a new financial goal.  
**Auth:** Required

**Request Body:**
```json
{
  "name": "MacBook Pro",
  "target": 20000000,
  "target_date": "2027-06-30"
}
```

**Response `201`:** Created goal.

---

#### `GET /goals/:id`

**Description:** Get a single goal with full contribution history.  
**Auth:** Required

---

#### `PUT /goals/:id`

**Description:** Update goal name, target amount, or target date.  
**Auth:** Required

---

#### `DELETE /goals/:id`

**Description:** Soft-delete (abandon) a goal.  
**Auth:** Required

---

#### `POST /goals/:id/contributions`

**Description:** Add a deposit or withdrawal to a goal.  
**Auth:** Required

**Request Body:**
```json
{
  "type": "deposit",
  "amount": 500000,
  "note": "December savings"
}
```

**Types:** `deposit` · `withdrawal`

> `GoalContribution` has no `CycleID`; this request cannot persist a `cycle_id` without a model/schema change.

**Response `201`:**
```json
{
  "success": true,
  "data": {
    "contribution_id": 8,
    "goal": {
      "id": 1,
      "current_amount": 5500000,
      "progress_percent": 27.5
    }
  }
}
```

---

#### `GET /goals/:id/contributions`

**Description:** List all contributions for a goal.  
**Auth:** Required

---

#### `DELETE /goals/:goalId/contributions/:contribId`

**Description:** Reverse a contribution (creates a reversal entry, does not delete).  
**Auth:** Required

---

### 2.9 Dashboard & Analytics

---

#### `GET /dashboard`

**Description:** Main dashboard — active cycle summary, top stats, and recent transactions.  
**Auth:** Required

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "active_cycle": {
      "id": 5,
      "name": "December 2026",
      "elapsed_days": 15,
      "remaining_days": 15,
      "progress_percent": 50
    },
    "stats": {
      "total_income": 3000000,
      "total_expense": 1800000,
      "remaining_budget": 1200000,
      "total_savings": 500000,
      "net_worth": 2200000,
      "avg_daily_expense": 120000,
      "projected_end_balance": 300000,
      "highest_spending_category": "Food"
    },
    "recent_transactions": [ ... ],
    "goals_snapshot": [
      { "name": "MacBook Pro", "progress_percent": 27.5 }
    ]
  }
}
```

---

#### `GET /analytics/spending`

**Description:** Daily and weekly spending trend for the active or specified cycle.  
**Auth:** Required  
**Query Params:** `cycle_id` · `group_by=daily|weekly`

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "labels": ["Dec 20", "Dec 21", "Dec 22"],
    "values": [150000, 230000, 80000],
    "average": 153333
  }
}
```

---

#### `GET /analytics/income-vs-expense`

**Description:** Income vs expense comparison across multiple cycles.  
**Auth:** Required  
**Query Params:** `last_n_cycles=6`

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "cycle_name": "Nov 2026",
      "income": 2500000,
      "expense": 2100000,
      "savings": 400000
    }
  ]
}
```

---

#### `GET /analytics/category-breakdown`

**Description:** Spending percentage and amount per category for a cycle.  
**Auth:** Required  
**Query Params:** `cycle_id` (defaults to active cycle)

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "category_id": 5,
      "category_name": "Food",
      "amount_spent": 400000,
      "allocated": 400000,
      "percent_of_expense": 22.2,
      "over_budget": false
    }
  ]
}
```

---

#### `GET /analytics/budget-vs-actual`

**Description:** Planned vs actual for every category in a cycle.  
**Auth:** Required  
**Query Params:** `cycle_id`

---

#### `GET /analytics/cycle-comparison`

**Description:** Side-by-side comparison of two salary cycles.  
**Auth:** Required  
**Query Params:** `cycle_a_id` · `cycle_b_id`

---

### 2.10 Settings

---

#### `GET /settings`

**Description:** Get the authenticated user's settings.  
**Auth:** Required

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "currency": "INR",
    "timezone": "Asia/Kolkata",
    "date_format": "DD-MM-YYYY",
    "salary_day": 20,
    "cycle_duration": 30,
    "auto_carry_forward": true,
    "budget_alert_threshold": 80,
    "notifications_enabled": true,
    "theme": "dark"
  }
}
```

---

#### `PUT /settings`

**Description:** Update one or more settings.  
**Auth:** Required

**Request Body:**
```json
{
  "salary_day": 25,
  "auto_carry_forward": false,
  "budget_alert_threshold": 90
}
```

**Response `200`:** Updated settings object.

---

## 3. SQL Queries Reference

> For authenticated operations, bind `user_id` from the verified JWT and never trust a `user_id` from the request body. Public authentication queries use credentials or tokens and are not scoped by an authenticated user ID.

---

### 3.1 Auth Queries

---

**[WRITE] Register — Insert user:**
```sql
INSERT INTO users (name, email, password, created_at, updated_at)
VALUES ($1, $2, $3, NOW(), NOW())
RETURNING id, name, email, created_at;
```

**[WRITE] Register — Insert default settings:**
```sql
INSERT INTO user_settings (user_id, currency, timezone, settings, created_at, updated_at)
VALUES ($1, 'INR', 'Asia/Kolkata', '{"salary_day":1,"cycle_duration":30,"notifications":true,"budget_alerts":true,"theme":"light","date_format":"DD-MM-YYYY","auto_carry_forward":true}'::jsonb, NOW(), NOW());
```

**[READ] Login — Fetch user by email:**
```sql
SELECT id, name, email, password, deleted_at
FROM users
WHERE email = $1
  AND deleted_at IS NULL;
```

**[WRITE] Login — Store refresh-token hash in a session:**
```sql
INSERT INTO user_sessions (user_id, refresh_token_hash, expires_at, created_at)
VALUES ($1, $2, NOW() + INTERVAL '7 days', NOW())
RETURNING id;
```

**[WRITE] Logout — Revoke the session:**
```sql
UPDATE user_sessions
SET revoked_at = NOW()
WHERE refresh_token_hash = $1
  AND revoked_at IS NULL;
```

**[READ + WRITE] Token Refresh — Validate and rotate the session token:**
```sql
SELECT id, user_id, expires_at
FROM user_sessions
WHERE refresh_token_hash = $1
  AND revoked_at IS NULL
  AND expires_at > NOW()
FOR UPDATE;

UPDATE user_sessions
SET refresh_token_hash = $2,
    expires_at = NOW() + INTERVAL '7 days',
    last_used_at = NOW()
WHERE id = $3
  AND refresh_token_hash = $1
  AND revoked_at IS NULL;
```

**[WRITE] Forgot Password — Store reset token (requires a `password_resets` table and unique `user_id`):**
```sql
INSERT INTO password_resets (user_id, token_hash, expires_at, created_at)
VALUES ($1, $2, NOW() + INTERVAL '1 hour', NOW())
ON CONFLICT (user_id) DO UPDATE
  SET token_hash = EXCLUDED.token_hash,
      expires_at = EXCLUDED.expires_at;
```

**[READ + WRITE] Reset Password — Validate token and update (requires a `password_resets` table):**
```sql
-- Run all steps in one database transaction.
-- Step 1: validate
SELECT pr.user_id FROM password_resets pr
WHERE pr.token_hash = $1 AND pr.expires_at > NOW();

-- Step 2: update password
UPDATE users SET password = $1, updated_at = NOW()
WHERE id = $2;

-- Step 3: delete used token
DELETE FROM password_resets WHERE user_id = $2;
```

---

### 3.2 Salary Cycle Queries

---

**[READ] List all cycles for user:**
```sql
SELECT id, name, start_date, end_date, salary_amount, carry_forward, status, closed_at, created_at
FROM salary_cycles
WHERE user_id = $1
  AND deleted_at IS NULL
ORDER BY start_date DESC
LIMIT $2 OFFSET $3;
```

**[READ] Get active cycle with live computed stats:**
```sql
SELECT
  sc.id,
  sc.name,
  sc.start_date,
  sc.end_date,
  sc.salary_amount,
  sc.carry_forward,
  sc.status,
  sc.salary_amount + sc.carry_forward
    + COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense,
  COALESCE((
    SELECT SUM(allocated)
    FROM budget_allocations
    WHERE cycle_id = sc.id AND user_id = sc.user_id AND deleted_at IS NULL
  ), 0) AS total_allocated
FROM salary_cycles sc
LEFT JOIN transactions t
  ON t.cycle_id = sc.id
  AND t.user_id = sc.user_id
  AND t.deleted_at IS NULL
WHERE sc.user_id = $1
  AND sc.status = 'active'
  AND sc.deleted_at IS NULL
GROUP BY sc.id;
```

**[READ] Check for active cycle before creating (the recommended partial unique index is not in the current model):**
```sql
SELECT id FROM salary_cycles
WHERE user_id = $1
  AND status = 'active'
  AND deleted_at IS NULL
LIMIT 1;
```

**[WRITE] Create new cycle:**
```sql
INSERT INTO salary_cycles (user_id, name, start_date, end_date, salary_amount, carry_forward, status, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, 'active', NOW(), NOW())
RETURNING *;
```

**[READ + WRITE] Close a cycle — wrap all in a DB transaction:**
```sql
-- 1. Compute totals (salary and carry-forward are stored on salary_cycles;
--    additional income is stored as income transactions)
SELECT
  sc.salary_amount + sc.carry_forward
    + COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense
FROM salary_cycles sc
LEFT JOIN transactions t
  ON t.cycle_id = sc.id
  AND t.user_id = sc.user_id
  AND t.deleted_at IS NULL
WHERE sc.id = $2
  AND sc.user_id = $1
  AND sc.deleted_at IS NULL
GROUP BY sc.id;

-- 2. Insert cycle summary
INSERT INTO cycle_summaries (user_id, cycle_id, total_income, total_expense, total_savings, closing_balance, carry_forward, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW());

-- 3. Mark cycle closed
UPDATE salary_cycles
SET status = 'closed', closed_at = NOW(), updated_at = NOW()
WHERE id = $2 AND user_id = $1 AND deleted_at IS NULL;

-- 4. If auto_start_next: insert next cycle with carry_forward
INSERT INTO salary_cycles (user_id, name, start_date, end_date, salary_amount, carry_forward, status, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, 'active', NOW(), NOW());
```

**[READ] Get cycle by id (ownership check):**
```sql
SELECT * FROM salary_cycles
WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL;
```

---

### 3.3 Budget Allocation Queries

---

**[READ] Get all allocations for a cycle with actual spending:**
```sql
SELECT
  ba.id,
  ba.category_id,
  c.name            AS category_name,
  c.icon,
  c.color,
  ba.allocated,
  COALESCE(SUM(t.amount), 0)                          AS actual_spent,
  ba.allocated - COALESCE(SUM(t.amount), 0)           AS available,
  ROUND(COALESCE(SUM(t.amount), 0) * 100.0 / NULLIF(ba.allocated, 0), 2) AS percent_used
FROM budget_allocations ba
JOIN categories c ON c.id = ba.category_id
  AND c.user_id = $2 AND c.deleted_at IS NULL
LEFT JOIN transactions t
  ON t.category_id = ba.category_id
  AND t.cycle_id = ba.cycle_id
  AND t.user_id = $2
  AND t.type = 'expense'
  AND t.deleted_at IS NULL
WHERE ba.cycle_id = $1
  AND ba.user_id = $2
  AND ba.deleted_at IS NULL
GROUP BY ba.id, c.name, c.icon, c.color
ORDER BY ba.allocated DESC;
```

**[WRITE] Upsert a single allocation (requires a partial unique index on live `(cycle_id, category_id)` rows):**
```sql
-- The current model does not define the partial unique index required by this ON CONFLICT target.
INSERT INTO budget_allocations (user_id, cycle_id, category_id, allocated, created_at, updated_at)
VALUES ($1, $2, $3, $4, NOW(), NOW())
ON CONFLICT (cycle_id, category_id) WHERE deleted_at IS NULL DO UPDATE
  SET allocated = EXCLUDED.allocated,
      updated_at = NOW();
```

**[WRITE] Bulk upsert allocations (requires a partial unique index on live `(cycle_id, category_id)` rows):**
```sql
-- The current model does not define the partial unique index required by this ON CONFLICT target.
-- Validate that both input arrays have the same number of elements before executing.
INSERT INTO budget_allocations (user_id, cycle_id, category_id, allocated, created_at, updated_at)
SELECT $1, $2, unnest($3::int[]), unnest($4::bigint[]), NOW(), NOW()
ON CONFLICT (cycle_id, category_id) WHERE deleted_at IS NULL DO UPDATE
  SET allocated = EXCLUDED.allocated,
      updated_at = NOW();
```

**[WRITE] Transfer budget between categories:**
```sql
-- Run in a transaction
UPDATE budget_allocations
SET allocated = allocated - $1, updated_at = NOW()
WHERE cycle_id = $2 AND category_id = $3 AND user_id = $4;

UPDATE budget_allocations
SET allocated = allocated + $1, updated_at = NOW()
WHERE cycle_id = $2 AND category_id = $5 AND user_id = $4;
```

**[READ] Cycle allocation summary:**
```sql
SELECT
  SUM(ba.allocated)                                     AS total_allocated,
  sc.salary_amount + sc.carry_forward
    + COALESCE((
        SELECT SUM(t.amount)
        FROM transactions t
        WHERE t.cycle_id = sc.id
          AND t.user_id = sc.user_id
          AND t.type = 'income'
          AND t.deleted_at IS NULL
      ), 0) AS total_income,
  sc.salary_amount + sc.carry_forward
    + COALESCE((
        SELECT SUM(t.amount)
        FROM transactions t
        WHERE t.cycle_id = sc.id
          AND t.user_id = sc.user_id
          AND t.type = 'income'
          AND t.deleted_at IS NULL
      ), 0)
    - SUM(ba.allocated) AS unallocated
FROM budget_allocations ba
JOIN salary_cycles sc ON sc.id = ba.cycle_id
WHERE ba.cycle_id = $1 AND ba.user_id = $2 AND ba.deleted_at IS NULL
  AND sc.user_id = $2 AND sc.deleted_at IS NULL
GROUP BY sc.salary_amount, sc.carry_forward;
```

---

### 3.4 Category Queries

---

**[READ] List user's categories:**
```sql
SELECT id, name, type, parent_id, icon, color, is_default
FROM categories
WHERE user_id = $1
  AND deleted_at IS NULL
  AND parent_id IS NULL
ORDER BY is_default DESC, name ASC;
```

**[READ] List categories with subcategories (self-join):**
```sql
SELECT
  p.id, p.name, p.type, p.icon, p.color, p.is_default,
  json_agg(
    json_build_object('id', c.id, 'name', c.name, 'type', c.type)
  ) FILTER (WHERE c.id IS NOT NULL) AS subcategories
FROM categories p
LEFT JOIN categories c
  ON c.parent_id = p.id
  AND c.user_id = p.user_id
  AND c.deleted_at IS NULL
WHERE p.user_id = $1
  AND p.deleted_at IS NULL
  AND p.parent_id IS NULL
GROUP BY p.id
ORDER BY p.is_default DESC, p.name;
```

**[WRITE] Create category:**
```sql
INSERT INTO categories (user_id, name, type, parent_id, icon, color, is_default, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, false, NOW(), NOW())
RETURNING *;
```

**[READ] Check for existing transactions before deletion:**
```sql
SELECT COUNT(*) FROM transactions
WHERE category_id = $1 AND user_id = $2 AND deleted_at IS NULL;
```

**[WRITE] Soft-delete category:**
```sql
UPDATE categories
SET deleted_at = NOW(), updated_at = NOW()
WHERE id = $1 AND user_id = $2 AND is_default = false AND deleted_at IS NULL;
```

---

### 3.5 Account Queries

---

**[READ] List accounts with total balance:**
```sql
SELECT
  id, name, type, balance, currency, created_at
FROM accounts
WHERE user_id = $1 AND deleted_at IS NULL
ORDER BY type, name;
```

**[READ] Get total balance across all accounts:**
```sql
SELECT SUM(balance) AS net_balance
FROM accounts
WHERE user_id = $1 AND deleted_at IS NULL;
```

**[WRITE] Create account with opening balance:**
```sql
INSERT INTO accounts (user_id, name, type, balance, currency, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
RETURNING *;
```

**[READ + WRITE] Transfer between accounts (run in DB transaction):**
```sql
-- Debit from source
UPDATE accounts
SET balance = balance - $1, updated_at = NOW()
WHERE id = $2 AND user_id = $3 AND deleted_at IS NULL
RETURNING balance;

-- Credit to destination
UPDATE accounts
SET balance = balance + $1, updated_at = NOW()
WHERE id = $4 AND user_id = $3 AND deleted_at IS NULL
RETURNING balance;

-- Insert debit transaction
INSERT INTO transactions (user_id, cycle_id, account_id, category_id, type, amount, note, date, transfer_id, created_at, updated_at)
VALUES ($3, $5, $2, NULL, 'transfer', $1, $6, $7, $8, NOW(), NOW());

-- Insert credit transaction
INSERT INTO transactions (user_id, cycle_id, account_id, category_id, type, amount, note, date, transfer_id, created_at, updated_at)
VALUES ($3, $5, $4, NULL, 'transfer', $1, $6, $7, $8, NOW(), NOW());
```

**[READ] Account transaction history:**
```sql
SELECT
  t.id, t.type, t.amount, t.note, t.date,
  c.name AS category_name, c.icon AS category_icon
FROM transactions t
LEFT JOIN categories c
  ON c.id = t.category_id AND c.user_id = t.user_id AND c.deleted_at IS NULL
WHERE t.account_id = $1
  AND t.user_id = $2
  AND t.deleted_at IS NULL
  AND ($3::date IS NULL OR t.date >= $3)
  AND ($4::date IS NULL OR t.date <= $4)
ORDER BY t.date DESC
LIMIT $5 OFFSET $6;
```

---

### 3.6 Transaction Queries

---

**[READ] List transactions with filters:**
```sql
SELECT
  t.id, t.type, t.amount, t.note, t.date, t.transfer_id,
  c.id AS category_id, c.name AS category_name, c.icon,
  a.id AS account_id, a.name AS account_name
FROM transactions t
LEFT JOIN categories c
  ON c.id = t.category_id AND c.user_id = t.user_id AND c.deleted_at IS NULL
LEFT JOIN accounts a
  ON a.id = t.account_id AND a.user_id = t.user_id AND a.deleted_at IS NULL
WHERE t.user_id = $1
  AND t.deleted_at IS NULL
  AND ($2::int IS NULL OR t.cycle_id = $2)
  AND ($3::int IS NULL OR t.account_id = $3)
  AND ($4::int IS NULL OR t.category_id = $4)
  AND ($5::text IS NULL OR t.type = $5)
  AND ($6::date IS NULL OR t.date >= $6)
  AND ($7::date IS NULL OR t.date <= $7)
  AND ($8::text IS NULL OR t.note ILIKE '%' || $8 || '%')
ORDER BY t.date DESC
LIMIT $9 OFFSET $10;
```

**[READ + WRITE] Create income/expense transaction + update account balance (DB transaction):**
```sql
-- Insert transaction
INSERT INTO transactions (user_id, cycle_id, account_id, category_id, type, amount, note, date, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
RETURNING id;

-- Update account balance
UPDATE accounts
SET balance = balance + CASE WHEN $5 = 'income' THEN $6 ELSE -$6 END,
    updated_at = NOW()
WHERE id = $3 AND user_id = $1 AND deleted_at IS NULL;
```

**[READ + WRITE] Update transaction and re-reconcile balance delta:**
```sql
-- This example changes amount, category, note, and date; type and account stay unchanged.
-- Transfer/refund edits require separate balance rules.
WITH old AS (
  SELECT id, user_id, account_id, amount, type
  FROM transactions
  WHERE id = $1
    AND user_id = $2
    AND deleted_at IS NULL
    AND type IN ('income', 'expense')
  FOR UPDATE
),
adjusted AS (
  UPDATE accounts a
  SET balance = a.balance + CASE
        WHEN old.type = 'income' THEN $3 - old.amount
        ELSE old.amount - $3
      END,
      updated_at = NOW()
  FROM old
  WHERE a.id = old.account_id
    AND a.user_id = old.user_id
    AND a.deleted_at IS NULL
  RETURNING a.id
)
UPDATE transactions t
SET amount = $3,
    category_id = $4,
    note = $5,
    date = $6,
    updated_at = NOW()
FROM old
JOIN adjusted ON adjusted.id = old.account_id
WHERE t.id = old.id
  AND t.user_id = old.user_id
RETURNING t.id;
```

**[READ + WRITE] Soft-delete an income/expense transaction and reverse its balance:**
```sql
-- Transfers must reverse both linked entries and both accounts atomically.
WITH old AS (
  SELECT id, user_id, account_id, amount, type
  FROM transactions
  WHERE id = $1
    AND user_id = $2
    AND deleted_at IS NULL
    AND type IN ('income', 'expense')
  FOR UPDATE
),
adjusted AS (
  UPDATE accounts a
  SET balance = a.balance + CASE
        WHEN old.type = 'income' THEN -old.amount
        ELSE old.amount
      END,
      updated_at = NOW()
  FROM old
  WHERE a.id = old.account_id
    AND a.user_id = old.user_id
    AND a.deleted_at IS NULL
  RETURNING a.id
)
UPDATE transactions t
SET deleted_at = NOW(),
    updated_at = NOW()
FROM old
JOIN adjusted ON adjusted.id = old.account_id
WHERE t.id = old.id
  AND t.user_id = old.user_id
RETURNING t.id;
```

**[READ] Category-wise spending for a cycle:**
```sql
SELECT
  c.id, c.name, c.icon, c.color,
  SUM(t.amount) AS total_spent,
  ROUND(SUM(t.amount) * 100.0 / NULLIF(SUM(SUM(t.amount)) OVER (), 0), 2) AS percent_of_total
FROM transactions t
JOIN categories c
  ON c.id = t.category_id AND c.user_id = t.user_id AND c.deleted_at IS NULL
WHERE t.cycle_id = $1
  AND t.user_id = $2
  AND t.type = 'expense'
  AND t.deleted_at IS NULL
GROUP BY c.id, c.name, c.icon, c.color
ORDER BY total_spent DESC;
```

---

### 3.7 Financial Goal Queries

---

**[READ] List goals with progress:**
```sql
SELECT
  g.id, g.name, g.target, g.current_amount, g.target_date, g.status,
  ROUND(g.current_amount * 100.0 / NULLIF(g.target, 0), 2) AS progress_percent,
  CASE
    WHEN g.target_date IS NOT NULL THEN
      GREATEST(0, CEIL((g.target - g.current_amount)::float
        / NULLIF(EXTRACT(MONTH FROM AGE(g.target_date, CURRENT_DATE)), 0)))::bigint
    ELSE NULL
  END AS monthly_needed
FROM financial_goals g
WHERE g.user_id = $1
  AND g.deleted_at IS NULL
  AND ($2::text IS NULL OR g.status = $2)
ORDER BY g.target_date ASC NULLS LAST;
```

**[WRITE] Create goal:**
```sql
INSERT INTO financial_goals (user_id, name, target, target_date, current_amount, status, created_at, updated_at)
VALUES ($1, $2, $3, $4, 0, 'active', NOW(), NOW())
RETURNING *;
```

**[WRITE] Add contribution and update goal balance (DB transaction):**
```sql
-- Insert contribution
INSERT INTO goal_contributions (goal_id, user_id, amount, type, note, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
RETURNING id;

-- Update goal balance
UPDATE financial_goals
SET current_amount = current_amount + CASE WHEN $4 = 'deposit' THEN $3 ELSE -$3 END,
    status = CASE
      WHEN current_amount + CASE WHEN $4 = 'deposit' THEN $3 ELSE -$3 END >= target THEN 'completed'
      ELSE status
    END,
    updated_at = NOW()
WHERE id = $1 AND user_id = $2;
```

**[READ] Goal contribution history:**
```sql
SELECT id, amount, type, note, created_at
FROM goal_contributions
WHERE goal_id = $1 AND user_id = $2
  AND deleted_at IS NULL
ORDER BY created_at DESC
LIMIT $3 OFFSET $4;
```

**[WRITE] Reverse a contribution (requires application-level idempotency):**
```sql
-- Insert reversal entry (preserve audit trail)
INSERT INTO goal_contributions (goal_id, user_id, amount, type, note, created_at, updated_at)
SELECT goal_id, user_id, amount,
  CASE WHEN type = 'deposit' THEN 'withdrawal' ELSE 'deposit' END,
  'Reversal of contribution #' || $1::text,
  NOW(), NOW()
FROM goal_contributions
WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL;

-- Update goal balance accordingly
UPDATE financial_goals
SET current_amount = current_amount + (
  SELECT CASE WHEN type = 'deposit' THEN -amount ELSE amount END
  FROM goal_contributions WHERE id = $1 AND deleted_at IS NULL
), updated_at = NOW()
WHERE id = (
  SELECT goal_id FROM goal_contributions
  WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
) AND user_id = $2;
```

The current `GoalContribution` model has no field linking a reversal to its original contribution, so the database cannot prevent repeated reversals by itself.

---

### 3.8 Dashboard & Analytics Queries

---

**[READ] Main dashboard stats for active cycle:**
```sql
SELECT
  sc.id AS cycle_id,
  sc.name,
  sc.start_date,
  sc.end_date,
  sc.salary_amount,
  sc.carry_forward,
  sc.salary_amount + sc.carry_forward
    + COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense,
  sc.salary_amount + sc.carry_forward
    + COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0)
    - COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS remaining_budget
FROM salary_cycles sc
LEFT JOIN transactions t
  ON t.cycle_id = sc.id
  AND t.user_id = sc.user_id
  AND t.deleted_at IS NULL
WHERE sc.user_id = $1 AND sc.status = 'active' AND sc.deleted_at IS NULL
GROUP BY sc.id;
```

**[READ] Average daily expense for active cycle:**
```sql
SELECT
  ROUND(SUM(t.amount)::numeric
    / NULLIF(CURRENT_DATE - sc.start_date, 0), 0) AS avg_daily_expense
FROM transactions t
JOIN salary_cycles sc ON sc.id = t.cycle_id AND sc.user_id = t.user_id
WHERE t.user_id = $1
  AND sc.status = 'active'
  AND sc.deleted_at IS NULL
  AND t.type = 'expense'
  AND t.deleted_at IS NULL
GROUP BY sc.start_date;
```

**[READ] Projected end-of-cycle balance:**
```sql
-- App computes: remaining_days * avg_daily_expense = projected_spend
-- projected_balance = remaining_budget - projected_spend
-- This query feeds the numbers:
SELECT
  sc.salary_amount + sc.carry_forward
    + COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0)
    - COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS remaining_budget,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0)
    / NULLIF(CURRENT_DATE - sc.start_date, 0) AS avg_daily_expense,
  COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0)
    + sc.salary_amount + sc.carry_forward AS total_income,
  sc.end_date - CURRENT_DATE AS remaining_days
FROM salary_cycles sc
LEFT JOIN transactions t
  ON t.cycle_id = sc.id
  AND t.user_id = sc.user_id
  AND t.deleted_at IS NULL
WHERE sc.user_id = $1
  AND sc.status = 'active'
  AND sc.deleted_at IS NULL
GROUP BY sc.id;
```

**[READ] Daily spending trend:**
```sql
SELECT
  t.date::date AS day,
  SUM(t.amount) AS daily_total
FROM transactions t
WHERE t.cycle_id = $1
  AND t.user_id = $2
  AND t.type = 'expense'
  AND t.deleted_at IS NULL
GROUP BY t.date::date
ORDER BY day ASC;
```

**[READ] Weekly spending trend:**
```sql
SELECT
  DATE_TRUNC('week', t.date) AS week_start,
  SUM(t.amount) AS weekly_total
FROM transactions t
WHERE t.cycle_id = $1
  AND t.user_id = $2
  AND t.type = 'expense'
  AND t.deleted_at IS NULL
GROUP BY week_start
ORDER BY week_start ASC;
```

**[READ] Income vs expense across last N cycles:**
```sql
SELECT
  sc.id,
  sc.name,
  sc.salary_amount + sc.carry_forward
    + COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS total_income,
  COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense,
  sc.salary_amount + sc.carry_forward
    + COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0)
  - COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS net_savings
FROM salary_cycles sc
LEFT JOIN transactions t
  ON t.cycle_id = sc.id
  AND t.user_id = sc.user_id
  AND t.deleted_at IS NULL
WHERE sc.user_id = $1
  AND sc.status IN ('active', 'closed')
  AND sc.deleted_at IS NULL
GROUP BY sc.id, sc.start_date
ORDER BY sc.start_date DESC
LIMIT $2;
```

**[READ] Category breakdown with budget vs actual:**
```sql
SELECT
  c.id,
  c.name,
  c.icon,
  c.color,
  COALESCE(ba.allocated, 0)                 AS allocated,
  COALESCE(SUM(t.amount), 0)                AS actual_spent,
  COALESCE(ba.allocated, 0)
    - COALESCE(SUM(t.amount), 0)            AS variance,
  COALESCE(SUM(t.amount), 0)
    > COALESCE(ba.allocated, 0)             AS over_budget,
  ROUND(COALESCE(SUM(t.amount), 0) * 100.0
    / NULLIF(total.grand_total, 0), 2)      AS percent_of_expense
FROM categories c
LEFT JOIN budget_allocations ba
  ON ba.category_id = c.id AND ba.cycle_id = $1
  AND ba.user_id = $2 AND ba.deleted_at IS NULL
LEFT JOIN transactions t
  ON t.category_id = c.id AND t.cycle_id = $1 AND t.user_id = $2
  AND t.type = 'expense' AND t.deleted_at IS NULL
CROSS JOIN (
  SELECT COALESCE(SUM(amount), 0) AS grand_total
  FROM transactions
  WHERE cycle_id = $1 AND user_id = $2
    AND type = 'expense' AND deleted_at IS NULL
) total
WHERE c.user_id = $2
  AND c.deleted_at IS NULL
  AND c.type = 'expense'
GROUP BY c.id, c.name, c.icon, c.color, ba.allocated, total.grand_total
ORDER BY actual_spent DESC;
```

**[READ] Net worth (all accounts):**
```sql
SELECT
  SUM(balance) AS net_worth,
  SUM(CASE WHEN type IN ('bank', 'savings') THEN balance ELSE 0 END) AS bank_balance,
  SUM(CASE WHEN type = 'cash' THEN balance ELSE 0 END) AS cash_balance,
  SUM(CASE WHEN type = 'credit_card' THEN balance ELSE 0 END) AS credit_balance
FROM accounts
WHERE user_id = $1 AND deleted_at IS NULL;
```

**[READ] Highest spending category in a cycle:**
```sql
SELECT c.name, SUM(t.amount) AS total
FROM transactions t
JOIN categories c
  ON c.id = t.category_id AND c.user_id = t.user_id AND c.deleted_at IS NULL
WHERE t.cycle_id = $1 AND t.user_id = $2
  AND t.type = 'expense' AND t.deleted_at IS NULL
GROUP BY c.name
ORDER BY total DESC
LIMIT 1;
```

---

## 4. Business Logic Notes

### Carry-Forward Rules

| Scenario | Carry-Forward |
|---|---|
| Closing balance ₹8,000 | `+8,000` added to next cycle income |
| Closing balance `-₹2,000` | `-2,000` deducted from next cycle income |
| Auto carry-forward OFF | Closing balance shown but NOT added to next cycle |

### Transfer Must Never Affect P&L

A `transfer` type transaction should be excluded from all income/expense aggregations:

**[SQL FRAGMENT - not a complete query]:**
```sql
-- Always exclude transfers from income/expense totals:
WHERE type IN ('income', 'expense')   -- NOT 'transfer'
```

### Budget Available Formula

```
Available = Allocated - Actual Spent
```

```text
-- Actual Spent = SUM of expense transactions for that category in that cycle
-- Allocated = budget_allocations.allocated
-- Never store "spent" as a column — always derive it from transactions
-- Extra Added requires a separate field or allocation adjustment record; it is not modeled yet.
```

### Cycle Progress Derivation (Do Not Store in DB)

```go
// In Go service layer:
today := time.Now().In(userTimezone)
cycleStart := cycle.StartDate
cycleEnd := cycle.EndDate

totalDays := int(cycleEnd.Sub(cycleStart).Hours()/24) + 1
elapsedDays := int(today.Sub(cycleStart).Hours()/24) + 1
remainingDays := totalDays - elapsedDays
progressPercent := float64(elapsedDays) / float64(totalDays) * 100
```

### Password & Token Storage

| Field | Storage |
|---|---|
| `users.password` | `bcrypt` or `argon2id` hash |
| `user_sessions.refresh_token_hash` | `SHA-256` of raw refresh token |
| `password_resets.token_hash` | `SHA-256` of raw token |

### Index Recommendations

**[DDL WRITE] Index recommendations (not present in the current GORM models; apply through a reviewed schema migration):**

```sql
-- Core query patterns
CREATE INDEX idx_transactions_user_cycle ON transactions (user_id, cycle_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_transactions_user_date  ON transactions (user_id, date)     WHERE deleted_at IS NULL;
CREATE INDEX idx_budget_alloc_cycle      ON budget_allocations (cycle_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_goals_user_status       ON financial_goals (user_id, status) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_live_budget_allocation_cycle_category
  ON budget_allocations (cycle_id, category_id)
  WHERE deleted_at IS NULL;

-- Partial unique: one active cycle per user
CREATE UNIQUE INDEX idx_one_active_cycle_per_user
  ON salary_cycles (user_id)
  WHERE status = 'active' AND deleted_at IS NULL;
```

---

*Last updated: 2026-12-05 · Stack: Go · GORM · PostgreSQL · Proposed money convention: paise (int64)*