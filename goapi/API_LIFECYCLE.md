# API Request Lifecycle

This document describes the current Go/Chi server and how to add another API without putting business logic in `main.go`. The application has health, session-based authentication, profile, password-change, and salary-cycle endpoints. Registration and user profile/password operations are handled by `UserHandler`; salary-cycle operations are handled by `CycleHandler`; login, refresh, and logout are handled by `AuthHandler`. Email verification is not implemented or required.

## Current project structure

```text
goapi/
├── API_LIFECYCLE.md
├── cmd/
│   └── api/
│       └── main.go                 # Loads config, connects/migrates DB, wires Chi, starts :8080
├── internal/
│   ├── handlers/
│   │   ├── auth_handler.go         # Login, refresh, and logout
│   │   ├── cycle_handler.go        # Salary-cycle listing, details, updates, and closing
│   │   └── user_handler.go         # Registration, profile, and password change
│   ├── middleware/                 # JWT/session auth and credentialed CORS
│   ├── models/                     # GORM models, including UserSession
│   ├── repository/
│   │   ├── cycle_repo.go           # User-scoped salary-cycle reads and transactional writes
│   │   ├── session_repo.go         # Refresh-session persistence and rotation
│   │   └── user_repo.go            # User lookup and registration persistence
│   ├── routes/
│   │   └── user_routes.go          # Maps auth, user, and cycle routes to handlers
│   └── services/                   # Not present; add when business logic warrants it
├── pkg/
│   └── utils/
│       ├── response.go             # Shared JSON response helpers
│       └── response_test.go        # Response helper tests
├── go.mod
└── go.sum
```

The current GORM models are described in [data-model-analysis.md](../docs/data-model-analysis.md). `main.go` currently auto-migrates `User`, `UserSession`, `SalaryCycle`, `Account`, `Category`, `Transaction`, `BudgetAllocation`, `FinancialGoal`, `GoalContribution`, `UserSetting`, and `CycleSummary`.

## Startup and migrations

1. Start the process with `cmd\api` as the working directory. `main.go` loads `../../.env`, which resolves to the `.env` file at the `goapi` module root from this working directory.
2. The process reads `APP_NAME`, `PORT`, and `DB_URL`. `DB_URL` is passed to GORM's PostgreSQL driver. `PORT` is logged, but the current listener still binds to `:8080`.
3. If loading `.env` or opening the database fails, the process exits.
4. `config.LoadAuthConfig()` validates the JWT signing secret and auth/cookie/CORS settings. A missing or shorter-than-32-byte `JWT_SECRET` stops startup.
5. `db.AutoMigrate(...)` runs for all eleven model types, including `UserSession`, before routes are registered. If migration fails, the process exits and the HTTP server does not start.
6. After successful migration, `main.go` creates the Chi router, registers credentialed CORS and auth routes, and starts the HTTP listener.

`AutoMigrate` is the current development-time schema mechanism. It is not a versioned migration history and does not provide a rollback plan. Review the model changes and database effects before using it against important data; use a versioned migration workflow when schema changes need controlled deployment.

## Current request lifecycle

### Health endpoint

`GET /health` is registered inline in `cmd/api/main.go`. Chi matches the route, the inline handler writes `{"status":"ok"}`, and `net/http` returns it to the caller. This endpoint does not call a handler package, service, repository, or database, although the database connection and migrations must already succeed for the server to start.

### Authentication routes

Authentication routes are registered in `internal/routes/user_routes.go`:

| Method and path | Route registration | Handler |
|---|---|---|
| `POST /auth/register` | `internal/routes/user_routes.go` | `UserHandler.Register` |
| `POST /auth/login` | `internal/routes/user_routes.go` | `AuthHandler.Login` |
| `POST /auth/refresh` | `internal/routes/user_routes.go` | `AuthHandler.Refresh` |
| `POST /auth/logout` | `internal/routes/user_routes.go` | `AuthHandler.Logout` |
| `GET /auth/me` | `internal/routes/user_routes.go` | `UserHandler.Me` (legacy alias, JWT/session middleware) |
| `GET /users/me` | `internal/routes/user_routes.go` | `UserHandler.Me` (JWT/session middleware) |
| `PUT /users/me/password` | `internal/routes/user_routes.go` | `UserHandler.ChangePassword` (JWT/session middleware) |
| `GET /cycles` | `internal/routes/user_routes.go` | `CycleHandler.List` (JWT/session middleware) |
| `POST /cycles` | `internal/routes/user_routes.go` | `CycleHandler.Create` (JWT/session middleware) |
| `GET /cycles/active` | `internal/routes/user_routes.go` | `CycleHandler.GetActive` (JWT/session middleware) |
| `GET /cycles/{id}` | `internal/routes/user_routes.go` | `CycleHandler.Get` (JWT/session middleware) |
| `PUT /cycles/{id}` | `internal/routes/user_routes.go` | `CycleHandler.Update` (JWT/session middleware) |
| `POST /cycles/{id}/close` | `internal/routes/user_routes.go` | `CycleHandler.Close` (JWT/session middleware) |
| `GET /accounts` | `internal/routes/user_routes.go` | `AccountHandler.List` (JWT/session middleware) |
| `POST /accounts` | `internal/routes/user_routes.go` | `AccountHandler.Create` (JWT/session middleware) |
| `GET /accounts/{id}` | `internal/routes/user_routes.go` | `AccountHandler.Get` (JWT/session middleware) |
| `GET /accounts/{id}/transactions` | `internal/routes/user_routes.go` | `AccountHandler.Transactions` (JWT/session middleware) |
| `POST /accounts/transfer` | `internal/routes/user_routes.go` | `AccountHandler.Transfer` (JWT/session middleware) |
| `GET /transactions` | `internal/routes/user_routes.go` | `TransactionHandler.List` (JWT/session middleware) |
| `POST /transactions` | `internal/routes/user_routes.go` | `TransactionHandler.Create` (JWT/session middleware) |
| `GET /transactions/{id}` | `internal/routes/user_routes.go` | `TransactionHandler.Get` (JWT/session middleware) |
| `GET /categories` | `internal/routes/user_routes.go` | `CategoryHandler.List` (JWT/session middleware) |
| `POST /categories` | `internal/routes/user_routes.go` | `CategoryHandler.Create` (JWT/session middleware) |
| `GET /settings` | `internal/routes/user_routes.go` | `SettingsHandler.Get` (JWT/session middleware) |

Registration decodes and validates the name, email, and password in the handler, hashes the password with bcrypt, and asks `UserRepository` to persist the user through GORM. A duplicate email returns `409 Conflict`; other persistence failures return `500` without exposing database details. The response includes the generated ID, name, email, and creation time, but never the password hash. No model/schema change is needed: GORM/PostgreSQL generates the ID and timestamps, unlike the explicit seed ID and sequence update in `internal/db/db.sql`.

Login verifies the existing bcrypt password hash, creates a `user_sessions` row containing only the SHA-256 hash of a random refresh token, and returns a short-lived access JWT. The raw refresh token is delivered in an HttpOnly cookie. Refresh rotates the stored hash inside a transaction, and middleware checks both JWT claims and that the referenced session remains active. Logout revokes the session and expires the cookie. Cookie refresh/logout require an `Origin` in the exact CORS allowlist.

The authenticated profile endpoint returns the current user's ID, name, email, and timestamps; it does not expose a password hash or email-verification state. Password changes require the current password, verify it with bcrypt, hash the new password, and persist the hash. Email verification and email-based account workflows are out of scope.

Salary-cycle handlers validate request input and obtain the authenticated user ID from the auth middleware; the repository scopes cycle reads and writes to that user. Cycle creation and closing take a PostgreSQL transaction-scoped advisory lock per user before changing active-cycle state, preventing concurrent requests from creating multiple active cycles through these API operations. Closing writes a `CycleSummary` and can optionally create the next active cycle in the same transaction. The request's `carry_forward` option controls whether the signed closing balance is applied to that next cycle (default `true`). Salary amounts are integer paise. Listing supports `status`, `page`, and `per_page` (maximum 100) and returns pagination metadata.

Cycle creation now requires an account and credits its balance with a marked salary-income transaction in the same database transaction. Auto-starting a cycle at close requires a new account selection. Updating salary adjusts the linked salary transaction and account balance atomically. Account opening balances, account transfers, and cycle salary deposits all write to the account ledger; transfer entries are paired by a UUID and record incoming/outgoing direction.

Transaction listing is scoped to the authenticated user and supports cycle, account, category, type, date-range, and note-search filters with bounded pagination. Account and category associations are only returned when owned by that user. Category listing supports filtering by type and nesting direct children when `include_subcategories=true`.

Transaction creation is restricted to income and expense entries, verifies that the account, category, and optional cycle belong to the authenticated user, and updates the account balance with the new ledger row in one database transaction. A category's type must match the transaction type, and closed cycles reject new transactions.

Category creation validates the category type and, when supplied, requires a parent category owned by the same user with a matching type. Settings reads create a default user settings record on first access and preserve legacy notification setting names.

The UI also has transactions, categories, analysis, and settings pages based on the contracts in `docs/system_design.md`. Transaction list/detail, category list/create, and settings read routes are registered; other page operations still need their own backend implementation batch.

The registration request flow is:

```text
HTTP client
  -> net/http listener in cmd/api/main.go
  -> Chi router and POST /auth/register
  -> internal/handlers/user_handler.go (validation and password hashing)
  -> internal/repository/user_repo.go (user insert)
  -> GORM
  -> PostgreSQL
  <- repository result/error
  <- handler response
  <- HTTP client
```

