# GoAPI Data Model Analysis

This document describes the eleven GORM models currently passed to `AutoMigrate` by the Go API. The application uses PostgreSQL through GORM; the schema below reflects the Go model definitions rather than the separate, broader product design documents.

## Database Configuration

| Service or module | Database | Profile | Driver | Connection source | Migration |
|---|---|---|---|---|---|
| Go API | PostgreSQL | No profiles defined | GORM PostgreSQL driver | DSN loaded from the project `.env` file at startup | GORM `AutoMigrate` in `cmd/api/main.go`; no versioned migration tool is configured |

The API uses the default GORM naming strategy, so model names map to plural snake-case table names. Each model embeds `gorm.Model`, which contributes `id`, `created_at`, `updated_at`, and nullable `deleted_at` columns. GORM uses `deleted_at` for soft deletion.

## Data Ownership per Service

| Service | Tables owned | ORM | Caching | Notes |
|---|---|---|---|---|
| Go API | `users`, `user_sessions`, `salary_cycles`, `accounts`, `categories`, `transactions`, `budget_allocations`, `financial_goals`, `goal_contributions`, `user_settings`, `cycle_summaries` | GORM | None found | All models are in the same Go module and use the same PostgreSQL connection. |

## Entity Model

### Tables and model fields

Types below are Go field types. `gorm.Model` fields are listed once above and apply to every table.

#### `users` - `User` ([user.go](../goapi/internal/models/user.go))

| Field | Type | Database behavior |
|---|---|---|
| `Name` | `string` | `varchar(100)`, not null |
| `Email` | `string` | `varchar(255)`, not null, unique index |
| `Password` | `string` | Not null; model does not enforce hashing or encryption |
| `SalaryCycles` | `[]SalaryCycle` | Has-many association using `SalaryCycle.UserID` |
| `Accounts` | `[]Account` | Has-many association using `Account.UserID` |
| `Categories` | `[]Category` | Has-many association using `Category.UserID` |
| `Transactions` | `[]Transaction` | Has-many association using `Transaction.UserID` |
| `Goals` | `[]FinancialGoal` | Has-many association using `FinancialGoal.UserID` |
| `Settings` | `UserSetting` | Has-one association using `UserSetting.UserID` |

#### `salary_cycles` - `SalaryCycle` ([salary_cycle.go](../goapi/internal/models/salary_cycle.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | Not null, indexed |
| `AccountID` | `*uint` | Nullable, indexed; account receiving the salary deposit |
| `Name` | `string` | `varchar(100)` |
| `StartDate` | `time.Time` | `date`, not null |
| `EndDate` | `time.Time` | `date`, not null |
| `SalaryAmount` | `int64` | Not null |
| `CarryForward` | `int64` | Default `0` |
| `Status` | `string` | `varchar(20)`, default `active`, not null, indexed |
| `ClosedAt` | `*time.Time` | Nullable timestamp |
| `Account` | `Account` | Belongs to the salary deposit account through `AccountID` |
| `Allocations` | `[]BudgetAllocation` | Has-many using `BudgetAllocation.CycleID` |
| `Transactions` | `[]Transaction` | Has-many using `Transaction.CycleID` |
| `Summary` | `*CycleSummary` | Has-one using `CycleSummary.CycleID` |

#### `accounts` - `Account` ([account.go](../goapi/internal/models/account.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | Not null, indexed |
| `Name` | `string` | `varchar(100)`, not null |
| `Type` | `string` | `varchar(30)`, not null |
| `Balance` | `int64` | Not null, default `0` |
| `Currency` | `string` | `varchar(3)`, default `INR` |
| `Transactions` | `[]Transaction` | Has-many using `Transaction.AccountID` |

#### `categories` - `Category` ([category.go](../goapi/internal/models/category.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | Not null, indexed |
| `Name` | `string` | `varchar(100)`, not null |
| `Type` | `string` | `varchar(20)`, not null, indexed |
| `ParentID` | `*uint` | Nullable; no self-referential association is declared |
| `Icon` | `string` | `varchar(100)` |
| `Color` | `string` | `varchar(20)` |
| `IsDefault` | `bool` | Default `false` |
| `Allocations` | `[]BudgetAllocation` | Has-many using `BudgetAllocation.CategoryID` |
| `Transactions` | `[]Transaction` | Has-many using nullable `Transaction.CategoryID` |

