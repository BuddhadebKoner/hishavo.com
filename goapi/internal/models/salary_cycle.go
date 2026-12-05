package models

import (
	"time"

	"gorm.io/gorm"
)

const (
	SalaryCycleStatusActive = "active"
	SalaryCycleStatusClosed = "closed"
	SalaryCycleStatusDraft  = "draft"
)

type SalaryCycle struct {
	gorm.Model
	UserID       uint      `gorm:"not null;index"`
	AccountID    *uint     `gorm:"index"`
	Name         string    `gorm:"size:100"`
	StartDate    time.Time `gorm:"type:date;not null"`
	EndDate      time.Time `gorm:"type:date;not null"`
	SalaryAmount int64     `gorm:"not null"`
	CarryForward int64     `gorm:"default:0"`
	Status       string    `gorm:"size:20;default:active;not null;index"`
	ClosedAt     *time.Time

	Account      Account            `gorm:"foreignKey:AccountID;references:ID"`
	Allocations  []BudgetAllocation `gorm:"foreignKey:CycleID;references:ID"`
	Transactions []Transaction      `gorm:"foreignKey:CycleID;references:ID"`
	Summary      *CycleSummary      `gorm:"foreignKey:CycleID;references:ID"`
}