There is no service layer. Registration input parsing, validation, password hashing, and HTTP response mapping stay in `UserHandler`; persistence stays in the repository. Auth token policy stays in `pkg/utils/token.go`; persistence and rotation stay in `SessionRepository`.

## Layer responsibilities

| Layer | Location | Responsibility |
|---|---|---|
| Composition and startup | `cmd/api/main.go` | Load configuration, connect to infrastructure, run the current migrations, construct dependencies, register routes, and start the server. Keep request-specific business logic out of this file. |
| Middleware | `internal/middleware/` | Validate Bearer JWTs and active sessions for protected routes; allow credentialed CORS only for configured exact origins. |
| Routes | `internal/routes/<feature>_routes.go` | Bind HTTP methods and paths to handler methods. Routes should not query the database or implement business rules. |
| Handlers | `internal/handlers/<feature>_handler.go` | Parse path/query/body input, perform transport-level validation, call a service or repository, and translate results/errors into HTTP responses. Handlers should not contain persistence queries. |
| Services | `internal/services/<feature>_service.go` | Own business rules and coordinate repositories for a use case. Return domain results/errors; do not write HTTP responses. The package does not exist yet, and a pass-through service is unnecessary for a trivial endpoint. |
| Repositories | `internal/repository/<feature>_repo.go` | Encapsulate database reads and writes for models. Return data and errors; do not decide HTTP status codes or write responses. |
| Models | `internal/models/<feature>.go` | Define persisted data and ORM relationships. Add or change models only when a feature needs schema changes. |
| Response helpers | `pkg/utils/response.go` | Write the existing JSON envelope: `status`, `msg`, and `data`. `WriteErrorResponse` uses `status: "error"` and an empty `data` array. The inline health endpoint currently uses a small raw JSON response instead. |

Chi middleware added with `r.Use(...)` wraps routes on that router. A request passes through middleware in registration order; response processing unwinds as middleware returns. Register shared middleware before routes, or use a Chi route group when middleware should apply only to selected routes.

## Responses and errors

- Middleware can reject a request early, for example when authentication is required, without calling the next layer.
- Routes select a handler; they do not convert database errors into HTTP errors.
- Handlers map malformed input to a client error (usually `400`), missing resources to `404`, and unexpected failures to `500`. Log internal details without returning raw database errors to clients.
- Services return business results and errors; they should not depend on `http.ResponseWriter`.
- Repositories return database results and errors; they should not write HTTP responses.
- A handler writes one response using `pkg/utils/response.go` or a response shape specifically defined for that endpoint.

### Authentication configuration

Set `JWT_SECRET` to a randomly generated value of at least 32 bytes. `ACCESS_TOKEN_EXPIRY` defaults to `15m`; `REFRESH_TOKEN_EXPIRY` defaults to `168h`. `CORS_ALLOWED_ORIGINS` is a comma-separated exact-origin allowlist, without paths or wildcards. `COOKIE_SECURE` defaults to `true`; set it to `false` only for local HTTP development. `COOKIE_SAME_SITE` defaults to `Lax`; `None` requires `COOKIE_SECURE=true`. Do not put real secrets in source control.

## Building a new API from scratch

For a persisted feature named `widget`, create or modify files in this order:

1. **Define persistence needs.** Add or update `internal/models/widget.go` only if the feature needs a new model. Plan the schema change and migration; do not assume changing a Go struct alone safely updates every database.
2. **Add repository methods.** Create `internal/repository/widget_repo.go` for the focused GORM operations. Return model data and errors to callers.
3. **Add a service when business rules require it.** Create `internal/services/widget_service.go` and the `internal/services/` directory if needed. Put calculations, decisions, and multi-repository coordination here. Skip this layer for a truly trivial pass-through.
4. **Add the handler.** Create `internal/handlers/widget_handler.go`. Decode and validate HTTP input, call the service (or repository for a trivial operation), map errors to HTTP status codes, and write the response.
5. **Add route registration.** Create `internal/routes/widget_routes.go` with a function that accepts the Chi router and handler dependency, then maps methods and paths to handler methods.
6. **Add middleware only when needed.** Put reusable cross-cutting behavior under `internal/middleware/` and register it in `cmd/api/main.go` before the routes it protects.
7. **Wire dependencies in `cmd/api/main.go`.** Construct repository, service, and handler dependencies, register the new routes, and keep the existing health and `/auth` routes. Update migration setup only when the feature requires a schema change.
8. **Test each boundary.** Add service tests for business rules, repository tests for database behavior, handler tests with `net/http/httptest`, and route tests for method/path wiring. Run `go test ./...` from the `goapi` module directory.

For an API without persistence, skip the model, repository, and database migration. For an API without business rules, skip the service. This keeps the current architecture understandable without adding layers that do no work.
