package models

import (
	"gorm.io/gorm"
	"time"
)

type SalaryCycle struct {
	gorm.Model
	UserID       uint      `gorm:"not null;index"`
	Name         string    `gorm:"size:100"`
	StartDate    time.Time `gorm:"type:date;not null"`
	EndDate      time.Time `gorm:"type:date;not null"`
	SalaryAmount int64     `gorm:"not null"`
	CarryForward int64     `gorm:"default:0"`
	Status       string    `gorm:"size:20;default:active;not null;index"`
	ClosedAt     *time.Time

	Allocations  []BudgetAllocation `gorm:"foreignKey:CycleID;references:ID"`
	Transactions []Transaction      `gorm:"foreignKey:CycleID;references:ID"`
	Summary      *CycleSummary      `gorm:"foreignKey:CycleID;references:ID"`
}
