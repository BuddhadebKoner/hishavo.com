package routes

import (
	"net/http"

	"buddhadeb/goapi/internal/handlers"

	"github.com/go-chi/chi/v5"
)

func RegisterAuthRoutes(
	r chi.Router,
	userHandler *handlers.UserHandler,
	authHandler *handlers.AuthHandler,
	requireAuth func(http.Handler) http.Handler,
) {
	r.Post("/auth/login", authHandler.Login)
	r.Post("/auth/register", userHandler.Register)
	r.Post("/auth/refresh", authHandler.Refresh)
	r.Post("/auth/logout", authHandler.Logout)
	r.With(requireAuth).Get("/auth/me", userHandler.Me)
}

func RegisterUserRoutes(
	r chi.Router,
	userHandler *handlers.UserHandler,
	requireAuth func(http.Handler) http.Handler,
) {
	r.With(requireAuth).Get("/users/me", userHandler.Me)
	r.With(requireAuth).Put("/users/me/password", userHandler.ChangePassword)
}

func RegisterCycleRoutes(
	r chi.Router,
	cycleHandler *handlers.CycleHandler,
	requireAuth func(http.Handler) http.Handler,
) {
	r.With(requireAuth).Get("/cycles/active", cycleHandler.GetActive)
	r.With(requireAuth).Get("/cycles", cycleHandler.List)
	r.With(requireAuth).Post("/cycles", cycleHandler.Create)
	r.With(requireAuth).Get("/cycles/{id}", cycleHandler.Get)
	r.With(requireAuth).Put("/cycles/{id}", cycleHandler.Update)
	r.With(requireAuth).Post("/cycles/{id}/close", cycleHandler.Close)
	r.With(requireAuth).Get("/cycles/{id}/allocations", cycleHandler.ListAllocations)
	r.With(requireAuth).Post("/cycles/{id}/allocations", cycleHandler.SetAllocation)
	r.With(requireAuth).Get("/cycles/{id}/daily-activity", cycleHandler.ListDailyActivity)
	r.With(requireAuth).Get("/cycles/{id}/budget-vs-actual", cycleHandler.ListCategoryBudgets)
}

func RegisterAccountRoutes(
	r chi.Router,
	accountHandler *handlers.AccountHandler,
	requireAuth func(http.Handler) http.Handler,
) {
	r.With(requireAuth).Get("/accounts", accountHandler.List)
	r.With(requireAuth).Post("/accounts", accountHandler.Create)
	r.With(requireAuth).Get("/accounts/{id}", accountHandler.Get)
	r.With(requireAuth).Get("/accounts/{id}/transactions", accountHandler.Transactions)
	r.With(requireAuth).Post("/accounts/transfer", accountHandler.Transfer)
}

func RegisterTransactionRoutes(
	r chi.Router,
	transactionHandler *handlers.TransactionHandler,
	requireAuth func(http.Handler) http.Handler,
) {
	r.With(requireAuth).Get("/transactions", transactionHandler.List)
	r.With(requireAuth).Post("/transactions", transactionHandler.Create)
	r.With(requireAuth).Get("/transactions/{id}", transactionHandler.Get)
}

func RegisterCategoryRoutes(
	r chi.Router,
	categoryHandler *handlers.CategoryHandler,
	requireAuth func(http.Handler) http.Handler,
) {
	r.With(requireAuth).Get("/categories", categoryHandler.List)
	r.With(requireAuth).Post("/categories", categoryHandler.Create)
}

func RegisterSettingsRoutes(
	r chi.Router,
	settingsHandler *handlers.SettingsHandler,
	requireAuth func(http.Handler) http.Handler,
) {
	r.With(requireAuth).Get("/settings", settingsHandler.Get)
	r.With(requireAuth).Put("/settings", settingsHandler.Update)
}
