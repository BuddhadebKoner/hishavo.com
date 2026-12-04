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
