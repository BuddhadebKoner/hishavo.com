package repository

import (
	"encoding/json"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type SettingsRepository struct {
	db *gorm.DB
}

func NewSettingsRepository(db *gorm.DB) *SettingsRepository {
	return &SettingsRepository{db: db}
}

func (r *SettingsRepository) GetOrCreateByUserID(userID uint) (models.UserSetting, error) {
	defaults, err := json.Marshal(map[string]any{
		"salary_day":             1,
		"cycle_duration":         30,
		"auto_carry_forward":     true,
		"budget_alert_threshold": 80,
		"notifications_enabled":  true,
		"theme":                  "system",
		"date_format":            "DD-MM-YYYY",
	})
	if err != nil {
		return models.UserSetting{}, err
	}

	setting := models.UserSetting{
		UserID:   userID,
		Currency: "INR",
		Timezone: "Asia/Kolkata",
		Settings: defaults,
	}
	if err := r.db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "user_id"}},
		DoNothing: true,
	}).Create(&setting).Error; err != nil {
		return models.UserSetting{}, err
	}

	err = r.db.Where("user_id = ?", userID).Take(&setting).Error
	return setting, err
}
