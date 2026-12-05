package repository

import (
	"errors"
	"math"
	"time"

	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/pkg/utils"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var (
	ErrAccountNotFound          = errors.New("account not found")
	ErrInsufficientAccountFunds = errors.New("account does not have enough funds")
	ErrAccountBalanceOverflow   = errors.New("account balance exceeds supported amount")
	ErrInvalidAccountTransfer   = errors.New("invalid account transfer")
)

type AccountSummary struct {
	TotalBalance  int64
	TotalAccounts int64
}

type AccountTransaction struct {
	Transaction             models.Transaction
	CounterpartyAccountID   *uint
	CounterpartyAccountName *string
}

type AccountRepository struct {
	db *gorm.DB
}

func NewAccountRepository(db *gorm.DB) *AccountRepository {
	return &AccountRepository{db: db}
}

func (r *AccountRepository) ListByUser(userID uint) ([]models.Account, AccountSummary, error) {
	accounts := make([]models.Account, 0)
	if err := r.db.Where("user_id = ?", userID).
		Order("created_at ASC").
		Order("id ASC").
		Find(&accounts).Error; err != nil {
		return nil, AccountSummary{}, err
	}

	summary := AccountSummary{TotalAccounts: int64(len(accounts))}
	for _, account := range accounts {
		if account.Balance > 0 && summary.TotalBalance > math.MaxInt64-account.Balance {
			return nil, AccountSummary{}, ErrAccountBalanceOverflow
		}
		summary.TotalBalance += account.Balance
	}
	return accounts, summary, nil
}

func (r *AccountRepository) GetByUserID(userID, accountID uint) (models.Account, error) {
	var account models.Account
	err := r.db.Where("user_id = ? AND id = ?", userID, accountID).Take(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return account, ErrAccountNotFound
	}
	return account, err
}

func (r *AccountRepository) CreateForUser(userID uint, account *models.Account, openingBalance int64) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		account.UserID = userID
		account.Balance = openingBalance
		if err := tx.Create(account).Error; err != nil {
			return err
		}
		if openingBalance == 0 {
			return nil
		}

		now := time.Now().UTC()
		return tx.Create(&models.Transaction{
			UserID:    userID,
			AccountID: account.ID,
			Type:      "opening_balance",
			Amount:    openingBalance,
			Note:      "Opening balance",
			Date:      now,
		}).Error
	})
}

func (r *AccountRepository) Transfer(
	userID, fromAccountID, toAccountID uint,
	amount int64,
	note string,
	date time.Time,
) (string, models.Account, models.Account, models.Transaction, models.Transaction, error) {
	var transferID string
	var fromAccount, toAccount models.Account
	var debit, credit models.Transaction

	if fromAccountID == 0 || toAccountID == 0 || fromAccountID == toAccountID || amount <= 0 {
		return "", fromAccount, toAccount, debit, credit, ErrInvalidAccountTransfer
	}

	err := r.db.Transaction(func(tx *gorm.DB) error {
		accounts := make([]models.Account, 0, 2)
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ? AND id IN ?", userID, []uint{fromAccountID, toAccountID}).
			Order("id ASC").
			Find(&accounts).Error; err != nil {
			return err
		}
		accountByID := make(map[uint]models.Account, len(accounts))
		for _, account := range accounts {
			accountByID[account.ID] = account
		}
		var found bool
		fromAccount, found = accountByID[fromAccountID]
		if !found {
			return ErrAccountNotFound
		}
		toAccount, found = accountByID[toAccountID]
		if !found {
			return ErrAccountNotFound
		}
		if fromAccount.Balance < amount {
			return ErrInsufficientAccountFunds
		}
		if toAccount.Balance > math.MaxInt64-amount {
			return ErrAccountBalanceOverflow
		}
		generatedID, err := utils.NewTransferID()
		if err != nil {
			return err
		}
		transferID = generatedID

		fromAccount.Balance -= amount
		toAccount.Balance += amount
		if err := tx.Save(&fromAccount).Error; err != nil {
			return err
		}
		if err := tx.Save(&toAccount).Error; err != nil {
			return err
		}

		debit = models.Transaction{
			UserID:            userID,
			AccountID:         fromAccountID,
			Type:              "transfer",
			Amount:            amount,
			Note:              note,
			Date:              date,
			TransferID:        &transferID,
			TransferDirection: "out",
		}
		credit = models.Transaction{
			UserID:            userID,
			AccountID:         toAccountID,
			Type:              "transfer",
			Amount:            amount,
			Note:              note,
			Date:              date,
			TransferID:        &transferID,
			TransferDirection: "in",
		}
		if err := tx.Create(&debit).Error; err != nil {
			return err
		}
		return tx.Create(&credit).Error
	})
	return transferID, fromAccount, toAccount, debit, credit, err
}

func (r *AccountRepository) TransactionsByAccount(
	userID, accountID uint,
	limit, offset int,
) ([]AccountTransaction, int64, error) {
	if _, err := r.GetByUserID(userID, accountID); err != nil {
		return nil, 0, err
	}
	query := r.db.Model(&models.Transaction{}).Where("user_id = ? AND account_id = ?", userID, accountID)
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	transactions := make([]models.Transaction, 0)
	err := query.Order("date DESC").Order("id DESC").
		Limit(limit).Offset(offset).Find(&transactions).Error
	if err != nil {
		return nil, 0, err
	}

	transferIDs := make([]string, 0)
	for _, transaction := range transactions {
		if transaction.TransferID != nil {
			transferIDs = append(transferIDs, *transaction.TransferID)
		}
	}
	counterparties := make(map[string]models.Transaction, len(transferIDs))
	if len(transferIDs) > 0 {
		var pairedTransactions []models.Transaction
		if err := r.db.Preload("Account").
			Where("user_id = ? AND transfer_id IN ? AND account_id <> ?", userID, transferIDs, accountID).
			Find(&pairedTransactions).Error; err != nil {
			return nil, 0, err
		}
		for _, transaction := range pairedTransactions {
			if transaction.TransferID != nil {
				counterparties[*transaction.TransferID] = transaction
			}
		}
	}

	result := make([]AccountTransaction, 0, len(transactions))
	for _, transaction := range transactions {
		item := AccountTransaction{Transaction: transaction}
		if transaction.TransferID != nil {
			if counterpart, ok := counterparties[*transaction.TransferID]; ok {
				accountID := counterpart.AccountID
				accountName := counterpart.Account.Name
				item.CounterpartyAccountID = &accountID
				item.CounterpartyAccountName = &accountName
			}
		}
		result = append(result, item)
	}
	return result, total, nil
}