#### `transactions` - `Transaction` ([transaction.go](../goapi/internal/models/transaction.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | Not null, indexed |
| `CycleID` | `*uint` | Nullable, indexed; opening-balance and account-transfer transactions are not cycle-bound |
| `AccountID` | `uint` | Not null, indexed |
| `CategoryID` | `*uint` | Nullable |
| `Type` | `string` | `varchar(20)`, not null, indexed |
| `Amount` | `int64` | Not null |
| `Note` | `string` | `varchar(500)` |
| `Date` | `time.Time` | Not null, indexed |
| `TransferID` | `*string` | Nullable, `varchar(36)`, indexed |
| `TransferDirection` | `string` | `varchar(3)`; `out` or `in` for paired account transfers |
| `IsCycleSalary` | `bool` | Not null, default `false`; marks salary deposits so cycle totals do not double-count them |
| `Cycle` | `SalaryCycle` | Belongs to cycle through `CycleID` |
| `Account` | `Account` | Belongs to account through `AccountID` |
| `Category` | `Category` | Belongs to optional category through `CategoryID` |

#### `budget_allocations` - `BudgetAllocation` ([budget.go](../goapi/internal/models/budget.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | No explicit nullability or index tag |
| `CycleID` | `uint` | Not null, indexed |
| `CategoryID` | `uint` | Not null |
| `Allocated` | `int64` | No explicit nullability or default tag |
| `Cycle` | `SalaryCycle` | Belongs to cycle through `CycleID` |
| `Category` | `Category` | Belongs to category through `CategoryID` |

#### `financial_goals` - `FinancialGoal` ([goal.go](../goapi/internal/models/goal.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | Not null, indexed |
| `Name` | `string` | `varchar(150)`, not null |
| `Target` | `int64` | Not null |
| `CurrentAmount` | `int64` | Default `0` |
| `TargetDate` | `*time.Time` | Nullable |
| `Status` | `string` | `varchar(20)`, default `active` |
| `Contributions` | `[]GoalContribution` | Has-many using `GoalContribution.GoalID` |

#### `goal_contributions` - `GoalContribution` ([goal.go](../goapi/internal/models/goal.go))

| Field | Type | Database behavior |
|---|---|---|
| `GoalID` | `uint` | Not null, indexed |
| `UserID` | `uint` | Not null, indexed |
| `Amount` | `int64` | Not null |
| `Type` | `string` | `varchar(20)`, not null |
| `Note` | `string` | `varchar(255)` |
| `Goal` | `FinancialGoal` | Belongs to goal through the conventional `GoalID` field |

#### `user_settings` - `UserSetting` ([settings.go](../goapi/internal/models/settings.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | Not null, unique index |
| `Currency` | `string` | `varchar(3)`, default `INR` |
| `Timezone` | `string` | `varchar(50)`, default `Asia/Kolkata` |
| `Settings` | `[]byte` | PostgreSQL `jsonb` |

#### `cycle_summaries` - `CycleSummary` ([cycle_summary.go](../goapi/internal/models/cycle_summary.go))

| Field | Type | Database behavior |
|---|---|---|
| `UserID` | `uint` | Not null, indexed |
| `CycleID` | `uint` | Not null, unique index; identifies the associated cycle |
| `TotalIncome` | `int64` | Not null |
| `TotalExpense` | `int64` | Not null |
| `TotalSavings` | `int64` | Not null |
| `ClosingBalance` | `int64` | Not null |
| `CarryForward` | `int64` | Not null |
| `Cycle` | `SalaryCycle` | Belongs to cycle through `CycleID` |

### Relationships

The `User` model declares reverse associations for cycles, accounts, categories, transactions, goals, and settings. `SalaryCycle.Summary` explicitly maps to `CycleSummary.CycleID`; `FinancialGoal.Contributions` explicitly maps to `GoalContribution.GoalID`.

