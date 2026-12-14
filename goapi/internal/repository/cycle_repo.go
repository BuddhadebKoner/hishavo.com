package repository

import (
	"errors"
	"time"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var (
	ErrActiveCycleExists              = errors.New("an active salary cycle already exists")
	ErrCycleNotFound                  = errors.New("salary cycle not found")
	ErrCycleNotEditable               = errors.New("salary cycle is not editable")
	ErrCycleNotActive                 = errors.New("salary cycle is not active")
	ErrInvalidCycleDates              = errors.New("cycle end date must be after start date")
	ErrCycleSalaryTransactionNotFound = errors.New("salary transaction not found for cycle")
)

type CycleUpdate struct {
	Name         *string
	StartDate    *time.Time
	EndDate      *time.Time
	SalaryAmount *int64
}

type CycleMetrics struct {
	TotalIncome          int64
	TotalExpense         int64
	SavingsContributions int64
	SpentToDate          int64
	TotalAllocated       int64
	Unallocated          int64
}

type CycleCloseResult struct {
	Cycle     models.SalaryCycle
	Summary   models.CycleSummary
	NextCycle *models.SalaryCycle
}

type CycleRepository struct {
	db *gorm.DB
}

func NewCycleRepository(db *gorm.DB) *CycleRepository {
	return &CycleRepository{db: db}
}

func (r *CycleRepository) ListByUser(userID uint, status string, limit, offset int) ([]models.SalaryCycle, int64, error) {
	query := r.db.Model(&models.SalaryCycle{}).Where("user_id = ?", userID)
	if status != "" {
		query = query.Where("status = ?", status)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	cycles := make([]models.SalaryCycle, 0)
	if status == models.SalaryCycleStatusClosed {
		query = query.Preload("Summary", "user_id = ?", userID)
	}
	err := query.
		Order("start_date DESC").
		Order("id DESC").
		Limit(limit).
		Offset(offset).
		Find(&cycles).Error
	if err != nil {
		return nil, 0, err
	}
	return cycles, total, nil
}

func (r *CycleRepository) CreateActive(cycle *models.SalaryCycle, accountID uint) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// Serialize cycle creation per user so concurrent requests cannot both pass the active-cycle check.
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", int64(cycle.UserID)).Error; err != nil {
			return err
		}

		var activeCount int64
		if err := tx.Model(&models.SalaryCycle{}).
			Where("user_id = ? AND status = ?", cycle.UserID, models.SalaryCycleStatusActive).
			Count(&activeCount).Error; err != nil {
			return err
		}
		if activeCount > 0 {
			return ErrActiveCycleExists
		}

		cycle.AccountID = &accountID
		cycle.Status = models.SalaryCycleStatusActive
		if err := tx.Create(cycle).Error; err != nil {
			return err
		}
		return r.creditCycleSalary(tx, *cycle)
	})
}

func (r *CycleRepository) GetActiveByUser(userID uint) (models.SalaryCycle, CycleMetrics, error) {
	var cycle models.SalaryCycle
	err := r.db.Preload("Summary").
		Where("user_id = ? AND status = ?", userID, models.SalaryCycleStatusActive).
		Take(&cycle).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return cycle, CycleMetrics{}, ErrCycleNotFound
		}
		return cycle, CycleMetrics{}, err
	}

	metrics, err := r.metricsForCycle(userID, cycle)
	return cycle, metrics, err
}

func (r *CycleRepository) GetByUserID(userID, cycleID uint) (models.SalaryCycle, CycleMetrics, error) {
	var cycle models.SalaryCycle
	err := r.db.Preload("Summary").
		Where("user_id = ? AND id = ?", userID, cycleID).
		Take(&cycle).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return cycle, CycleMetrics{}, ErrCycleNotFound
		}
		return cycle, CycleMetrics{}, err
	}

	metrics, err := r.metricsForCycle(userID, cycle)
	return cycle, metrics, err
}

