Here's the full picture — from request lifecycle to production infra. The diagram shows how every request travels through your server.

---

## Route Types — The 5 HTTP Methods

Think of these like Express but with intent baked in:

| Method | Node.js equivalent | Use | Status on success |
|---|---|---|---|
| `GET` | `app.get()` | Read data | `200 OK` |
| `POST` | `app.post()` | Create new resource | `201 Created` |
| `PUT` | `app.put()` | Full replace (send whole object) | `200 OK` |
| `PATCH` | `app.patch()` | Partial update (send only changed fields) | `200 OK` |
| `DELETE` | `app.delete()` | Remove resource | `200 OK` or `204 No Content` |

---

## Folder Structure

```
goapi/
├── cmd/
│   └── api/
│       └── main.go           ← entry point (like index.js)
├── internal/
│   ├── config/
│   │   └── config.go         ← env loader
│   ├── db/
│   │   └── db.go             ← GORM connection
│   ├── models/
│   │   └── user.go           ← struct + DTOs (like mongoose schema)
│   ├── repository/
│   │   └── user_repo.go      ← CRUD queries (like service layer)
│   ├── handlers/
│   │   ├── auth_handler.go   ← register, login
│   │   └── user_handler.go   ← CRUD handlers (like controllers)
│   ├── middleware/
│   │   └── auth.go           ← JWT middleware
│   └── routes/
│       └── routes.go         ← all route definitions
├── pkg/
│   └── utils/
│       └── response.go       ← JSON response helpers
├── .env
├── go.mod
├── go.sum
├── Dockerfile
└── docker-compose.yml
```

> `internal/` = private to this module (Go enforces this — no external package can import it). `pkg/` = reusable across modules.

---

## The Code — File by File

### `go.mod` — Dependencies

```go
module github.com/yourusername/goapi

go 1.23

require (
    github.com/go-chi/chi/v5 v5.0.12         // router (like Express)
    github.com/golang-jwt/jwt/v5 v5.2.1      // JWT auth
    github.com/joho/godotenv v1.5.1          // .env loader
    golang.org/x/crypto v0.24.0              // bcrypt
    gorm.io/driver/postgres v1.5.9           // postgres driver
    gorm.io/gorm v1.25.11                    // ORM (like Mongoose)
)
```

Install everything: `go mod tidy`

---

### `.env`

```bash
PORT=8080
DB_URL=postgres://user:password@localhost:5432/goapi?sslmode=disable
JWT_SECRET=your-super-secret-jwt-key-here
```

---

### `pkg/utils/response.go` — JSON Response Helper

```go
package utils

import (
    "encoding/json"
    "net/http"
)

type Response struct {
    Success bool        `json:"success"`
    Message string      `json:"message,omitempty"`
    Data    interface{} `json:"data,omitempty"`
    Error   string      `json:"error,omitempty"`
}

func JSON(w http.ResponseWriter, status int, payload interface{}) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    json.NewEncoder(w).Encode(payload)
}

func Success(w http.ResponseWriter, status int, message string, data interface{}) {
    JSON(w, status, Response{Success: true, Message: message, Data: data})
}

func Error(w http.ResponseWriter, status int, err string) {
    JSON(w, status, Response{Success: false, Error: err})
}
```

---

### `internal/config/config.go` — Env Loader

```go
package config

import (
    "log"
    "os"
    "github.com/joho/godotenv"
)

type Config struct {
    Port      string
    DBURL     string
    JWTSecret string
}

func Load() *Config {
    if err := godotenv.Load(); err != nil {
        log.Println("No .env file, using system env")
    }
    return &Config{
        Port:      getEnv("PORT", "8080"),
        DBURL:     getEnv("DB_URL", ""),
        JWTSecret: getEnv("JWT_SECRET", "secret"),
    }
}

func getEnv(key, fallback string) string {
    if val := os.Getenv(key); val != "" {
        return val
    }
    return fallback
}
```

---

### `internal/db/db.go` — Database Connection

