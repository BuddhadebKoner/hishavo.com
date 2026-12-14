package repository

import (
	"database/sql"
	"errors"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var ErrAllocationExceedsBudget = errors.New("allocation exceeds the unallocated budget")

type CycleAllocation struct {
	CategoryID uint
	Allocated  int64
}

func (r *CycleRepository) ListAllocations(userID, cycleID uint) ([]CycleAllocation, CycleMetrics, error) {
	allocations := make([]CycleAllocation, 0)
	var metrics CycleMetrics
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var cycle models.SalaryCycle
		err := tx.Where("user_id = ? AND id = ?", userID, cycleID).Take(&cycle).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCycleNotFound
		}
		if err != nil {
			return err
		}

		metrics, err = r.metricsForCycleWithDB(tx, userID, cycle)
		if err != nil {
			return err
		}
		return tx.Model(&models.BudgetAllocation{}).
			Select("category_id, SUM(allocated) AS allocated").
			Where("user_id = ? AND cycle_id = ?", userID, cycleID).
			Group("category_id").
			Order("category_id").
			Scan(&allocations).Error
	}, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	return allocations, metrics, err
}

func (r *CycleRepository) SetAllocation(userID, cycleID uint, allocation CycleAllocation) (CycleMetrics, error) {
	var metrics CycleMetrics
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var cycle models.SalaryCycle
		// Share the cycle lock with income recording and cycle closure.
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ? AND id = ?", userID, cycleID).Take(&cycle).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCycleNotFound
		}
		if err != nil {
			return err
		}
		if cycle.Status != models.SalaryCycleStatusActive {
			return ErrCycleNotActive
		}

		var category models.Category
		categoryQuery := tx.Where("user_id = ? AND id = ?", userID, allocation.CategoryID)
		if allocation.Allocated == 0 {
			categoryQuery = categoryQuery.Unscoped()
		}
		err = categoryQuery.Take(&category).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCategoryNotFound
		}
		if err != nil {
			return err
		}
		var existing []models.BudgetAllocation
		if err := tx.Where("user_id = ? AND cycle_id = ? AND category_id = ?", userID, cycleID, category.ID).
			Order("id").Find(&existing).Error; err != nil {
			return err
		}
		metrics, err = r.metricsForCycleWithDB(tx, userID, cycle)
		if err != nil {
			return err
		}
		var previous int64
		for _, row := range existing {
			previous += row.Allocated
		}
		change := allocation.Allocated - previous
		if change > 0 && change > metrics.Unallocated {
			return ErrAllocationExceedsBudget
		}

		if allocation.Allocated > 0 {
			if len(existing) == 0 {
				row := models.BudgetAllocation{
					UserID: userID, CycleID: cycleID, CategoryID: category.ID, Allocated: allocation.Allocated,
				}
				if err := tx.Create(&row).Error; err != nil {
					return err
				}
			} else {
				if err := tx.Model(&existing[0]).Update("allocated", allocation.Allocated).Error; err != nil {
					return err
				}
				existing = existing[1:]
			}
		}
		if len(existing) > 0 {
			if err := tx.Delete(&existing).Error; err != nil {
				return err
			}
		}

		metrics.TotalAllocated += change
		metrics.Unallocated -= change
		return nil
	})
	return metrics, err
}
