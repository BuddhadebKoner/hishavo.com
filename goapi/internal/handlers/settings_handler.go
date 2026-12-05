package handlers

import (
	"encoding/json"
	"log"
	"net/http"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/pkg/utils"
)

type settingsRepository interface {
	GetOrCreateByUserID(userID uint) (models.UserSetting, error)
}

type SettingsHandler struct {
	settingsRepo settingsRepository
}

func NewSettingsHandler(settingsRepo settingsRepository) *SettingsHandler {
	return &SettingsHandler{settingsRepo: settingsRepo}
}

type settingsResponse struct {
	Currency             string `json:"currency"`
	Timezone             string `json:"timezone"`
	DateFormat           string `json:"date_format"`
	SalaryDay            int    `json:"salary_day"`
	CycleDuration        int    `json:"cycle_duration"`
	AutoCarryForward     bool   `json:"auto_carry_forward"`
	BudgetAlertThreshold int    `json:"budget_alert_threshold"`
	NotificationsEnabled bool   `json:"notifications_enabled"`
	Theme                string `json:"theme"`
}

type storedSettings struct {
	DateFormat           string `json:"date_format"`
	SalaryDay            int    `json:"salary_day"`
	CycleDuration        int    `json:"cycle_duration"`
	AutoCarryForward     bool   `json:"auto_carry_forward"`
	BudgetAlertThreshold int    `json:"budget_alert_threshold"`
	NotificationsEnabled *bool  `json:"notifications_enabled"`
	Notifications        *bool  `json:"notifications"`
	Theme                string `json:"theme"`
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
		DateFormat:           "DD-MM-YYYY",
		SalaryDay:            1,
		CycleDuration:        30,
		AutoCarryForward:     true,
		BudgetAlertThreshold: 80,
		Theme:                "system",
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
	data := settingsResponse{
		Currency:             setting.Currency,
		Timezone:             setting.Timezone,
		DateFormat:           values.DateFormat,
		SalaryDay:            values.SalaryDay,
		CycleDuration:        values.CycleDuration,
		AutoCarryForward:     values.AutoCarryForward,
		BudgetAlertThreshold: values.BudgetAlertThreshold,
		NotificationsEnabled: notificationsEnabled,
		Theme:                values.Theme,
	}
	if data.Currency == "" {
		data.Currency = "INR"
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
	if data.Theme != "system" && data.Theme != "light" && data.Theme != "dark" {
		data.Theme = "system"
	}

	if err := utils.WriteResponse(w, http.StatusOK, "success", "settings loaded", data); err != nil {
		log.Printf("failed to write settings response: %v", err)
	}
}