```go
package db

import (
    "log"
    "gorm.io/driver/postgres"
    "gorm.io/gorm"
    "gorm.io/gorm/logger"
    "github.com/yourusername/goapi/internal/models"
)

func Connect(dsn string) *gorm.DB {
    db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
        Logger: logger.Default.LogMode(logger.Info),
    })
    if err != nil {
        log.Fatal("❌ DB connection failed:", err)
    }

    // Auto-creates tables if they don't exist (like mongoose.connect)
    db.AutoMigrate(&models.User{})

    log.Println("✅ Database connected")
    return db
}
```

---

### `internal/models/user.go` — Model + DTOs

```go
package models

import (
    "time"
    "gorm.io/gorm"
)

// User is the DB table struct
type User struct {
    ID        uint           `json:"id" gorm:"primaryKey;autoIncrement"`
    Name      string         `json:"name" gorm:"not null"`
    Email     string         `json:"email" gorm:"unique;not null"`
    Password  string         `json:"-" gorm:"not null"` // "-" hides password from JSON responses
    CreatedAt time.Time      `json:"created_at"`
    UpdatedAt time.Time      `json:"updated_at"`
    DeletedAt gorm.DeletedAt `json:"-" gorm:"index"` // soft delete (adds deleted_at column)
}

// DTOs — what the client sends (like Zod schemas in TS)
type RegisterRequest struct {
    Name     string `json:"name"`
    Email    string `json:"email"`
    Password string `json:"password"`
}

type LoginRequest struct {
    Email    string `json:"email"`
    Password string `json:"password"`
}

type UpdateUserRequest struct {
    Name  string `json:"name"`
    Email string `json:"email"`
}
```

---

### `internal/repository/user_repo.go` — All DB Queries

```go
package repository

import (
    "github.com/yourusername/goapi/internal/models"
    "gorm.io/gorm"
)

type UserRepository struct {
    db *gorm.DB
}

func NewUserRepository(db *gorm.DB) *UserRepository {
    return &UserRepository{db: db}
}

// CREATE — INSERT INTO users ...
func (r *UserRepository) Create(user *models.User) error {
    return r.db.Create(user).Error
}

// READ ALL — SELECT * FROM users
func (r *UserRepository) FindAll() ([]models.User, error) {
    var users []models.User
    result := r.db.Find(&users)
    return users, result.Error
}

// READ ONE — SELECT * FROM users WHERE id = ?
func (r *UserRepository) FindByID(id string) (*models.User, error) {
    var user models.User
    result := r.db.First(&user, id)
    return &user, result.Error
}

// READ BY EMAIL (for login)
func (r *UserRepository) FindByEmail(email string) (*models.User, error) {
    var user models.User
    result := r.db.Where("email = ?", email).First(&user)
    return &user, result.Error
}

// UPDATE — UPDATE users SET ... WHERE id = ?
func (r *UserRepository) Update(id string, data *models.UpdateUserRequest) (*models.User, error) {
    var user models.User
    if err := r.db.First(&user, id).Error; err != nil {
        return nil, err
    }
    r.db.Model(&user).Updates(data)
    return &user, nil
}

// DELETE — soft delete (sets deleted_at, record stays in DB)
func (r *UserRepository) Delete(id string) error {
    return r.db.Delete(&models.User{}, id).Error
}
```

---

### `internal/middleware/auth.go` — JWT Middleware

