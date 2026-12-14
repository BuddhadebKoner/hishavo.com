package repository

import (
	"errors"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
)

var ErrCategoryNotFound = errors.New("category not found")
var ErrCategoryParentNotFound = errors.New("parent category not found")
var ErrCategoryParentInvalid = errors.New("parent category must be a top-level category of the same type")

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

func (r *CategoryRepository) CreateForUser(userID uint, category *models.Category) error {
	if category.ParentID != nil {
		var parent models.Category
		err := r.db.Where("user_id = ? AND id = ?", userID, *category.ParentID).Take(&parent).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCategoryParentNotFound
		}
		if err != nil {
			return err
		}
		if parent.ParentID != nil || parent.Type != category.Type {
			return ErrCategoryParentInvalid
		}
	}

	category.UserID = userID
	category.IsDefault = false
	return r.db.Create(category).Error
}
