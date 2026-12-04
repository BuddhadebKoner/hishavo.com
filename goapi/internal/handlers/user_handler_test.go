package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/pkg/utils"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type userRepoStub struct {
	user            *models.User
	updatedPassword string
}

func (s *userRepoStub) Create(user *models.User) error {
	s.user = user
	return nil
}

func (s *userRepoStub) FindByEmail(string) (*models.User, error) {
	return nil, gorm.ErrRecordNotFound
}

func (s *userRepoStub) FindByID(id uint) (*models.User, error) {
	if s.user == nil || s.user.ID != id {
		return nil, gorm.ErrRecordNotFound
	}
	user := *s.user
	return &user, nil
}

func (s *userRepoStub) UpdatePassword(userID uint, passwordHash string) error {
	if s.user == nil || s.user.ID != userID {
		return gorm.ErrRecordNotFound
	}
	s.user.Password = passwordHash
	s.updatedPassword = passwordHash
	return nil
}

type sessionValidatorStub struct{}

func (sessionValidatorStub) FindActiveSessionByID(sessionID, userID uint, _ time.Time) (*models.UserSession, error) {
	return &models.UserSession{ID: sessionID, UserID: userID}, nil
}

func authenticatedUserHandler(t *testing.T, repo *userRepoStub, method, path string, handler http.HandlerFunc) (*httptest.ResponseRecorder, *http.Request) {
	t.Helper()

	secret := []byte(strings.Repeat("x", 32))
	token, err := utils.GenerateAccessToken(secret, 1, 1, time.Now().UTC(), time.Minute)
	if err != nil {
		t.Fatalf("GenerateAccessToken() error = %v", err)
	}

	router := chi.NewRouter()
	router.Use(middleware.Auth(secret, sessionValidatorStub{}))
	router.Method(method, path, handler)

	request := httptest.NewRequest(method, path, nil)
	request.Header.Set("Authorization", "Bearer "+token)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response, request
}

func TestChangePasswordUpdatesPasswordHash(t *testing.T) {
	currentHash, err := bcrypt.GenerateFromPassword([]byte("old-password"), bcrypt.MinCost)
	if err != nil {
		t.Fatalf("GenerateFromPassword() error = %v", err)
	}
	repo := &userRepoStub{user: &models.User{ID: 1, Password: string(currentHash)}}
	handler := NewUserHandler(repo)

	secret := []byte(strings.Repeat("x", 32))
	token, err := utils.GenerateAccessToken(secret, 1, 1, time.Now().UTC(), time.Minute)
	if err != nil {
		t.Fatalf("GenerateAccessToken() error = %v", err)
	}
	router := chi.NewRouter()
	router.Use(middleware.Auth(secret, sessionValidatorStub{}))
	router.Put("/users/me/password", handler.ChangePassword)

	request := httptest.NewRequest(
		http.MethodPut,
		"/users/me/password",
		strings.NewReader(`{"current_password":"old-password","new_password":"new-password"}`),
	)
	request.Header.Set("Authorization", "Bearer "+token)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body: %s", response.Code, http.StatusOK, response.Body.String())
	}
	if repo.updatedPassword == "" {
		t.Fatal("password hash was not updated")
	}
	if err := bcrypt.CompareHashAndPassword([]byte(repo.updatedPassword), []byte("new-password")); err != nil {
		t.Fatalf("stored hash does not match new password: %v", err)
	}
}

func TestChangePasswordRejectsIncorrectCurrentPassword(t *testing.T) {
	currentHash, err := bcrypt.GenerateFromPassword([]byte("old-password"), bcrypt.MinCost)
	if err != nil {
		t.Fatalf("GenerateFromPassword() error = %v", err)
	}
	repo := &userRepoStub{user: &models.User{ID: 1, Password: string(currentHash)}}
	handler := NewUserHandler(repo)

	secret := []byte(strings.Repeat("x", 32))
	token, err := utils.GenerateAccessToken(secret, 1, 1, time.Now().UTC(), time.Minute)
	if err != nil {
		t.Fatalf("GenerateAccessToken() error = %v", err)
	}
	router := chi.NewRouter()
	router.Use(middleware.Auth(secret, sessionValidatorStub{}))
	router.Put("/users/me/password", handler.ChangePassword)

	request := httptest.NewRequest(
		http.MethodPut,
		"/users/me/password",
		strings.NewReader(`{"current_password":"wrong-password","new_password":"new-password"}`),
	)
	request.Header.Set("Authorization", "Bearer "+token)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want %d; body: %s", response.Code, http.StatusUnauthorized, response.Body.String())
	}
	if repo.updatedPassword != "" {
		t.Fatal("password was updated despite an incorrect current password")
	}
}

func TestMeReturnsAuthenticatedProfileWithoutPassword(t *testing.T) {
	repo := &userRepoStub{
		user: &models.User{
			ID:       1,
			Name:     "Taylor",
			Email:    "taylor@example.test",
			Password: "password-hash",
		},
	}
	handler := NewUserHandler(repo)
	response, _ := authenticatedUserHandler(t, repo, http.MethodGet, "/users/me", handler.Me)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body: %s", response.Code, http.StatusOK, response.Body.String())
	}
	if strings.Contains(response.Body.String(), "password-hash") {
		t.Fatal("profile response exposed the password hash")
	}
	if !strings.Contains(response.Body.String(), "taylor@example.test") {
		t.Fatalf("profile response missing user email: %s", response.Body.String())
	}
}
