package repository

import (
	"buddhadeb/goapi/internal/models"
)

type CycleDayActivity struct {
	Day      string `json:"day"`
	Expenses int64  `json:"expenses"`
	Savings  int64  `json:"savings"`
}

func (r *CycleRepository) ListDailyActivity(userID, cycleID uint, timezone string) ([]CycleDayActivity, error) {
	if err := r.checkActivityCycle(userID, cycleID); err != nil {
		return nil, err
	}

	days := make([]CycleDayActivity, 0)
	err := r.db.Model(&models.Transaction{}).
		Select(`TO_CHAR(timezone(?, date), 'YYYY-MM-DD') AS day,
			COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0) AS expenses,
			COALESCE(SUM(amount) FILTER (WHERE type = 'saving'), 0) AS savings`, timezone).
		Where("user_id = ? AND cycle_id = ? AND type IN ?", userID, cycleID, []string{"expense", "saving"}).
		Where("date <= statement_timestamp()").
		Group("day").
		Order("day").
		Scan(&days).Error
	return days, err
}

type CycleCategoryBudget struct {
	CategoryID   *uint  `json:"category_id"`
	CategoryName string `json:"category_name"`
	Allocated    int64  `json:"allocated"`
	Expenses     int64  `json:"expenses"`
	Savings      int64  `json:"savings"`
}

func (r *CycleRepository) ListCategoryBudgets(userID, cycleID uint) ([]CycleCategoryBudget, error) {
	if err := r.checkActivityCycle(userID, cycleID); err != nil {
		return nil, err
	}

	rows := make([]CycleCategoryBudget, 0)
	err := r.db.Raw(`WITH budget_entries AS (
		SELECT category_id, allocated, 0 AS expenses, 0 AS savings
		FROM budget_allocations
		WHERE user_id = ? AND cycle_id = ? AND deleted_at IS NULL
		UNION ALL
		SELECT category_id, 0,
			CASE WHEN type = 'expense' THEN amount ELSE 0 END,
			CASE WHEN type = 'saving' THEN amount ELSE 0 END
		FROM transactions
		WHERE user_id = ? AND cycle_id = ? AND deleted_at IS NULL
			AND type IN ('expense', 'saving') AND date <= statement_timestamp()
	)
	SELECT entries.category_id, COALESCE(categories.name, '') AS category_name,
		SUM(entries.allocated) AS allocated, SUM(entries.expenses) AS expenses, SUM(entries.savings) AS savings
	FROM budget_entries AS entries
	LEFT JOIN categories ON categories.id = entries.category_id AND categories.user_id = ?
	GROUP BY entries.category_id, categories.name
	HAVING SUM(entries.allocated) <> 0 OR SUM(entries.expenses) <> 0 OR SUM(entries.savings) <> 0
	ORDER BY categories.name, entries.category_id`, userID, cycleID, userID, cycleID, userID).Scan(&rows).Error
	return rows, err
}

func (r *CycleRepository) checkActivityCycle(userID, cycleID uint) error {
	var ownedCycles int64
	if err := r.db.Model(&models.SalaryCycle{}).
		Where("id = ? AND user_id = ?", cycleID, userID).Count(&ownedCycles).Error; err != nil {
		return err
	}
	if ownedCycles == 0 {
		return ErrCycleNotFound
	}
	return nil
}
