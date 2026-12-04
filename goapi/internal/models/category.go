package models

import "gorm.io/gorm"

type Category struct {
    gorm.Model
    UserID    uint   `gorm:"not null;index"`
    Name      string `gorm:"size:100;not null"`
    Type      string `gorm:"size:20;not null;index"`
    ParentID  *uint
    Icon      string `gorm:"size:100"`
    Color     string `gorm:"size:20"`
    IsDefault bool   `gorm:"default:false"`

    Allocations  []BudgetAllocation
    Transactions []Transaction
}