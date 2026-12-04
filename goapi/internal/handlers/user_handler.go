package handlers

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type userRepository interface {
	Create(user *models.User) error
	FindByEmail(email string) (*models.User, error)
	FindByID(id uint) (*models.User, error)
	UpdatePassword(userID uint, passwordHash string) error
}

type UserHandler struct {
	userRepo userRepository
}

func NewUserHandler(userRepo userRepository) *UserHandler {
	return &UserHandler{userRepo: userRepo}
}

// /auth/register
func (h *UserHandler) Register(w http.ResponseWriter, r *http.Request) {
	var request struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}

	request.Name = strings.TrimSpace(request.Name)
	request.Email = strings.TrimSpace(request.Email)
	if request.Name == "" || request.Email == "" || request.Password == "" {
		writeErrorResponse(w, http.StatusBadRequest, "name, email, and password are required")
		return
	}

	address, err := mail.ParseAddress(request.Email)
	if err != nil || address.Address != request.Email {
		writeErrorResponse(w, http.StatusBadRequest, "invalid email address")
		return
	}

	_, err = h.userRepo.FindByEmail(request.Email)
	switch {
	case err == nil:
		writeErrorResponse(w, http.StatusConflict, "email already exists")
		return
	case errors.Is(err, gorm.ErrRecordNotFound):
	case err != nil:
		log.Printf("failed to check registered email: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to register user")
		return
	}

	// hash the password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(request.Password), bcrypt.DefaultCost)
	if errors.Is(err, bcrypt.ErrPasswordTooLong) {
		writeErrorResponse(w, http.StatusBadRequest, "password must not exceed 72 bytes")
		return
	}
	if err != nil {
		log.Printf("failed to hash registration password: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to register user")
		return
	}
	// create the user
	user := &models.User{
		Name:     request.Name,
		Email:    request.Email,
		Password: string(hashedPassword),
	}
	if err := h.userRepo.Create(user); err != nil {
		if errors.Is(err, repository.ErrEmailAlreadyExists) {
			writeErrorResponse(w, http.StatusConflict, "email already exists")
			return
		}
		log.Printf("failed to create registered user: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to register user")
		return
	}

	// return the created user without the password

	responseUser := struct {
		ID        uint      `json:"id"`
		Name      string    `json:"name"`
		Email     string    `json:"email"`
		CreatedAt time.Time `json:"created_at"`
	}{
		ID:        user.ID,
		Name:      user.Name,
		Email:     user.Email,
		CreatedAt: user.CreatedAt,
	}
	if err := utils.WriteResponse(w, http.StatusCreated, "success", "user registered successfully", responseUser); err != nil {
		log.Printf("failed to write registration response: %v", err)
	}
}

func (h *UserHandler) Me(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	user, err := h.userRepo.FindByID(principal.UserID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	if err != nil {
		log.Printf("failed to load authenticated user: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load user")
		return
	}

	data := struct {
		ID        uint      `json:"id"`
		Name      string    `json:"name"`
		Email     string    `json:"email"`
		CreatedAt time.Time `json:"created_at"`
		UpdatedAt time.Time `json:"updated_at"`
	}{
		ID:        user.ID,
		Name:      user.Name,
		Email:     user.Email,
		CreatedAt: user.CreatedAt,
		UpdatedAt: user.UpdatedAt,
	}
	if err := utils.WriteResponse(w, http.StatusOK, "success", "user profile loaded", data); err != nil {
		log.Printf("failed to write user profile response: %v", err)
	}
}

func (h *UserHandler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	var request struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if request.CurrentPassword == "" || request.NewPassword == "" {
		writeErrorResponse(w, http.StatusBadRequest, "current_password and new_password are required")
		return
	}
	if len([]byte(request.NewPassword)) > 72 {
		writeErrorResponse(w, http.StatusBadRequest, "password must not exceed 72 bytes")
		return
	}

	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	user, err := h.userRepo.FindByID(principal.UserID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	if err != nil {
		log.Printf("failed to load user for password change: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to change password")
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(request.CurrentPassword)); err != nil {
		writeErrorResponse(w, http.StatusUnauthorized, "current password is incorrect")
		return
	}

	passwordHash, err := bcrypt.GenerateFromPassword([]byte(request.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("failed to hash new password: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to change password")
		return
	}
	if err := h.userRepo.UpdatePassword(user.ID, string(passwordHash)); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
			return
		}
		log.Printf("failed to update user password: %v", err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to change password")
		return
	}

	if err := utils.WriteResponse(w, http.StatusOK, "success", "password changed", map[string]any{}); err != nil {
		log.Printf("failed to write password change response: %v", err)
	}
}

func writeErrorResponse(w http.ResponseWriter, statusCode int, msg string) {
	if err := utils.WriteErrorResponse(w, statusCode, msg); err != nil {
		log.Printf("failed to write API error response: %v", err)
	}
}
