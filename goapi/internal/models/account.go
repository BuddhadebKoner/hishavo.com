package models

import "gorm.io/gorm"

type Account struct {
    gorm.Model
    UserID   uint   `gorm:"not null;index"`
    Name     string `gorm:"size:100;not null"`
    Type     string `gorm:"size:30;not null"`
    Balance  int64  `gorm:"not null;default:0"`
    Currency string `gorm:"size:3;default:INR"`

    Transactions []Transaction
}