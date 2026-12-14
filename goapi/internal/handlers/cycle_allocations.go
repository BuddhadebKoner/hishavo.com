package handlers

import (
	"errors"
	"log"
	"net/http"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"
)

type allocationResponse struct {
	CategoryID uint  `json:"category_id"`
	Allocated  int64 `json:"allocated"`
}

type allocationSummaryResponse struct {
	TotalIncome    int64 `json:"total_income"`
	TotalAllocated int64 `json:"total_allocated"`
	Unallocated    int64 `json:"unallocated"`
}

func (h *CycleHandler) ListAllocations(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	cycleID, ok := cycleIDFromRequest(w, r)
	if !ok {
		return
	}

	allocations, metrics, err := h.cycleRepo.ListAllocations(principal.UserID, cycleID)
	if err != nil {
		writeCycleAllocationError(w, principal.UserID, cycleID, err)
		return
	}
	data := make([]allocationResponse, 0, len(allocations))
	for _, allocation := range allocations {
		data = append(data, allocationResponse{CategoryID: allocation.CategoryID, Allocated: allocation.Allocated})
	}
	writeCycleAllocationResponse(w, http.StatusOK, "allocations loaded", data, metrics)
}

func (h *CycleHandler) SetAllocation(w http.ResponseWriter, r *http.Request) {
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
		CategoryID uint   `json:"category_id"`
		Allocated  *int64 `json:"allocated"`
	}
	if err := decodeJSONBody(w, r, &request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if request.CategoryID == 0 || request.Allocated == nil || *request.Allocated < 0 {
		writeErrorResponse(w, http.StatusBadRequest, "provide a category and a nonnegative allocation in paise")
		return
	}

	allocation := repository.CycleAllocation{CategoryID: request.CategoryID, Allocated: *request.Allocated}
	metrics, err := h.cycleRepo.SetAllocation(principal.UserID, cycleID, allocation)
	if err != nil {
		writeCycleAllocationError(w, principal.UserID, cycleID, err)
		return
	}
	data := allocationResponse{CategoryID: allocation.CategoryID, Allocated: allocation.Allocated}
	writeCycleAllocationResponse(w, http.StatusCreated, "allocation saved", data, metrics)
}

func writeCycleAllocationResponse(w http.ResponseWriter, status int, message string, data any, metrics repository.CycleMetrics) {
	summary := allocationSummaryResponse{
		TotalIncome:    metrics.TotalIncome,
		TotalAllocated: metrics.TotalAllocated,
		Unallocated:    metrics.Unallocated,
	}
	if err := utils.WriteResponseWithSummary(w, status, "success", message, data, summary); err != nil {
		log.Printf("failed to write cycle allocation response: %v", err)
	}
}

func writeCycleAllocationError(w http.ResponseWriter, userID, cycleID uint, err error) {
	switch {
	case errors.Is(err, repository.ErrCycleNotFound):
		writeErrorResponse(w, http.StatusNotFound, "salary cycle not found")
	case errors.Is(err, repository.ErrCategoryNotFound):
		writeErrorResponse(w, http.StatusNotFound, "category not found")
	case errors.Is(err, repository.ErrCycleNotActive):
		writeErrorResponse(w, http.StatusConflict, "allocations can only be changed for an active salary cycle")
	case errors.Is(err, repository.ErrAllocationExceedsBudget):
		writeErrorResponse(w, http.StatusBadRequest, err.Error())
	default:
		log.Printf("failed to access allocations for cycle %d and user %d: %v", cycleID, userID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "unable to access cycle allocations")
	}
}
