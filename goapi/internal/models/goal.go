package models

import (
	"gorm.io/gorm"
	"time"
)

type FinancialGoal struct {
	gorm.Model
	UserID        uint   `gorm:"not null;index"`
	Name          string `gorm:"size:150;not null"`
	Target        int64  `gorm:"not null"`
	CurrentAmount int64  `gorm:"default:0"`
	TargetDate    *time.Time
	Status        string `gorm:"size:20;default:active"`

	Contributions []GoalContribution `gorm:"foreignKey:GoalID;references:ID"`
}

type GoalContribution struct {
	gorm.Model
	GoalID uint   `gorm:"not null;index"`
	UserID uint   `gorm:"not null;index"`
	Amount int64  `gorm:"not null"`
	Type   string `gorm:"size:20;not null"` // deposit, withdrawal
	Note   string `gorm:"size:255"`

	Goal FinancialGoal
}
