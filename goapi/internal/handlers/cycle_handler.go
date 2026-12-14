package handlers

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"

	"github.com/go-chi/chi/v5"
)

const (
	defaultCyclePage    = 1
	defaultCyclePerPage = 20
	maxCyclePerPage     = 100
)

type cycleRepository interface {
	ListByUser(userID uint, status string, limit, offset int) ([]models.SalaryCycle, int64, error)
	CreateActive(cycle *models.SalaryCycle, accountID uint) error
	GetActiveByUser(userID uint) (models.SalaryCycle, repository.CycleMetrics, error)
	GetByUserID(userID, cycleID uint) (models.SalaryCycle, repository.CycleMetrics, error)
	ListAllocations(userID, cycleID uint) ([]repository.CycleAllocation, repository.CycleMetrics, error)
	ListDailyActivity(userID, cycleID uint, timezone string) ([]repository.CycleDayActivity, error)
	ListCategoryBudgets(userID, cycleID uint) ([]repository.CycleCategoryBudget, error)
	SetAllocation(userID, cycleID uint, allocation repository.CycleAllocation) (repository.CycleMetrics, error)
	UpdateByUserID(userID, cycleID uint, update repository.CycleUpdate) (models.SalaryCycle, error)
	CloseByUserID(userID, cycleID uint, carryForward bool, nextCycle *models.SalaryCycle) (repository.CycleCloseResult, error)
}

type CycleHandler struct {
	cycleRepo cycleRepository
}

func NewCycleHandler(cycleRepo cycleRepository) *CycleHandler {
	return &CycleHandler{cycleRepo: cycleRepo}
}

type salaryCycleResponse struct {
	ID           uint       `json:"id"`
	AccountID    *uint      `json:"account_id"`
	Name         string     `json:"name"`
	StartDate    string     `json:"start_date"`
	EndDate      string     `json:"end_date"`
	SalaryAmount int64      `json:"salary_amount"`
	CarryForward int64      `json:"carry_forward"`
	Status       string     `json:"status"`
	ClosedAt     *time.Time `json:"closed_at"`
}

type cycleSummaryResponse struct {
	TotalIncome    int64 `json:"total_income"`
	TotalExpense   int64 `json:"total_expense"`
	TotalSavings   int64 `json:"total_savings"`
	ClosingBalance int64 `json:"closing_balance"`
	CarryForward   int64 `json:"carry_forward"`
}

type salaryCycleListItem struct {
	salaryCycleResponse
	Summary *cycleSummaryResponse `json:"summary,omitempty"`
}

type salaryCycleDetailsResponse struct {
	salaryCycleResponse
	TotalIncome          int64                 `json:"total_income"`
	TotalExpense         int64                 `json:"total_expense"`
	SavingsContributions int64                 `json:"savings_contributions,omitempty"`
	SpentToDate          int64                 `json:"spent_to_date"`
	TotalAllocated       int64                 `json:"total_allocated"`
	Unallocated          int64                 `json:"unallocated"`
	ElapsedDays          int                   `json:"elapsed_days"`
	RemainingDays        int                   `json:"remaining_days"`
	Progress             int                   `json:"progress_percent"`
	Summary              *cycleSummaryResponse `json:"summary,omitempty"`
}

type cycleCloseResponse struct {
	ClosedCycle struct {
		ID      uint                 `json:"id"`
		Status  string               `json:"status"`
		Summary cycleSummaryResponse `json:"summary"`
	} `json:"closed_cycle"`
	NextCycle *salaryCycleResponse `json:"next_cycle"`
}

