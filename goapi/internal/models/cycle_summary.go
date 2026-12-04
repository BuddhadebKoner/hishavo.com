package models

import "gorm.io/gorm"

type CycleSummary struct {
    gorm.Model
    UserID         uint  `gorm:"not null;index"`
    CycleID        uint  `gorm:"uniqueIndex;not null"`
    TotalIncome    int64 `gorm:"not null"`
    TotalExpense   int64 `gorm:"not null"`
    TotalSavings   int64 `gorm:"not null"`
    ClosingBalance int64 `gorm:"not null"`
    CarryForward   int64 `gorm:"not null"`

    Cycle SalaryCycle
}