func (r *CycleRepository) UpdateByUserID(userID, cycleID uint, update CycleUpdate) (models.SalaryCycle, error) {
	var cycle models.SalaryCycle
	err := r.db.Transaction(func(tx *gorm.DB) error {
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ? AND id = ?", userID, cycleID).
			Take(&cycle).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCycleNotFound
		}
		if err != nil {
			return err
		}
		if cycle.Status != models.SalaryCycleStatusActive && cycle.Status != models.SalaryCycleStatusDraft {
			return ErrCycleNotEditable
		}

		oldSalaryAmount := cycle.SalaryAmount
		if update.Name != nil {
			cycle.Name = *update.Name
		}
		if update.StartDate != nil {
			cycle.StartDate = *update.StartDate
		}
		if update.EndDate != nil {
			cycle.EndDate = *update.EndDate
		}
		if update.SalaryAmount != nil {
			cycle.SalaryAmount = *update.SalaryAmount
		}
		if !cycle.EndDate.After(cycle.StartDate) {
			return ErrInvalidCycleDates
		}
		if update.SalaryAmount != nil && cycle.AccountID != nil && cycle.SalaryAmount != oldSalaryAmount {
			if err := r.updateCycleSalaryAmount(tx, cycle, oldSalaryAmount); err != nil {
				return err
			}
		}

		return tx.Save(&cycle).Error
	})
	return cycle, err
}

func (r *CycleRepository) CloseByUserID(
	userID, cycleID uint,
	carryForward bool,
	nextCycle *models.SalaryCycle,
) (CycleCloseResult, error) {
	var result CycleCloseResult
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", int64(userID)).Error; err != nil {
			return err
		}

		var cycle models.SalaryCycle
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ? AND id = ? AND status = ?", userID, cycleID, models.SalaryCycleStatusActive).
			Take(&cycle).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			var exists int64
			if countErr := tx.Model(&models.SalaryCycle{}).
				Where("user_id = ? AND id = ?", userID, cycleID).
				Count(&exists).Error; countErr != nil {
				return countErr
			}
			if exists == 0 {
				return ErrCycleNotFound
			}
			return ErrCycleNotActive
		}
		if err != nil {
			return err
		}

		metrics, err := r.metricsForCycleWithDB(tx, userID, cycle)
		if err != nil {
			return err
		}
		netSavings := metrics.TotalIncome - metrics.TotalExpense
		closingBalance := netSavings - metrics.SavingsContributions
		carryForwardAmount := int64(0)
		if carryForward {
			carryForwardAmount = closingBalance
		}

		summary := models.CycleSummary{
			UserID:         userID,
			CycleID:        cycle.ID,
			TotalIncome:    metrics.TotalIncome,
			TotalExpense:   metrics.TotalExpense,
			TotalSavings:   netSavings,
			ClosingBalance: closingBalance,
			CarryForward:   carryForwardAmount,
		}
		if err := tx.Create(&summary).Error; err != nil {
			return err
		}

		closedAt := time.Now().UTC()
		cycle.Status = models.SalaryCycleStatusClosed
		cycle.ClosedAt = &closedAt
		if err := tx.Save(&cycle).Error; err != nil {
			return err
		}

		if nextCycle != nil {
			var activeCount int64
			if err := tx.Model(&models.SalaryCycle{}).
				Where("user_id = ? AND status = ?", userID, models.SalaryCycleStatusActive).
				Count(&activeCount).Error; err != nil {
				return err
			}
			if activeCount > 0 {
				return ErrActiveCycleExists
			}

			nextCycle.UserID = userID
			nextCycle.Status = models.SalaryCycleStatusActive
			nextCycle.CarryForward = carryForwardAmount
			if nextCycle.AccountID == nil {
				return ErrAccountNotFound
			}
			if err := tx.Create(nextCycle).Error; err != nil {
				return err
			}
			if err := r.creditCycleSalary(tx, *nextCycle); err != nil {
				return err
			}
		}

		result = CycleCloseResult{Cycle: cycle, Summary: summary, NextCycle: nextCycle}
		return nil
	})
	return result, err
}

func (r *CycleRepository) metricsForCycle(userID uint, cycle models.SalaryCycle) (CycleMetrics, error) {
	return r.metricsForCycleWithDB(r.db, userID, cycle)
}

