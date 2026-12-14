package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"buddhadeb/goapi/internal/config"
	"buddhadeb/goapi/internal/handlers"
	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/internal/routes"
	"buddhadeb/goapi/pkg/utils"

	"github.com/go-chi/chi/v5"
	chiMW "github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5"
	"github.com/joho/godotenv"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func main() {
	vercelEnv := os.Getenv("VERCEL_ENV")
	deployedOnVercel := vercelEnv != "development" && (vercelEnv != "" || os.Getenv("VERCEL") == "1")
	if !deployedOnVercel {
		loadLocalEnv()
	}

	authConfig, err := config.LoadAuthConfig()
	if err != nil {
		log.Fatal("Authentication configuration failed: ", err)
	}
	if deployedOnVercel && !authConfig.CookieSecure {
		log.Fatal("COOKIE_SECURE must be true on Vercel deployments")
	}

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}
	if portNumber, err := strconv.ParseUint(port, 10, 16); err != nil || portNumber == 0 {
		log.Fatal("PORT must be an integer between 1 and 65535")
	}

	appName := os.Getenv("APP_NAME")
	if appName == "" {
		appName = "Go API"
	}

	// Preserve automatic migrations for local setups created before AUTO_MIGRATE was added.
	var autoMigrate bool
	switch strings.ToLower(strings.TrimSpace(os.Getenv("AUTO_MIGRATE"))) {
	case "", "true":
		autoMigrate = !deployedOnVercel
	case "false":
	default:
		log.Fatal("AUTO_MIGRATE must be true or false")
	}

	dsn := strings.TrimSpace(os.Getenv("DB_URL"))
	if dsn == "" {
		log.Fatal("DB_URL is required")
	}
	if _, err := pgx.ParseConfig(dsn); err != nil {
		log.Fatal("DB_URL must be a valid PostgreSQL connection string")
	}

	// Let readiness report database outages when startup migrations are disabled.
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{DisableAutomaticPing: true})
	if err != nil {
		log.Fatal("Database initialization failed")
	}
	sqlDB, err := db.DB()
	if err != nil {
		log.Fatal("Failed to get database connection pool: ", err)
	}
	sqlDB.SetMaxOpenConns(5)
	sqlDB.SetMaxIdleConns(2)
	sqlDB.SetConnMaxLifetime(5 * time.Minute)
	sqlDB.SetConnMaxIdleTime(2 * time.Minute)

	if autoMigrate {
		if err := db.AutoMigrate(
			&models.User{},
			&models.UserSession{},
			&models.SalaryCycle{},
			&models.Account{},
			&models.Category{},
			&models.Transaction{},
			&models.BudgetAllocation{},
			&models.FinancialGoal{},
			&models.GoalContribution{},
			&models.UserSetting{},
			&models.CycleSummary{},
		); err != nil {
			log.Fatal("Database migration failed: ", err)
		}
		log.Print("Database migrations completed")
	}

	r := chi.NewRouter()
	r.Use(chiMW.Logger)
	r.Use(middleware.CORS(authConfig.CORSAllowedOrigins))

	r.Get("/", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("Hello from Chi!"))
	})

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"ok"}`))
	})
	r.Get("/health/ready", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()

		if err := sqlDB.PingContext(ctx); err != nil {
			if err := utils.WriteErrorResponse(w, http.StatusServiceUnavailable, "database is unavailable"); err != nil {
				log.Printf("Failed to write readiness response: %v", err)
			}
			return
		}
		if err := utils.WriteResponse(w, http.StatusOK, "success", "database is ready", nil); err != nil {
			log.Printf("Failed to write readiness response: %v", err)
		}
	})

	userRepo := repository.NewUserRepository(db)
	sessionRepo := repository.NewSessionRepository(db)
	userHandler := handlers.NewUserHandler(userRepo)
	authHandler := handlers.NewAuthHandler(userRepo, sessionRepo, authConfig)
	cycleRepo := repository.NewCycleRepository(db)
	cycleHandler := handlers.NewCycleHandler(cycleRepo)
	accountRepo := repository.NewAccountRepository(db)
	accountHandler := handlers.NewAccountHandler(accountRepo)
	transactionRepo := repository.NewTransactionRepository(db)
	transactionHandler := handlers.NewTransactionHandler(transactionRepo)
	categoryRepo := repository.NewCategoryRepository(db)
	categoryHandler := handlers.NewCategoryHandler(categoryRepo)
	settingsRepo := repository.NewSettingsRepository(db)
	settingsHandler := handlers.NewSettingsHandler(settingsRepo)
	requireAuth := middleware.Auth(authConfig.JWTSecret, sessionRepo)

	// user auth routes /auth
	routes.RegisterAuthRoutes(r, userHandler, authHandler, requireAuth)
	routes.RegisterUserRoutes(r, userHandler, requireAuth)
	routes.RegisterCycleRoutes(r, cycleHandler, requireAuth)
	routes.RegisterAccountRoutes(r, accountHandler, requireAuth)
	routes.RegisterTransactionRoutes(r, transactionHandler, requireAuth)
	routes.RegisterCategoryRoutes(r, categoryHandler, requireAuth)
	routes.RegisterSettingsRoutes(r, settingsHandler, requireAuth)

	log.Printf("Starting %s on port %s", appName, port)
	log.Fatal(http.ListenAndServe(":"+port, r))
}

func loadLocalEnv() {
	// Load the module-root file first from either supported working directory.
	envFiles := []string{".env", filepath.Join("cmd", "api", ".env")}
	if cwd, err := os.Getwd(); err == nil && filepath.Base(cwd) == "api" && filepath.Base(filepath.Dir(cwd)) == "cmd" {
		envFiles = []string{filepath.Join("..", "..", ".env"), ".env"}
	}
	for _, path := range envFiles {
		if err := godotenv.Load(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			log.Printf("Could not load environment file %s", path)
		}
	}
}