func (h *CycleHandler) List(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	query := r.URL.Query()
	status := query.Get("status")
	if status != "" && status != models.SalaryCycleStatusActive &&
		status != models.SalaryCycleStatusClosed && status != models.SalaryCycleStatusDraft {
		writeErrorResponse(w, http.StatusBadRequest, "status must be active, closed, or draft")
		return
	}

	page, err := parsePositiveQueryInt(query.Get("page"), defaultCyclePage)
	if err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "page must be a positive integer")
		return
	}
	perPage, err := parsePositiveQueryInt(query.Get("per_page"), defaultCyclePerPage)
	if err != nil || perPage > maxCyclePerPage {
		writeErrorResponse(w, http.StatusBadRequest, "per_page must be between 1 and 100")
		return
	}

	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/perPage {
		writeErrorResponse(w, http.StatusBadRequest, "page is too large")
		return
	}
	offset := (page - 1) * perPage
	cycles, total, err := h.cycleRepo.ListByUser(principal.UserID, status, perPage, offset)
	if err != nil {
		log.Printf("failed to list salary cycles for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load salary cycles")
		return
	}

	data := make([]salaryCycleListItem, 0, len(cycles))
	for _, cycle := range cycles {
		item := salaryCycleListItem{salaryCycleResponse: cycleResponse(cycle)}
		if cycle.Summary != nil {
			summary := cycleSummaryFromModel(*cycle.Summary)
			item.Summary = &summary
		}
		data = append(data, item)
	}
	meta := struct {
		Total   int64 `json:"total"`
		Page    int   `json:"page"`
		PerPage int   `json:"per_page"`
	}{
		Total: total, Page: page, PerPage: perPage,
	}
	if err := utils.WritePaginatedResponse(w, http.StatusOK, "success", "salary cycles loaded", data, meta); err != nil {
		log.Printf("failed to write salary cycle list response: %v", err)
	}
}

