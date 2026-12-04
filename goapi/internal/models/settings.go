package models

import "gorm.io/gorm"

type UserSetting struct {
    gorm.Model
    UserID   uint   `gorm:"uniqueIndex;not null"`
    Currency string `gorm:"size:3;default:INR"`
    Timezone string `gorm:"size:50;default:Asia/Kolkata"`
    Settings []byte `gorm:"type:jsonb"`
}