<!-- mermaid-checked: every attribute is `<type> <name> [<key>] ["<description>"]` with at most one of PK/FK/UK, no \n in descriptions, no {} in descriptions, every relationship label is double-quoted -->
```mermaid
erDiagram
    User ||--o{ SalaryCycle : "owns"
    User ||--o{ Account : "owns"
    Account ||--o{ SalaryCycle : "funds"
    User ||--o{ Category : "owns"
    User ||--o{ Transaction : "records"
    User ||--o{ FinancialGoal : "sets"
    User ||--o| UserSetting : "configures"
    SalaryCycle ||--o{ BudgetAllocation : "contains"
    Category ||--o{ BudgetAllocation : "receives"
    SalaryCycle ||--o{ Transaction : "groups"
    Account ||--o{ Transaction : "records"
    Category |o--o{ Transaction : "classifies"
    FinancialGoal ||--o{ GoalContribution : "tracks"
    SalaryCycle ||--o| CycleSummary : "summarizes"
    User {
        int ID PK
        string Name
        string Email UK
        string Password
    }
    SalaryCycle {
        int ID PK
        int UserID FK
        date StartDate
        date EndDate
        int SalaryAmount
        string Status
    }
    Account {
        int ID PK
        int UserID FK
        string Name
        string Type
        int Balance
        string Currency
    }
    Category {
        int ID PK
        int UserID FK
        string Name
        string Type
        int ParentID
    }
    Transaction {
        int ID PK
        int UserID FK
        int CycleID FK
        int AccountID FK
        int CategoryID FK
        int Amount
        date Date
    }
    BudgetAllocation {
        int ID PK
        int UserID
        int CycleID FK
        int CategoryID FK
        int Allocated
    }
    FinancialGoal {
        int ID PK
        int UserID FK
        string Name
        int Target
        int CurrentAmount
        string Status
    }
    GoalContribution {
        int ID PK
        int GoalID FK
        int UserID
        int Amount
        string Type
    }
    UserSetting {
        int ID PK
        int UserID FK
        string Currency
        string Timezone
        bytes Settings
    }
    CycleSummary {
        int ID PK
        int UserID
        int CycleID FK
        int TotalIncome
        int TotalExpense
        int ClosingBalance
    }
```

In the diagram, `FK` denotes a relationship represented by a GORM association. A scalar `UserID` field alone does not declare an association; for example, `BudgetAllocation.UserID` and `CycleSummary.UserID` are not shown as user relationships because those models do not declare a corresponding `User` association.

### Model observations

- Every monetary amount is represented as `int64`. The model definitions do not specify a decimal scale or whether values are major or minor currency units; callers must use a consistent convention.
- `UserSetting.Settings` is explicitly PostgreSQL `jsonb`. Other fields do not declare database-level enum or check constraints for values such as status, category type, or contribution type.
- `Category.ParentID` is a nullable identifier, but the model does not declare a self-referential `Parent`/`Children` relationship.
- `CycleSummary.CycleID` has a unique index and is non-null, supporting at most one summary per cycle. The summary association uses this field.
- `BudgetAllocation.UserID` and `Allocated` lack explicit `not null` tags, unlike several neighboring model fields.
- The code uses `AutoMigrate` for all ten models at startup. No explicit transaction wrapper or separate versioned schema migration is present.

## Key Repository Methods

| Service | Repository | Notable methods | Purpose |
|---|---|---|---|
| Go API | `UserRepository` ([user_repo.go](../goapi/internal/repository/user_repo.go)) | `Create(*models.User) (*models.User, error)` | Inserts a user. |
| Go API | `UserRepository` | `FindAll() ([]models.User, error)` | Loads all users. |
| Go API | `UserRepository` | `FindByID(uint) (*models.User, error)` | Loads one user by primary key. |
| Go API | `UserRepository` | `FindByEmail(string) (*models.User, error)` | Looks up a user by email. |

No repositories for the other nine model types were found.

## Caching Strategy

No in-process or distributed cache provider, cache annotations, TTL settings, or cache invalidation strategy were found. Repository methods use GORM directly.

## Data Ownership Boundaries

All ten tables are owned by one Go API module and share one configured PostgreSQL connection. No separate service databases or cross-service database access patterns were found. The only repository implementation currently present is for users; the other model associations exist in GORM models but do not yet have dedicated repositories.

### Data Classification & Sensitivity

| Entity | Sensitive fields | Classification | Controls evidenced in this code |
|---|---|---|---|
| `User` | `Name`, `Email` | PII | No field-level encryption or masking is defined in the model. |
| `User` | `Password` | Credential data | The handler uses bcrypt, but hashes the zero-value password before decoding the request, prints that hash, and returns the user model. Hashing and response handling therefore need correction before this field can be considered safely handled. |
| `Account`, `Transaction`, `BudgetAllocation`, `SalaryCycle`, `CycleSummary` | Balances, amounts, dates, notes, cycle details | Sensitive personal financial data | No field-level encryption or masking is defined in the models. |
| `Category`, `FinancialGoal`, `GoalContribution`, `UserSetting` | Goal details, contribution notes, preferences | Potentially sensitive personal data | No field-level encryption or masking is defined in the models. |

No payment-card number, security code, or health-record fields were found in the model definitions. Database encryption-at-rest and access-control configuration are not established by these model files and should be verified in the database environment.
