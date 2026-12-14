package repository

import (
	"errors"
	"math"
	"time"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var (
	ErrTransactionNotFound             = errors.New("transaction not found")
	ErrInvalidTransaction              = errors.New("invalid transaction")
	ErrClosedCycleTransaction          = errors.New("transactions cannot be changed in a closed cycle")
	ErrTransactionCategoryTypeMismatch = errors.New("category type does not match transaction type")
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

func (r *TransactionRepository) CreateForUser(userID uint, transaction *models.Transaction) error {
	if transaction.Type != "income" && transaction.Type != "expense" && transaction.Type != "saving" {
		return ErrInvalidTransaction
	}
	if transaction.Amount <= 0 || transaction.AccountID == 0 || transaction.CategoryID == nil {
		return ErrInvalidTransaction
	}

	return r.db.Transaction(func(tx *gorm.DB) error {
		var cycle models.SalaryCycle
		cycleQuery := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("user_id = ?", userID)
		if transaction.CycleID == nil {
			cycleQuery = cycleQuery.Where("status = ?", models.SalaryCycleStatusActive)
		} else {
			cycleQuery = cycleQuery.Where("id = ?", *transaction.CycleID)
		}
		err := cycleQuery.Take(&cycle).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			if transaction.CycleID == nil {
				return ErrCycleNotActive
			}
			return ErrCycleNotFound
		}
		if err != nil {
			return err
		}
		if cycle.Status == models.SalaryCycleStatusClosed {
			return ErrClosedCycleTransaction
		}
		if cycle.Status != models.SalaryCycleStatusActive {
			return ErrCycleNotActive
		}

		var account models.Account
		err = tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ? AND id = ?", userID, transaction.AccountID).
			Take(&account).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrAccountNotFound
		}
		if err != nil {
			return err
		}

		var category models.Category
		err = tx.Where("user_id = ? AND id = ?", userID, *transaction.CategoryID).
			Take(&category).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCategoryNotFound
		}
		if err != nil {
			return err
		}
		if category.Type != transaction.Type {
			return ErrTransactionCategoryTypeMismatch
		}

		if transaction.Type == "income" {
			if account.Balance > math.MaxInt64-transaction.Amount {
				return ErrAccountBalanceOverflow
			}
			account.Balance += transaction.Amount
		} else {
			if account.Balance < transaction.Amount {
				return ErrInsufficientAccountFunds
			}
			account.Balance -= transaction.Amount
		}

		transaction.UserID = userID
		transaction.CycleID = &cycle.ID
		transaction.IsCycleSalary = false
		transaction.Account = account
		transaction.Category = category
		if err := tx.Save(&account).Error; err != nil {
			return err
		}
		return tx.Omit(clause.Associations).Create(transaction).Error
	})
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
