# Go API

A learning Go API built with Chi, GORM, and PostgreSQL. It exposes health, session-based authentication, profile, and salary-cycle routes. The request lifecycle and layer responsibilities are documented in [API_LIFECYCLE.md](./API_LIFECYCLE.md).

## Requirements

- Go version compatible with the directive in `go.mod`
- PostgreSQL
- `DB_URL` with a PostgreSQL connection string and `JWT_SECRET` with a randomly generated value of at least 32 bytes
- `CORS_ALLOWED_ORIGINS` with the exact frontend origin(s) when using a separate browser frontend

## Start the API

Run from the `goapi` directory. Set the required values in your shell or use [.env.example](./.env.example) to create a local `.env` if you have yet to configure one.

```powershell
go run ./cmd/api
```

You can also run `go run .` from `goapi/cmd/api`. Both working directories use the same precedence. Process environment variables take priority, followed by `goapi/.env` and then `goapi/cmd/api/.env`. Both files are optional.

`PORT` defaults to `8080` and `APP_NAME` defaults to `Go API`. Local startup defaults `AUTO_MIGRATE` to `true` to preserve existing development setups. Set it to `false` to skip migrations. For the local Vite frontend, use `CORS_ALLOWED_ORIGINS=http://localhost:5173` and `COOKIE_SECURE=false` for HTTP development.

## Deploy to Vercel

1. Import the Git repository into a Vercel project. In **Settings → Build and Deployment**, set **Root Directory** to `goapi` and **Framework Preset** to **Go**. Use the preset's default build, install, and output settings. The preset detects `cmd/api/main.go` and forwards the existing paths to Chi. Vercel supplies `PORT`. [Go backend support](https://vercel.com/changelog/zero-configuration-go-backend-support) · [Project settings](https://vercel.com/docs/project-configuration/project-settings)
2. In **Settings → Environment Variables**, enable access to system environment variables. Configure `DB_URL` and `JWT_SECRET` for Production and for Preview if you use preview deployments. Set `AUTO_MIGRATE=false`, keep `COOKIE_SECURE=true`, and set `CORS_ALLOWED_ORIGINS` to the comma-separated exact HTTPS origins of the browser frontends for that environment. Use `COOKIE_SAME_SITE=Lax` for HTTPS frontend and API domains on the same site, or `None` for a cross-site deployment. Browsers can block cross-site refresh cookies even with `SameSite=None`. HTTPS subdomains of the same site, such as `app.example.com` and `api.example.com`, avoid that dependency. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) · [Browser cookie policies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
3. Use a PostgreSQL endpoint reachable from Vercel with the provider's TLS settings. Ensure the target schema is already provisioned through your database migration workflow. The API skips startup migrations on Vercel deployments. Pool limits apply per running instance.
4. Deploy through the Git integration. Verify `GET /`, `GET /health`, and `GET /health/ready` on the deployment URL, then verify login, refresh, and logout from the configured frontend origin. Set the frontend's existing `VITE_API_BASE_URL` deployment variable to the HTTPS API origin if needed.

`GET /health` returns HTTP 200 with `{"status":"ok"}`. `GET /health/ready` returns HTTP 200 when PostgreSQL responds to a ping and HTTP 503 when the ping fails or exceeds two seconds.

## Available endpoints

```text
GET  /
GET  /health
GET  /health/ready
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
