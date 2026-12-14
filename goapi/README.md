# Go API

A learning Go API built with Chi, GORM, and PostgreSQL. It exposes health, session-based authentication, profile, and salary-cycle routes. The request lifecycle and layer responsibilities are documented in [API_LIFECYCLE.md](./API_LIFECYCLE.md).

## Requirements

- Go version compatible with the directive in `go.mod`
- PostgreSQL
- A module-root `.env` file with `APP_NAME`, `PORT`, `DB_URL`, and a strong `JWT_SECRET` (at least 32 bytes)
- `CORS_ALLOWED_ORIGINS` with the exact frontend origin(s) when using a separate browser frontend

Auth configuration defaults:

```dotenv
ACCESS_TOKEN_EXPIRY=15m
REFRESH_TOKEN_EXPIRY=168h
COOKIE_SECURE=true
COOKIE_SAME_SITE=Lax
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

Generate a random `JWT_SECRET` with at least 32 bytes and set it locally; never commit it. The server exits if the secret is missing or too short. For local HTTP-only Postman/browser testing, use `COOKIE_SECURE=false` only in the local environment and include an `Origin` header matching an entry in `CORS_ALLOWED_ORIGINS`.
For the Vite frontend running at `http://localhost:5173`, use that exact value for `CORS_ALLOWED_ORIGINS` and set `COOKIE_SECURE=false` for local HTTP development. Replace the origin with the deployed frontend's exact origin outside local development.

## Start the API

The entry point loads `.env` using a path relative to the working directory. Run from `cmd\api`:

```powershell
Set-Location .\cmd\api
go run .
```

The server validates auth configuration, connects to PostgreSQL, runs `AutoMigrate` for the models including `UserSession`, then listens on port `8080`. `PORT` is printed but the listener is currently hard-coded to `:8080`.

## Available endpoints

```text
GET  /
GET  /health
POST /auth/register
POST /auth/login
POST /auth/refresh
POST /auth/logout
GET  /auth/me          (legacy profile alias; Bearer access token)
GET  /users/me         (Bearer access token)
PUT  /users/me/password (Bearer access token)
GET  /cycles           (Bearer access token; optional status, page, per_page)
POST /cycles           (Bearer access token; salary_amount in paise)
GET  /cycles/active    (Bearer access token; progress and live totals)
GET  /cycles/{id}      (Bearer access token; cycle totals and summary)
PUT  /cycles/{id}      (Bearer access token; update an active or draft cycle)
POST /cycles/{id}/close (Bearer access token; close and optionally start the next cycle)
GET  /accounts         (Bearer access token; balances and account summary)
POST /accounts         (Bearer access token; opening_balance in paise)
GET  /accounts/{id}    (Bearer access token; account details)
GET  /accounts/{id}/transactions (Bearer access token; page, per_page)
POST /accounts/transfer (Bearer access token; atomic paired ledger entries)
GET  /transactions      (Bearer access token; optional filters and pagination)
POST /transactions      (Bearer access token; income/expense, atomically updates account balance)
GET  /transactions/{id} (Bearer access token; transaction details)
GET  /categories        (Bearer access token; optional type and subcategories)
POST /categories        (Bearer access token; create a custom category)
GET  /settings          (Bearer access token; load user preferences)
```

Cycle creation requires `account_id`; the salary is deposited into that account as a marked income transaction. Auto-starting the next cycle requires `next_account_id`. All monetary values use integer paise. Closing supports a `carry_forward` boolean (default `true`) and an optional `auto_start_next` cycle payload. Closed cycles are read-only; there is no reopen endpoint.

Access tokens last 15 minutes by default. Refresh tokens last 7 days by default, are stored as hashes in PostgreSQL, and are sent only as an HttpOnly cookie. Refresh and logout require an allowed `Origin`; use `COOKIE_SECURE=false` only for local HTTP development. Optional `ACCESS_TOKEN_EXPIRY` and `REFRESH_TOKEN_EXPIRY` values use Go duration syntax (`15m`, `168h`). Never commit `JWT_SECRET`.

The backend configures credentialed CORS from `CORS_ALLOWED_ORIGINS`; wildcard origins are rejected. In Postman, include an `Origin` header matching that allowlist when calling `/auth/refresh` or `/auth/logout`. The frontend automatically attempts one refresh and request retry after an access-token `401`. Email verification is not implemented. Salary cycle creation allows only one active cycle per user. See the [API lifecycle documentation](./API_LIFECYCLE.md).

## Tests

From the module root:

```powershell
go test ./...
```

Model schema and response-helper tests do not require a running PostgreSQL server.
