package repository

import (
	"errors"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
)

var ErrCategoryNotFound = errors.New("category not found")

type CategoryRepository struct {
	db *gorm.DB
}

func NewCategoryRepository(db *gorm.DB) *CategoryRepository {
	return &CategoryRepository{db: db}
}

func (r *CategoryRepository) ListByUser(userID uint, categoryType string) ([]models.Category, error) {
	categories := make([]models.Category, 0)
	query := r.db.Where("user_id = ?", userID)
	if categoryType != "" {
		query = query.Where("type = ?", categoryType)
	}
	err := query.Order("parent_id ASC").Order("name ASC").Order("id ASC").Find(&categories).Error
	return categories, err
}