func (r *CycleRepository) metricsForCycleWithDB(db *gorm.DB, userID uint, cycle models.SalaryCycle) (CycleMetrics, error) {
	var incomeTransactions int64
	if err := db.Model(&models.Transaction{}).
		Select("COALESCE(SUM(amount), 0)").
		Where("user_id = ? AND cycle_id = ? AND type = ? AND is_cycle_salary = ?", userID, cycle.ID, "income", false).
		Scan(&incomeTransactions).Error; err != nil {
		return CycleMetrics{}, err
	}

	var outflows struct {
		Expenses    int64
		Savings     int64
		SpentToDate int64
	}
	if err := db.Model(&models.Transaction{}).
		Select(`COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0) AS expenses,
			COALESCE(SUM(amount) FILTER (WHERE type = 'saving'), 0) AS savings,
			COALESCE(SUM(amount) FILTER (WHERE date <= statement_timestamp()), 0) AS spent_to_date`).
		Where("user_id = ? AND cycle_id = ? AND type IN ?", userID, cycle.ID, []string{"expense", "saving"}).
		Scan(&outflows).Error; err != nil {
		return CycleMetrics{}, err
	}

	var totalAllocated int64
	if err := db.Model(&models.BudgetAllocation{}).
		Select("COALESCE(SUM(allocated), 0)").
		Where("user_id = ? AND cycle_id = ?", userID, cycle.ID).
		Scan(&totalAllocated).Error; err != nil {
		return CycleMetrics{}, err
	}

	totalIncome := cycle.SalaryAmount + cycle.CarryForward + incomeTransactions
	return CycleMetrics{
		TotalIncome:          totalIncome,
		TotalExpense:         outflows.Expenses,
		SavingsContributions: outflows.Savings,
		SpentToDate:          outflows.SpentToDate,
		TotalAllocated:       totalAllocated,
		Unallocated:          totalIncome - totalAllocated,
	}, nil
}

func (r *CycleRepository) creditCycleSalary(tx *gorm.DB, cycle models.SalaryCycle) error {
	if cycle.AccountID == nil {
		return ErrAccountNotFound
	}

	var account models.Account
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("user_id = ? AND id = ?", cycle.UserID, *cycle.AccountID).
		Take(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrAccountNotFound
	}
	if err != nil {
		return err
	}

	maxInt64 := int64(^uint64(0) >> 1)
	if account.Balance > maxInt64-cycle.SalaryAmount {
		return ErrAccountBalanceOverflow
	}
	account.Balance += cycle.SalaryAmount
	if err := tx.Save(&account).Error; err != nil {
		return err
	}

	cycleID := cycle.ID
	return tx.Create(&models.Transaction{
		UserID:        cycle.UserID,
		CycleID:       &cycleID,
		AccountID:     *cycle.AccountID,
		Type:          "income",
		Amount:        cycle.SalaryAmount,
		Note:          "Salary income",
		Date:          cycle.StartDate,
		IsCycleSalary: true,
	}).Error
}

func (r *CycleRepository) updateCycleSalaryAmount(
	tx *gorm.DB,
	cycle models.SalaryCycle,
	oldAmount int64,
) error {
	if cycle.AccountID == nil {
		return nil
	}

	var transaction models.Transaction
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where(
			"user_id = ? AND cycle_id = ? AND account_id = ? AND is_cycle_salary = ?",
			cycle.UserID,
			cycle.ID,
			*cycle.AccountID,
			true,
		).
		Take(&transaction).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCycleSalaryTransactionNotFound
		}
		return err
	}

	delta := cycle.SalaryAmount - oldAmount
	var account models.Account
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("user_id = ? AND id = ?", cycle.UserID, *cycle.AccountID).
		Take(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrAccountNotFound
	}
	if err != nil {
		return err
	}
	maxInt64 := int64(^uint64(0) >> 1)
	if delta > 0 && account.Balance > maxInt64-delta {
		return ErrAccountBalanceOverflow
	}
	if delta < 0 && account.Balance < -delta {
		return ErrInsufficientAccountFunds
	}

	account.Balance += delta
	transaction.Amount = cycle.SalaryAmount
	if err := tx.Save(&account).Error; err != nil {
		return err
	}
	return tx.Save(&transaction).Error
}
