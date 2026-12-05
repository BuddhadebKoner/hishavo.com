package models

import (
	"gorm.io/gorm"
	"time"
)

type Transaction struct {
	gorm.Model
	UserID            uint  `gorm:"not null;index"`
	CycleID           *uint `gorm:"index"`
	AccountID         uint  `gorm:"not null;index"`
	CategoryID        *uint
	Type              string    `gorm:"size:20;not null;index"`
	Amount            int64     `gorm:"not null"`
	Note              string    `gorm:"size:500"`
	Date              time.Time `gorm:"not null;index"`
	TransferID        *string   `gorm:"size:36;index"`
	TransferDirection string    `gorm:"size:3"`
	IsCycleSalary     bool      `gorm:"not null;default:false;index"`

	Cycle    SalaryCycle `gorm:"foreignKey:CycleID;references:ID"`
	Account  Account     `gorm:"foreignKey:AccountID;references:ID"`
	Category Category    `gorm:"foreignKey:CategoryID;references:ID"`
}
