package handlers

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"buddhadeb/goapi/internal/config"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

const refreshCookieName = "refresh_token"

type sessionRepository interface {
	CreateSession(session *models.UserSession) error
	FindSessionByRefreshTokenHash(hash string, now time.Time) (*models.UserSession, error)
	RotateRefreshToken(oldHash, newHash string, newExpiry, now time.Time) (*models.UserSession, error)
	RevokeSession(hash string, now time.Time) error
}

type authUserRepository interface {
	FindByEmail(email string) (*models.User, error)
}

type AuthHandler struct {
	userRepo    authUserRepository
	sessionRepo sessionRepository
	config      config.AuthConfig
}

func NewAuthHandler(userRepo authUserRepository, sessionRepo sessionRepository, authConfig config.AuthConfig) *AuthHandler {
	return &AuthHandler{
		userRepo:    userRepo,
		sessionRepo: sessionRepo,
		config:      authConfig,
	}
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var request struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}

	request.Email = strings.TrimSpace(request.Email)
	if request.Email == "" || request.Password == "" {
		writeErrorResponse(w, http.StatusBadRequest, "email and password are required")
		return
	}
	user, err := h.userRepo.FindByEmail(request.Email)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		writeErrorResponse(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if err != nil {
		log.Printf("failed to find login user: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to authenticate user")
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(request.Password)); err != nil {
		writeErrorResponse(w, http.StatusUnauthorized, "invalid email or password")
		return
	}

	now := time.Now().UTC()
	refreshToken, err := utils.GenerateRefreshToken()
	if err != nil {
		log.Printf("failed to generate refresh token: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to authenticate user")
		return
	}
	session := &models.UserSession{
		UserID:           user.ID,
		RefreshTokenHash: utils.HashRefreshToken(refreshToken),
		ExpiresAt:        now.Add(h.config.RefreshTokenExpiry),
	}
	if err := h.sessionRepo.CreateSession(session); err != nil {
		log.Printf("failed to create login session: %v", err)
		writeAuthErrorResponse(w, http.StatusInternalServerError, "failed to authenticate user")
		return
	}

	accessToken, err := utils.GenerateAccessToken(
		h.config.JWTSecret,
		user.ID,
		session.ID,
		now,
		h.config.AccessTokenExpiry,
	)
	if err != nil {
		if revokeErr := h.sessionRepo.RevokeSession(session.RefreshTokenHash, now); revokeErr != nil {
			log.Printf("failed to revoke session after access-token generation error: %v", revokeErr)
		}
		log.Printf("failed to generate access token: %v", err)
		writeAuthErrorResponse(w, http.StatusInternalServerError, "failed to authenticate user")
		return
	}

	h.setRefreshCookie(w, refreshToken, session.ExpiresAt)
	data := struct {
		AccessToken string `json:"access_token"`
		TokenType   string `json:"token_type"`
		ExpiresIn   int    `json:"expires_in"`
		User        struct {
			ID    uint   `json:"id"`
			Name  string `json:"name"`
			Email string `json:"email"`
		} `json:"user"`
	}{
		AccessToken: accessToken,
		TokenType:   "Bearer",
		ExpiresIn:   int(h.config.AccessTokenExpiry.Seconds()),
	}
	data.User.ID = user.ID
	data.User.Name = user.Name
	data.User.Email = user.Email
	writeAuthResponse(w, http.StatusOK, "success", "login successful", data)
}