```go
package middleware

import (
    "context"
    "fmt"
    "net/http"
    "strings"

    "github.com/golang-jwt/jwt/v5"
    "github.com/yourusername/goapi/pkg/utils"
)

// context key to store user claims
type contextKey string
const UserKey contextKey = "user"

var jwtSecret string

func SetJWTSecret(secret string) { jwtSecret = secret }

type Claims struct {
    UserID uint   `json:"user_id"`
    Email  string `json:"email"`
    jwt.RegisteredClaims
}

// JWTAuth middleware — attach to any protected route group
func JWTAuth(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        authHeader := r.Header.Get("Authorization")
        if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
            utils.Error(w, http.StatusUnauthorized, "missing or invalid token")
            return
        }

        tokenStr := strings.TrimPrefix(authHeader, "Bearer ")

        token, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(t *jwt.Token) (interface{}, error) {
            if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
                return nil, fmt.Errorf("unexpected signing method")
            }
            return []byte(jwtSecret), nil
        })

        if err != nil || !token.Valid {
            utils.Error(w, http.StatusUnauthorized, "invalid or expired token")
            return
        }

        claims, ok := token.Claims.(*Claims)
        if !ok {
            utils.Error(w, http.StatusUnauthorized, "invalid token claims")
            return
        }

        // Store claims in context — handlers can read this
        ctx := context.WithValue(r.Context(), UserKey, claims)
        next.ServeHTTP(w, r.WithContext(ctx))
    })
}

// Helper: get logged-in user from context inside any handler
func GetUser(r *http.Request) (*Claims, bool) {
    claims, ok := r.Context().Value(UserKey).(*Claims)
    return claims, ok
}
```

---

### `internal/handlers/auth_handler.go` — Register & Login

```go
package handlers

import (
    "encoding/json"
    "net/http"
    "time"

    "github.com/golang-jwt/jwt/v5"
    "golang.org/x/crypto/bcrypt"
    "github.com/yourusername/goapi/internal/middleware"
    "github.com/yourusername/goapi/internal/models"
    "github.com/yourusername/goapi/internal/repository"
    "github.com/yourusername/goapi/pkg/utils"
)

type AuthHandler struct {
    repo      *repository.UserRepository
    jwtSecret string
}

func NewAuthHandler(repo *repository.UserRepository, secret string) *AuthHandler {
    return &AuthHandler{repo: repo, jwtSecret: secret}
}

// POST /api/v1/auth/register
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
    var req models.RegisterRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        utils.Error(w, http.StatusBadRequest, "invalid request body")
        return
    }

    hashed, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
    if err != nil {
        utils.Error(w, http.StatusInternalServerError, "server error")
        return
    }

    user := &models.User{Name: req.Name, Email: req.Email, Password: string(hashed)}
    if err := h.repo.Create(user); err != nil {
        utils.Error(w, http.StatusConflict, "email already exists")
        return
    }

    utils.Success(w, http.StatusCreated, "registered successfully", user)
}

// POST /api/v1/auth/login
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
    var req models.LoginRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        utils.Error(w, http.StatusBadRequest, "invalid request body")
        return
    }

    user, err := h.repo.FindByEmail(req.Email)
    if err != nil {
        utils.Error(w, http.StatusUnauthorized, "invalid credentials")
        return
    }

    if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.Password)); err != nil {
        utils.Error(w, http.StatusUnauthorized, "invalid credentials")
        return
    }

    // Sign a JWT token
    claims := middleware.Claims{
        UserID: user.ID,
        Email:  user.Email,
        RegisteredClaims: jwt.RegisteredClaims{
            ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
            IssuedAt:  jwt.NewNumericDate(time.Now()),
        },
    }
    token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
    signed, err := token.SignedString([]byte(h.jwtSecret))
    if err != nil {
        utils.Error(w, http.StatusInternalServerError, "failed to sign token")
        return
    }

    utils.Success(w, http.StatusOK, "login successful", map[string]string{"token": signed})
}
```

---

### `internal/handlers/user_handler.go` — Full CRUD

