package handlers

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/pkg/utils"
)

type settingsRepository interface {
	GetOrCreateByUserID(userID uint) (models.UserSetting, error)
	UpdateForUser(ctx context.Context, userID uint, timezone string, preferences []byte) (models.UserSetting, error)
}

type SettingsHandler struct {
	settingsRepo settingsRepository
}

func NewSettingsHandler(settingsRepo settingsRepository) *SettingsHandler {
	return &SettingsHandler{settingsRepo: settingsRepo}
}

type settingsData struct {
	Currency             string `json:"currency"`
	Timezone             string `json:"timezone"`
	NotificationsEnabled bool   `json:"notifications_enabled"`
	settingsPreferences
}

type settingsPreferences struct {
	DateFormat           string `json:"date_format"`
	SalaryDay            int    `json:"salary_day"`
	CycleDuration        int    `json:"cycle_duration"`
	AutoCarryForward     bool   `json:"auto_carry_forward"`
	BudgetAlertThreshold int    `json:"budget_alert_threshold"`
	Theme                string `json:"theme"`
}

type storedSettings struct {
	settingsPreferences
	NotificationsEnabled *bool `json:"notifications_enabled,omitempty"`
	Notifications        *bool `json:"notifications,omitempty"`
}

func (h *SettingsHandler) Get(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	setting, err := h.settingsRepo.GetOrCreateByUserID(principal.UserID)
	if err != nil {
		log.Printf("failed to load settings for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load settings")
		return
	}

	values := storedSettings{
		settingsPreferences: settingsPreferences{
			DateFormat:           "DD-MM-YYYY",
			SalaryDay:            1,
			CycleDuration:        30,
			AutoCarryForward:     true,
			BudgetAlertThreshold: 80,
			Theme:                "system",
		},
	}
	if len(setting.Settings) > 0 {
		if err := json.Unmarshal(setting.Settings, &values); err != nil {
			log.Printf("invalid stored settings for user %d: %v", principal.UserID, err)
			writeErrorResponse(w, http.StatusInternalServerError, "stored settings are invalid")
			return
		}
	}
	notificationsEnabled := true
	if values.NotificationsEnabled != nil {
		notificationsEnabled = *values.NotificationsEnabled
	} else if values.Notifications != nil {
		notificationsEnabled = *values.Notifications
	}
	data := settingsData{
		Currency:             setting.Currency,
		Timezone:             setting.Timezone,
		NotificationsEnabled: notificationsEnabled,
		settingsPreferences:  values.settingsPreferences,
	}
	if data.Timezone == "" {
		data.Timezone = "Asia/Kolkata"
	}
	if data.DateFormat == "" {
		data.DateFormat = "DD-MM-YYYY"
	}
	if data.SalaryDay < 1 || data.SalaryDay > 31 ||
		data.CycleDuration < 1 || data.BudgetAlertThreshold < 1 || data.BudgetAlertThreshold > 100 {
		writeErrorResponse(w, http.StatusInternalServerError, "stored settings contain invalid values")
		return
	}
	if !validSettingsTheme(data.Theme) {
		data.Theme = "system"
	}

	writeSettingsResponse(w, "settings loaded", data)
}

func (h *SettingsHandler) Update(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	var request settingsData
	if err := decodeJSONBody(w, r, &request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	request.Timezone = strings.TrimSpace(request.Timezone)
	if _, err := time.LoadLocation(request.Timezone); err != nil ||
		request.Timezone == "" || request.Timezone == "Local" || len(request.Timezone) > 50 {
		writeErrorResponse(w, http.StatusBadRequest, "timezone must be a valid IANA timezone")
		return
	}
	switch request.DateFormat {
	case "DD-MM-YYYY", "MM-DD-YYYY", "YYYY-MM-DD":
	default:
		writeErrorResponse(w, http.StatusBadRequest, "unsupported date format")
		return
	}
	if request.SalaryDay < 1 || request.SalaryDay > 31 ||
		request.CycleDuration < 1 || request.CycleDuration > 366 ||
		request.BudgetAlertThreshold < 1 || request.BudgetAlertThreshold > 100 {
		writeErrorResponse(w, http.StatusBadRequest, "salary day, cycle duration, or alert threshold is out of range")
		return
	}
	if !validSettingsTheme(request.Theme) {
		writeErrorResponse(w, http.StatusBadRequest, "theme must be system, light, or dark")
		return
	}

	preferences, err := json.Marshal(storedSettings{
		settingsPreferences:  request.settingsPreferences,
		NotificationsEnabled: &request.NotificationsEnabled,
	})
	if err != nil {
		log.Printf("failed to encode settings for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to save settings")
		return
	}
	setting, err := h.settingsRepo.UpdateForUser(r.Context(), principal.UserID, request.Timezone, preferences)
	if err != nil {
		log.Printf("failed to save settings for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to save settings")
		return
	}
	request.Currency = setting.Currency
	writeSettingsResponse(w, "settings saved", request)
}

func validSettingsTheme(theme string) bool {
	return theme == "system" || theme == "light" || theme == "dark"
}

func writeSettingsResponse(w http.ResponseWriter, message string, data settingsData) {
	if data.Currency == "" {
		data.Currency = "INR"
	}
	if err := utils.WriteResponse(w, http.StatusOK, "success", message, data); err != nil {
		log.Printf("failed to write settings response: %v", err)
	}
}