func (h *CycleHandler) Create(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	var request struct {
		Name         string `json:"name"`
		StartDate    string `json:"start_date"`
		EndDate      string `json:"end_date"`
		SalaryAmount int64  `json:"salary_amount"`
		AccountID    uint   `json:"account_id"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		writeErrorResponse(w, http.StatusBadRequest, "request body must contain one JSON object")
		return
	}

	request.Name = strings.TrimSpace(request.Name)
	if request.Name == "" || len([]rune(request.Name)) > 100 {
		writeErrorResponse(w, http.StatusBadRequest, "name is required and must be at most 100 characters")
		return
	}
	if request.SalaryAmount <= 0 {
		writeErrorResponse(w, http.StatusBadRequest, "salary_amount must be greater than zero (in paise)")
		return
	}
	if request.AccountID == 0 {
		writeErrorResponse(w, http.StatusBadRequest, "account_id is required")
		return
	}

	startDate, err := time.Parse("2006-01-02", request.StartDate)
	if err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "start_date must use YYYY-MM-DD format")
		return
	}
	endDate, err := time.Parse("2006-01-02", request.EndDate)
	if err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "end_date must use YYYY-MM-DD format")
		return
	}
	if !endDate.After(startDate) {
		writeErrorResponse(w, http.StatusBadRequest, "end_date must be after start_date")
		return
	}

	cycle := &models.SalaryCycle{
		UserID:       principal.UserID,
		Name:         request.Name,
		StartDate:    startDate,
		EndDate:      endDate,
		SalaryAmount: request.SalaryAmount,
		Status:       models.SalaryCycleStatusActive,
	}
	if err := h.cycleRepo.CreateActive(cycle, request.AccountID); err != nil {
		if errors.Is(err, repository.ErrActiveCycleExists) {
			if writeErr := utils.WriteErrorCodeResponse(
				w,
				http.StatusConflict,
				"CYCLE_ALREADY_ACTIVE",
				"An active salary cycle already exists.",
			); writeErr != nil {
				log.Printf("failed to write active-cycle conflict response: %v", writeErr)
			}
			return
		}
		if errors.Is(err, repository.ErrAccountNotFound) {
			writeErrorResponse(w, http.StatusNotFound, "account not found")
			return
		}
		if errors.Is(err, repository.ErrAccountBalanceOverflow) {
			writeErrorResponse(w, http.StatusBadRequest, "account balance exceeds the supported amount")
			return
		}
		log.Printf("failed to create salary cycle for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to create salary cycle")
		return
	}

	if err := utils.WriteResponse(w, http.StatusCreated, "success", "salary cycle created", cycleResponse(*cycle)); err != nil {
		log.Printf("failed to write salary cycle creation response: %v", err)
	}
}

func (h *CycleHandler) GetActive(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	cycle, metrics, err := h.cycleRepo.GetActiveByUser(principal.UserID)
	if errors.Is(err, repository.ErrCycleNotFound) {
		if writeErr := utils.WriteResponse(w, http.StatusOK, "success", "no active salary cycle", nil); writeErr != nil {
			log.Printf("failed to write empty active-cycle response: %v", writeErr)
		}
		return
	}
	if err != nil {
		log.Printf("failed to load active salary cycle for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load active salary cycle")
		return
	}

	location, ok := cycleLocation(w, r)
	if !ok {
		return
	}
	data := cycleDetailsResponse(cycle, metrics, time.Now(), location)
	if err := utils.WriteResponse(w, http.StatusOK, "success", "active salary cycle loaded", data); err != nil {
		log.Printf("failed to write active-cycle response: %v", err)
	}
}

func (h *CycleHandler) Get(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	cycleID, ok := cycleIDFromRequest(w, r)
	if !ok {
		return
	}

	cycle, metrics, err := h.cycleRepo.GetByUserID(principal.UserID, cycleID)
	if errors.Is(err, repository.ErrCycleNotFound) {
		writeErrorResponse(w, http.StatusNotFound, "salary cycle not found")
		return
	}
	if err != nil {
		log.Printf("failed to load salary cycle %d for user %d: %v", cycleID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load salary cycle")
		return
	}

	location, ok := cycleLocation(w, r)
	if !ok {
		return
	}
	data := cycleDetailsResponse(cycle, metrics, time.Now(), location)
	if err := utils.WriteResponse(w, http.StatusOK, "success", "salary cycle loaded", data); err != nil {
		log.Printf("failed to write salary-cycle response: %v", err)
	}
}

func (h *CycleHandler) Update(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	cycleID, ok := cycleIDFromRequest(w, r)
	if !ok {
		return
	}

	var request struct {
		Name         *string `json:"name"`
		StartDate    *string `json:"start_date"`
		EndDate      *string `json:"end_date"`
		SalaryAmount *int64  `json:"salary_amount"`
	}
	if err := decodeCycleJSON(w, r, &request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if request.Name == nil && request.StartDate == nil && request.EndDate == nil && request.SalaryAmount == nil {
		writeErrorResponse(w, http.StatusBadRequest, "provide at least one cycle field to update")
		return
	}

	update := repository.CycleUpdate{}
	if request.Name != nil {
		name := strings.TrimSpace(*request.Name)
		if name == "" || len([]rune(name)) > 100 {
			writeErrorResponse(w, http.StatusBadRequest, "name is required and must be at most 100 characters")
			return
		}
		update.Name = &name
	}
	if request.StartDate != nil {
		startDate, err := time.Parse("2006-01-02", *request.StartDate)
		if err != nil {
			writeErrorResponse(w, http.StatusBadRequest, "start_date must use YYYY-MM-DD format")
			return
		}
		update.StartDate = &startDate
	}
	if request.EndDate != nil {
		endDate, err := time.Parse("2006-01-02", *request.EndDate)
		if err != nil {
			writeErrorResponse(w, http.StatusBadRequest, "end_date must use YYYY-MM-DD format")
			return
		}
		update.EndDate = &endDate
	}
	if request.SalaryAmount != nil {
		if *request.SalaryAmount <= 0 {
			writeErrorResponse(w, http.StatusBadRequest, "salary_amount must be greater than zero (in paise)")
			return
		}
		update.SalaryAmount = request.SalaryAmount
	}

	cycle, err := h.cycleRepo.UpdateByUserID(principal.UserID, cycleID, update)
	switch {
	case errors.Is(err, repository.ErrCycleNotFound):
		writeErrorResponse(w, http.StatusNotFound, "salary cycle not found")
		return
	case errors.Is(err, repository.ErrCycleNotEditable):
		writeErrorResponse(w, http.StatusConflict, "only active or draft salary cycles can be edited")
		return
	case errors.Is(err, repository.ErrInvalidCycleDates):
		writeErrorResponse(w, http.StatusBadRequest, "end_date must be after start_date")
		return
	case errors.Is(err, repository.ErrAccountNotFound):
		writeErrorResponse(w, http.StatusNotFound, "account not found")
		return
	case errors.Is(err, repository.ErrAccountBalanceOverflow):
		writeErrorResponse(w, http.StatusBadRequest, "account balance exceeds the supported amount")
		return
	case errors.Is(err, repository.ErrInsufficientAccountFunds):
		writeErrorResponse(w, http.StatusConflict, "account balance cannot be reduced below zero")
		return
	case errors.Is(err, repository.ErrCycleSalaryTransactionNotFound):
		log.Printf("salary transaction missing for cycle %d and user %d", cycleID, principal.UserID)
		writeErrorResponse(w, http.StatusInternalServerError, "salary ledger entry is missing")
		return
	case err != nil:
		log.Printf("failed to update salary cycle %d for user %d: %v", cycleID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to update salary cycle")
		return
	}

	if err := utils.WriteResponse(w, http.StatusOK, "success", "salary cycle updated", cycleResponse(cycle)); err != nil {
		log.Printf("failed to write salary-cycle update response: %v", err)
	}
}

func (h *CycleHandler) Close(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	cycleID, ok := cycleIDFromRequest(w, r)
	if !ok {
		return
	}

	var request struct {
		AutoStartNext    bool   `json:"auto_start_next"`
		CarryForward     *bool  `json:"carry_forward"`
		NextCycleName    string `json:"next_cycle_name"`
		NextStartDate    string `json:"next_start_date"`
		NextEndDate      string `json:"next_end_date"`
		NextSalaryAmount int64  `json:"next_salary_amount"`
		NextAccountID    uint   `json:"next_account_id"`
	}
	if err := decodeCycleJSON(w, r, &request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}

	carryForward := true
	if request.CarryForward != nil {
		carryForward = *request.CarryForward
	}

	var nextCycle *models.SalaryCycle
	if request.AutoStartNext {
		name := strings.TrimSpace(request.NextCycleName)
		if name == "" || len([]rune(name)) > 100 {
			writeErrorResponse(w, http.StatusBadRequest, "next_cycle_name is required and must be at most 100 characters")
			return
		}
		startDate, err := time.Parse("2006-01-02", request.NextStartDate)
		if err != nil {
			writeErrorResponse(w, http.StatusBadRequest, "next_start_date must use YYYY-MM-DD format")
			return
		}
		endDate, err := time.Parse("2006-01-02", request.NextEndDate)
		if err != nil {
			writeErrorResponse(w, http.StatusBadRequest, "next_end_date must use YYYY-MM-DD format")
			return
		}
		if !endDate.After(startDate) {
			writeErrorResponse(w, http.StatusBadRequest, "next_end_date must be after next_start_date")
			return
		}
		if request.NextSalaryAmount <= 0 {
			writeErrorResponse(w, http.StatusBadRequest, "next_salary_amount must be greater than zero (in paise)")
			return
		}
		if request.NextAccountID == 0 {
			writeErrorResponse(w, http.StatusBadRequest, "next_account_id is required")
			return
		}

		nextCycle = &models.SalaryCycle{
			AccountID:    &request.NextAccountID,
			Name:         name,
			StartDate:    startDate,
			EndDate:      endDate,
			SalaryAmount: request.NextSalaryAmount,
		}
	}

	result, err := h.cycleRepo.CloseByUserID(principal.UserID, cycleID, carryForward, nextCycle)
	switch {
	case errors.Is(err, repository.ErrCycleNotFound):
		writeErrorResponse(w, http.StatusNotFound, "salary cycle not found")
		return
	case errors.Is(err, repository.ErrCycleNotActive):
		writeErrorResponse(w, http.StatusConflict, "only active salary cycles can be closed")
		return
	case errors.Is(err, repository.ErrActiveCycleExists):
		writeErrorResponse(w, http.StatusConflict, "an active salary cycle already exists")
		return
	case errors.Is(err, repository.ErrAccountNotFound):
		writeErrorResponse(w, http.StatusNotFound, "account not found")
		return
	case errors.Is(err, repository.ErrAccountBalanceOverflow):
		writeErrorResponse(w, http.StatusBadRequest, "account balance exceeds the supported amount")
		return
	case err != nil:
		log.Printf("failed to close salary cycle %d for user %d: %v", cycleID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to close salary cycle")
		return
	}

	response := cycleCloseResponse{}
	response.ClosedCycle.ID = result.Cycle.ID
	response.ClosedCycle.Status = result.Cycle.Status
	response.ClosedCycle.Summary = cycleSummaryFromModel(result.Summary)
	if result.NextCycle != nil {
		next := cycleResponse(*result.NextCycle)
		response.NextCycle = &next
	}
	if err := utils.WriteResponse(w, http.StatusOK, "success", "salary cycle closed", response); err != nil {
		log.Printf("failed to write salary-cycle close response: %v", err)
	}
}

func cycleResponse(cycle models.SalaryCycle) salaryCycleResponse {
	return salaryCycleResponse{
		ID:           cycle.ID,
		AccountID:    cycle.AccountID,
		Name:         cycle.Name,
		StartDate:    cycle.StartDate.Format("2006-01-02"),
		EndDate:      cycle.EndDate.Format("2006-01-02"),
		SalaryAmount: cycle.SalaryAmount,
		CarryForward: cycle.CarryForward,
		Status:       cycle.Status,
		ClosedAt:     cycle.ClosedAt,
	}
}

func cycleSummaryFromModel(summary models.CycleSummary) cycleSummaryResponse {
	return cycleSummaryResponse{
		TotalIncome:    summary.TotalIncome,
		TotalExpense:   summary.TotalExpense,
		TotalSavings:   summary.TotalSavings,
		ClosingBalance: summary.ClosingBalance,
		CarryForward:   summary.CarryForward,
	}
}

func cycleDetailsResponse(cycle models.SalaryCycle, metrics repository.CycleMetrics, now time.Time, location *time.Location) salaryCycleDetailsResponse {
	elapsedDays, remainingDays, progress := cycleProgress(cycle, now, location)
	response := salaryCycleDetailsResponse{
		salaryCycleResponse:  cycleResponse(cycle),
		TotalIncome:          metrics.TotalIncome,
		TotalExpense:         metrics.TotalExpense,
		SavingsContributions: metrics.SavingsContributions,
		SpentToDate:          metrics.SpentToDate,
		TotalAllocated:       metrics.TotalAllocated,
		Unallocated:          metrics.Unallocated,
		ElapsedDays:          elapsedDays,
		RemainingDays:        remainingDays,
		Progress:             progress,
	}
	if cycle.Summary != nil {
		summary := cycleSummaryFromModel(*cycle.Summary)
		response.Summary = &summary
	}
	return response
}

func cycleProgress(cycle models.SalaryCycle, now time.Time, location *time.Location) (int, int, int) {
	todayLocal := now.In(location)
	today := time.Date(todayLocal.Year(), todayLocal.Month(), todayLocal.Day(), 0, 0, 0, 0, time.UTC)
	start := time.Date(cycle.StartDate.Year(), cycle.StartDate.Month(), cycle.StartDate.Day(), 0, 0, 0, 0, time.UTC)
	end := time.Date(cycle.EndDate.Year(), cycle.EndDate.Month(), cycle.EndDate.Day(), 0, 0, 0, 0, time.UTC)
	totalDays := int(end.Sub(start)/(24*time.Hour)) + 1
	if totalDays <= 0 || today.Before(start) {
		return 0, totalDays, 0
	}
	if today.After(end) {
		return totalDays, 0, 100
	}
	elapsedDays := int(today.Sub(start)/(24*time.Hour)) + 1
	remainingDays := totalDays - elapsedDays
	return elapsedDays, remainingDays, elapsedDays * 100 / totalDays
}

func cycleIDFromRequest(w http.ResponseWriter, r *http.Request) (uint, bool) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 64)
	if err != nil || id == 0 {
		writeErrorResponse(w, http.StatusBadRequest, "cycle id must be a positive integer")
		return 0, false
	}
	return uint(id), true
}

func cycleLocation(w http.ResponseWriter, r *http.Request) (*time.Location, bool) {
	timezone := r.Header.Get("X-Timezone")
	if timezone == "" {
		timezone = "Asia/Kolkata"
	}
	location, err := time.LoadLocation(timezone)
	if err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "X-Timezone must be a valid IANA timezone")
		return nil, false
	}
	return location, true
}

func decodeCycleJSON(w http.ResponseWriter, r *http.Request, destination any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(destination); err != nil {
		return err
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		return errors.New("request body must contain one JSON object")
	}
	return nil
}

func parsePositiveQueryInt(value string, fallback int) (int, error) {
	if value == "" {
		return fallback, nil
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return 0, errors.New("value must be a positive integer")
	}
	return parsed, nil
}
