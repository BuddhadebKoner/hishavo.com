package models

import "gorm.io/gorm"

type User struct {
	gorm.Model
	Name     string `gorm:"size:100;not null"`
	Email    string `gorm:"size:255;uniqueIndex;not null"`
	Password string `gorm:"not null"` // Hashed password

	SalaryCycles []SalaryCycle
	Accounts     []Account
	Categories   []Category
	Transactions []Transaction
	Goals        []FinancialGoal
	Settings     UserSetting   `gorm:"foreignKey:UserID"`
	Sessions     []UserSession `gorm:"foreignKey:UserID"`
}
