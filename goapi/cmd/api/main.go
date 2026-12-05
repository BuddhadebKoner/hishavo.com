package main

import (
	"fmt"
	"log"
	"net/http"
	"os"

	"buddhadeb/goapi/internal/config"
	"buddhadeb/goapi/internal/handlers"
	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/internal/routes"

	"github.com/go-chi/chi/v5"
	chiMW "github.com/go-chi/chi/v5/middleware"
	"github.com/joho/godotenv"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// func helloHandler(w http.ResponseWriter, r *http.Request) {
// 	fmt.Fprintln(w, "Hello, World!")
// }

// func healthHandler(w http.ResponseWriter, r *http.Request) {
// 	w.Header().Set("Content-Type", "application/json")
// 	w.Write([]byte(`{"status":"ok"}`))
// }

func main() {

	// fmt.Println("Hello server is running")

	// http.HandleFunc("/", helloHandler)
	// http.HandleFunc("/health", healthHandler)

	// log.Println("Server running at http://localhost:8080")
	// log.Fatal(http.ListenAndServe(":8080", nil))

	if err := godotenv.Load("../../.env"); err != nil {
		log.Fatal("Error loading .env: ", err)
	}
	authConfig, err := config.LoadAuthConfig()
	if err != nil {
		log.Fatal("Authentication configuration failed: ", err)
	}

	port := os.Getenv("PORT")
	appName := os.Getenv("APP_NAME")

	log.Printf("<Starting %s on port %s>", appName, port)
	fmt.Printf("http://localhost:%s\n", port)

	// db connection
	dsn := os.Getenv("DB_URL")
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatal("❌ DB connection failed:", err)
	}
	fmt.Println("✅ DB connected:", db)

	// automigrate
	// after db connection:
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
		log.Fatal("❌ Table migration failed:", err)
	} else {
		fmt.Println("✅ Table migrated")
	}
	// create a user
	// newUser := models.User{Name: "Example", Email: "example@example.test"}
	// result := db.Create(&newUser)
	// fmt.Println("✅ User created:", result.RowsAffected, "row(s) affected")

	// fetch users
	// var users []models.User
	// db.Find(&users)
	// fmt.Println("All users:", users)

	// get user by id
	// var user models.User
	// db.First(&user, 2) // find user with integer primary key
	// fmt.Println("User with ID 2:", user)

	// router
	r := chi.NewRouter()
	r.Use(chiMW.Logger)
	r.Use(middleware.CORS(authConfig.CORSAllowedOrigins))

	r.Get("/", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("Hello from Chi!"))
	})

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"status":"ok"}`))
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

	// fmt.Println("running on :8080")
	log.Fatal(http.ListenAndServe(":8080", r))
}