```go
package handlers

import (
    "encoding/json"
    "net/http"

    "github.com/go-chi/chi/v5"
    "github.com/yourusername/goapi/internal/middleware"
    "github.com/yourusername/goapi/internal/models"
    "github.com/yourusername/goapi/internal/repository"
    "github.com/yourusername/goapi/pkg/utils"
)

type UserHandler struct {
    repo *repository.UserRepository
}

func NewUserHandler(repo *repository.UserRepository) *UserHandler {
    return &UserHandler{repo: repo}
}

// GET /api/v1/users
func (h *UserHandler) GetAll(w http.ResponseWriter, r *http.Request) {
    users, err := h.repo.FindAll()
    if err != nil {
        utils.Error(w, http.StatusInternalServerError, "failed to fetch users")
        return
    }
    utils.Success(w, http.StatusOK, "users fetched", users)
}

// GET /api/v1/users/{id}
func (h *UserHandler) GetOne(w http.ResponseWriter, r *http.Request) {
    id := chi.URLParam(r, "id") // like req.params.id in Express
    user, err := h.repo.FindByID(id)
    if err != nil {
        utils.Error(w, http.StatusNotFound, "user not found")
        return
    }
    utils.Success(w, http.StatusOK, "user fetched", user)
}

// POST /api/v1/users
func (h *UserHandler) Create(w http.ResponseWriter, r *http.Request) {
    var req models.RegisterRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        utils.Error(w, http.StatusBadRequest, "invalid body")
        return
    }
    user := &models.User{Name: req.Name, Email: req.Email}
    if err := h.repo.Create(user); err != nil {
        utils.Error(w, http.StatusInternalServerError, "failed to create")
        return
    }
    utils.Success(w, http.StatusCreated, "user created", user)
}

// PUT /api/v1/users/{id} — full replace
func (h *UserHandler) Update(w http.ResponseWriter, r *http.Request) {
    id := chi.URLParam(r, "id")
    var req models.UpdateUserRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        utils.Error(w, http.StatusBadRequest, "invalid body")
        return
    }
    user, err := h.repo.Update(id, &req)
    if err != nil {
        utils.Error(w, http.StatusNotFound, "user not found")
        return
    }
    utils.Success(w, http.StatusOK, "user updated", user)
}

// PATCH /api/v1/users/{id} — partial update (same logic, different HTTP intent)
func (h *UserHandler) Patch(w http.ResponseWriter, r *http.Request) {
    h.Update(w, r) // for simple cases; in production, Patch only updates non-zero fields
}

// DELETE /api/v1/users/{id}
func (h *UserHandler) Delete(w http.ResponseWriter, r *http.Request) {
    id := chi.URLParam(r, "id")

    // Optionally: get the logged-in user and check ownership
    // user, _ := middleware.GetUser(r)
    // if user.UserID != recordOwnerID { ... 403 }

    if err := h.repo.Delete(id); err != nil {
        utils.Error(w, http.StatusNotFound, "user not found")
        return
    }
    utils.Success(w, http.StatusOK, "user deleted", nil)
}

// Example of using the JWT context — GET /api/v1/users/me
func (h *UserHandler) Me(w http.ResponseWriter, r *http.Request) {
    claims, ok := middleware.GetUser(r) // reads from context set by JWT middleware
    if !ok {
        utils.Error(w, http.StatusUnauthorized, "not authenticated")
        return
    }
    user, err := h.repo.FindByID(fmt.Sprintf("%d", claims.UserID))
    if err != nil {
        utils.Error(w, http.StatusNotFound, "user not found")
        return
    }
    utils.Success(w, http.StatusOK, "profile fetched", user)
}
```

---

### `internal/routes/routes.go` — The Route Map ⭐

