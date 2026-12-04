package middleware

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"
)

type SessionValidator interface {
	FindActiveSessionByID(sessionID, userID uint, now time.Time) (*models.UserSession, error)
}

type Principal struct {
	UserID    uint
	SessionID uint
}

type principalContextKey struct{}

func Auth(secret []byte, sessions SessionValidator) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			parts := strings.Fields(r.Header.Get("Authorization"))
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
				writeAuthError(w, http.StatusUnauthorized, "missing or invalid access token")
				return
			}

			claims, err := utils.ParseAccessToken(secret, parts[1])
			if err != nil {
				writeAuthError(w, http.StatusUnauthorized, "missing or invalid access token")
				return
			}
			_, err = sessions.FindActiveSessionByID(claims.SessionID, claims.UserID, time.Now())
			if errors.Is(err, repository.ErrSessionNotFound) {
				writeAuthError(w, http.StatusUnauthorized, "session is no longer active")
				return
			}
			if err != nil {
				log.Printf("failed to validate access token session: %v", err)
				writeAuthError(w, http.StatusInternalServerError, "failed to authenticate request")
				return
			}

			principal := Principal{UserID: claims.UserID, SessionID: claims.SessionID}
			ctx := context.WithValue(r.Context(), principalContextKey{}, principal)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func PrincipalFromContext(ctx context.Context) (Principal, bool) {
	principal, ok := ctx.Value(principalContextKey{}).(Principal)
	return principal, ok
}

func writeAuthError(w http.ResponseWriter, statusCode int, message string) {
	if err := utils.WriteErrorResponse(w, statusCode, message); err != nil {
		log.Printf("failed to write authentication error response: %v", err)
	}
}
