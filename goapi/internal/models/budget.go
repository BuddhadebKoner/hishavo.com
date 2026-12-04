package models

import "gorm.io/gorm"

type BudgetAllocation struct {
    gorm.Model
    UserID     uint
    CycleID    uint `gorm:"not null;index"`
    CategoryID uint `gorm:"not null"`
    Allocated  int64

    Cycle    SalaryCycle `gorm:"foreignKey:CycleID;references:ID"`
    Category Category    `gorm:"foreignKey:CategoryID;references:ID"`
}