```go
package routes

import (
    "net/http"

    "github.com/go-chi/chi/v5"
    chiMW "github.com/go-chi/chi/v5/middleware"
    "github.com/yourusername/goapi/internal/handlers"
    myMW "github.com/yourusername/goapi/internal/middleware"
)

func SetupRoutes(auth *handlers.AuthHandler, user *handlers.UserHandler) http.Handler {
    r := chi.NewRouter()

    // ── GLOBAL MIDDLEWARE (every request goes through these) ──────────
    r.Use(chiMW.Logger)     // log every request
    r.Use(chiMW.Recoverer)  // catch panics, return 500 (don't crash)
    r.Use(chiMW.RealIP)     // respect X-Forwarded-For from proxies
    r.Use(chiMW.RequestID)  // attach a unique ID to every request

    // ── HEALTH CHECK (no auth) ────────────────────────────────────────
    r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
        w.Write([]byte(`{"status":"ok"}`))
    })

    // ── API v1 ────────────────────────────────────────────────────────
    r.Route("/api/v1", func(r chi.Router) {

        // PUBLIC ROUTES — no JWT needed
        r.Post("/auth/register", auth.Register)
        r.Post("/auth/login", auth.Login)

        // PROTECTED ROUTES — JWT required
        r.Group(func(r chi.Router) {
            r.Use(myMW.JWTAuth) // ← only this group checks the token

            // /me — get logged-in user's own profile
            r.Get("/users/me", user.Me)

            // /users resource — full REST (CRUD)
            r.Route("/users", func(r chi.Router) {
                r.Get("/", user.GetAll)         // GET    /api/v1/users
                r.Post("/", user.Create)         // POST   /api/v1/users
                r.Get("/{id}", user.GetOne)      // GET    /api/v1/users/42
                r.Put("/{id}", user.Update)      // PUT    /api/v1/users/42
                r.Patch("/{id}", user.Patch)     // PATCH  /api/v1/users/42
                r.Delete("/{id}", user.Delete)   // DELETE /api/v1/users/42
            })

            // Route param with type constraint — only digits as id
            // r.Get("/users/{id:[0-9]+}", user.GetOne)

            // Wildcard route — catch all under /files/
            // r.Get("/files/*", fileHandler.Download)
        })
    })

    return r
}
```

---

### `cmd/api/main.go` — The Entry Point (Wires Everything)

```go
package main

import (
    "fmt"
    "log"
    "net/http"

    "github.com/yourusername/goapi/internal/config"
    "github.com/yourusername/goapi/internal/db"
    "github.com/yourusername/goapi/internal/handlers"
    "github.com/yourusername/goapi/internal/middleware"
    "github.com/yourusername/goapi/internal/repository"
    "github.com/yourusername/goapi/internal/routes"
)

func main() {
    cfg := config.Load()                              // 1. load env
    database := db.Connect(cfg.DBURL)                // 2. connect DB
    middleware.SetJWTSecret(cfg.JWTSecret)            // 3. set JWT secret

    userRepo := repository.NewUserRepository(database) // 4. repos
    authHandler := handlers.NewAuthHandler(userRepo, cfg.JWTSecret) // 5. handlers
    userHandler := handlers.NewUserHandler(userRepo)

    router := routes.SetupRoutes(authHandler, userHandler) // 6. routes

    addr := fmt.Sprintf(":%s", cfg.Port)
    log.Printf("🚀 Server running → http://localhost%s", addr)
    log.Fatal(http.ListenAndServe(addr, router))      // 7. start
}
```

---

## Infrastructure

### `Dockerfile` — Multi-stage (tiny final image)

```dockerfile
# Stage 1 — Build the binary
FROM golang:1.23-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN go build -o server ./cmd/api

# Stage 2 — Run (Alpine only, ~15MB total image)
FROM alpine:latest
WORKDIR /app
COPY --from=builder /app/server .
EXPOSE 8080
CMD ["./server"]
```

### `docker-compose.yml` — Local Dev with DB

```yaml
version: '3.8'
services:
  api:
    build: .
    ports:
      - "8080:8080"
    env_file: .env
    depends_on:
      - db

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: user
      POSTGRES_PASSWORD: password
      POSTGRES_DB: goapi
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

---

## Quick Start Commands

```bash
# Install deps
go mod tidy

# Run locally (like nodemon)
go run ./cmd/api

# Build binary (compile to single executable)
go build -o bin/server ./cmd/api

# Run with Docker Compose (spins up API + PostgreSQL)
docker compose up --build

# Test a route
curl -X POST http://localhost:8080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Buddhadeb","email":"you@email.com","password":"secret123"}'
```

---

## Deploy Options

| Platform | Effort | Cost | Best for |
|---|---|---|---|
| **Railway** | 2 mins | Free tier | Quick MVP, your projects |
| **Render** | 5 mins | Free tier | Same |
| **Fly.io** | 10 mins | Free tier | Containers globally |
| **AWS EC2 + RDS** | 30 mins | Paid | Production at scale |

For ExamSaaS or Kuick Shop backend in Go — Railway + Supabase (managed Postgres) is the fastest path from dev to prod. Push Docker image, set env vars, done.