package handlers

import (
	"errors"
	"log"
	"net/http"
	"time"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"
)

func (h *CycleHandler) ListDailyActivity(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	cycleID, ok := cycleIDFromRequest(w, r)
	if !ok {
		return
	}
	location, ok := cycleLocation(w, r)
	if !ok {
		return
	}

	days, err := h.cycleRepo.ListDailyActivity(principal.UserID, cycleID, location.String())
	if errors.Is(err, repository.ErrCycleNotFound) {
		writeErrorResponse(w, http.StatusNotFound, "salary cycle not found")
		return
	}
	if err != nil {
		log.Printf("failed to load activity for cycle %d and user %d: %v", cycleID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "unable to load daily cycle activity")
		return
	}

	data := struct {
		Today string                        `json:"today"`
		Days  []repository.CycleDayActivity `json:"days"`
	}{Today: time.Now().In(location).Format(time.DateOnly), Days: days}
	if err := utils.WriteResponse(w, http.StatusOK, "success", "daily cycle activity loaded", data); err != nil {
		log.Printf("failed to write cycle activity response: %v", err)
	}
}

func (h *CycleHandler) ListCategoryBudgets(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	cycleID, ok := cycleIDFromRequest(w, r)
	if !ok {
		return
	}

	rows, err := h.cycleRepo.ListCategoryBudgets(principal.UserID, cycleID)
	if errors.Is(err, repository.ErrCycleNotFound) {
		writeErrorResponse(w, http.StatusNotFound, "salary cycle not found")
		return
	}
	if err != nil {
		log.Printf("failed to load category budgets for cycle %d and user %d: %v", cycleID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "unable to load category budgets")
		return
	}
	if err := utils.WriteResponse(w, http.StatusOK, "success", "category budgets loaded", rows); err != nil {
		log.Printf("failed to write category budgets response: %v", err)
	}
}
