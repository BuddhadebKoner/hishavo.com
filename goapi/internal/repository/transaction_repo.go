package repository

import (
	"errors"
	"time"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
)

var (
	ErrTransactionNotFound    = errors.New("transaction not found")
	ErrInvalidTransaction     = errors.New("invalid transaction")
	ErrClosedCycleTransaction = errors.New("transactions cannot be changed in a closed cycle")
)

type TransactionFilters struct {
	CycleID    *uint
	AccountID  *uint
	CategoryID *uint
	Type       string
	FromDate   *time.Time
	ToDate     *time.Time
	Search     string
}

type TransactionRepository struct {
	db *gorm.DB
}

func NewTransactionRepository(db *gorm.DB) *TransactionRepository {
	return &TransactionRepository{db: db}
}

func (r *TransactionRepository) ListByUser(
	userID uint,
	filters TransactionFilters,
	limit, offset int,
) ([]models.Transaction, int64, error) {
	query := r.db.Model(&models.Transaction{}).Where("transactions.user_id = ?", userID)
	if filters.CycleID != nil {
		query = query.Where("transactions.cycle_id = ?", *filters.CycleID)
	}
	if filters.AccountID != nil {
		query = query.Where("transactions.account_id = ?", *filters.AccountID)
	}
	if filters.CategoryID != nil {
		query = query.Where("transactions.category_id = ?", *filters.CategoryID)
	}
	if filters.Type != "" {
		query = query.Where("transactions.type = ?", filters.Type)
	}
	if filters.FromDate != nil {
		query = query.Where("transactions.date >= ?", *filters.FromDate)
	}
	if filters.ToDate != nil {
		query = query.Where("transactions.date < ?", filters.ToDate.AddDate(0, 0, 1))
	}
	if filters.Search != "" {
		query = query.Where("transactions.note ILIKE ?", "%"+filters.Search+"%")
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	transactions := make([]models.Transaction, 0)
	err := query.
		Preload("Account", "user_id = ?", userID).
		Preload("Category", "user_id = ?", userID).
		Order("transactions.date DESC").
		Order("transactions.id DESC").
		Limit(limit).
		Offset(offset).
		Find(&transactions).Error
	return transactions, total, err
}

func (r *TransactionRepository) GetByUserID(userID, transactionID uint) (models.Transaction, error) {
	var transaction models.Transaction
	err := r.db.Preload("Account", "user_id = ?", userID).
		Preload("Category", "user_id = ?", userID).
		Where("user_id = ? AND id = ?", userID, transactionID).
		Take(&transaction).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return transaction, ErrTransactionNotFound
	}
	return transaction, err
}
