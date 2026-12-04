package models

import "time"

type UserSession struct {
	ID               uint      `gorm:"primaryKey"`
	UserID           uint      `gorm:"not null;index"`
	RefreshTokenHash string    `gorm:"size:64;uniqueIndex;not null"`
	ExpiresAt        time.Time `gorm:"not null;index"`
	RevokedAt        *time.Time
	LastUsedAt       *time.Time
	CreatedAt        time.Time
	User             User `gorm:"foreignKey:UserID"`
}