func (h *AuthHandler) Refresh(w http.ResponseWriter, r *http.Request) {
	if !h.allowedCookieOrigin(r) {
		writeErrorResponse(w, http.StatusForbidden, "request origin is not allowed")
		return
	}
	cookie, err := r.Cookie(refreshCookieName)
	if err != nil || cookie.Value == "" {
		writeErrorResponse(w, http.StatusUnauthorized, "refresh token is required")
		return
	}

	now := time.Now().UTC()
	oldHash := utils.HashRefreshToken(cookie.Value)
	session, err := h.sessionRepo.FindSessionByRefreshTokenHash(oldHash, now)
	if errors.Is(err, repository.ErrSessionNotFound) {
		writeErrorResponse(w, http.StatusUnauthorized, "refresh token is invalid or expired")
		return
	}
	if err != nil {
		log.Printf("failed to find refresh-token session: %v", err)
		writeAuthErrorResponse(w, http.StatusInternalServerError, "failed to refresh session")
		return
	}

	newRefreshToken, err := utils.GenerateRefreshToken()
	if err != nil {
		log.Printf("failed to generate rotated refresh token: %v", err)
		writeAuthErrorResponse(w, http.StatusInternalServerError, "failed to refresh session")
		return
	}
	accessToken, err := utils.GenerateAccessToken(
		h.config.JWTSecret,
		session.UserID,
		session.ID,
		now,
		h.config.AccessTokenExpiry,
	)
	if err != nil {
		log.Printf("failed to generate refreshed access token: %v", err)
		writeAuthErrorResponse(w, http.StatusInternalServerError, "failed to refresh session")
		return
	}

	newExpiry := now.Add(h.config.RefreshTokenExpiry)
	rotatedSession, err := h.sessionRepo.RotateRefreshToken(
		oldHash,
		utils.HashRefreshToken(newRefreshToken),
		newExpiry,
		now,
	)
	if errors.Is(err, repository.ErrSessionNotFound) {
		writeErrorResponse(w, http.StatusUnauthorized, "refresh token has already been used or expired")
		return
	}
	if err != nil {
		log.Printf("failed to rotate refresh token: %v", err)
		writeAuthErrorResponse(w, http.StatusInternalServerError, "failed to refresh session")
		return
	}

	h.setRefreshCookie(w, newRefreshToken, rotatedSession.ExpiresAt)
	data := struct {
		AccessToken string `json:"access_token"`
		TokenType   string `json:"token_type"`
		ExpiresIn   int    `json:"expires_in"`
	}{
		AccessToken: accessToken,
		TokenType:   "Bearer",
		ExpiresIn:   int(h.config.AccessTokenExpiry.Seconds()),
	}
	writeAuthResponse(w, http.StatusOK, "success", "token refreshed", data)
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	if !h.allowedCookieOrigin(r) {
		writeErrorResponse(w, http.StatusForbidden, "request origin is not allowed")
		return
	}
	h.clearRefreshCookie(w)
	cookie, err := r.Cookie(refreshCookieName)
	if err == nil && cookie.Value != "" {
		if err := h.sessionRepo.RevokeSession(utils.HashRefreshToken(cookie.Value), time.Now().UTC()); err != nil &&
			!errors.Is(err, repository.ErrSessionNotFound) {
			log.Printf("failed to revoke logout session: %v", err)
			writeAuthErrorResponse(w, http.StatusInternalServerError, "failed to log out")
			return
		}
	}
	writeAuthResponse(w, http.StatusOK, "success", "logged out successfully", map[string]any{})
}

func (h *AuthHandler) allowedCookieOrigin(r *http.Request) bool {
	return h.config.AllowsOrigin(r.Header.Get("Origin"))
}

func (h *AuthHandler) setRefreshCookie(w http.ResponseWriter, value string, expiresAt time.Time) {
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookieName,
		Value:    value,
		Path:     "/auth",
		Expires:  expiresAt,
		MaxAge:   int(h.config.RefreshTokenExpiry.Seconds()),
		HttpOnly: true,
		Secure:   h.config.CookieSecure,
		SameSite: h.config.CookieSameSite,
	})
}

func (h *AuthHandler) clearRefreshCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookieName,
		Value:    "",
		Path:     "/auth",
		Expires:  time.Unix(1, 0),
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.config.CookieSecure,
		SameSite: h.config.CookieSameSite,
	})
}

func writeAuthResponse(w http.ResponseWriter, statusCode int, status, message string, data any) {
	if err := utils.WriteResponse(w, statusCode, status, message, data); err != nil {
		log.Printf("failed to write authentication response: %v", err)
	}
}

func writeAuthErrorResponse(w http.ResponseWriter, statusCode int, message string) {
	if err := utils.WriteErrorResponse(w, statusCode, message); err != nil {
		log.Printf("failed to write authentication error response: %v", err)
	}
}
