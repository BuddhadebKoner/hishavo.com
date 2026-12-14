package repository

import (
	"context"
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

func (r *SettingsRepository) UpdateForUser(ctx context.Context, userID uint, timezone string, preferences []byte) (models.UserSetting, error) {
	setting := models.UserSetting{
		UserID:   userID,
		Timezone: timezone,
		Settings: preferences,
	}
	updates := append(clause.AssignmentColumns([]string{"timezone", "updated_at"}), clause.Assignment{
		Column: clause.Column{Name: "settings"},
		Value: gorm.Expr(`CASE WHEN jsonb_typeof(user_settings.settings) = 'object'
			THEN user_settings.settings ELSE '{}'::jsonb END || EXCLUDED.settings`),
	})
	result := r.db.WithContext(ctx).Clauses(
		clause.OnConflict{
			Columns:   []clause.Column{{Name: "user_id"}},
			DoUpdates: updates,
			Where: clause.Where{Exprs: []clause.Expression{
				clause.Eq{Column: clause.Column{Table: clause.CurrentTable, Name: "deleted_at"}, Value: nil},
			}},
		},
		clause.Returning{Columns: []clause.Column{{Name: "currency"}}},
	).Create(&setting)
	if result.Error != nil {
		return models.UserSetting{}, result.Error
	}
	if result.RowsAffected == 0 {
		return models.UserSetting{}, gorm.ErrRecordNotFound
	}
	return setting, nil
}
